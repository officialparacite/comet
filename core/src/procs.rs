//! Processes and their families.
//!
//! A process is its pid and its start time: pids come back, and eslogger's
//! pid version changes at every exec. eslogger's events name only the parent
//! (`ppid`, `original_ppid`, `parent_audit_token`) and the responsible
//! process, never the whole chain of ancestors, so this keeps its own tree:
//! a fork makes a child of the process that forked; a process first seen
//! without its fork hangs under its `original_ppid`.
//!
//! Each Herdr terminal's shell is the root of a family, and a process belongs
//! to the terminal whose shell is among its ancestors (DESIGN.md §7). On the
//! Mac, `/bin/sh` starts bash with the same arguments, so one shell command is
//! two execs in a row: the same process, taking the newer name.
use crate::event;
use crate::herdr::Terminal;
use std::collections::HashMap;

pub type Pidx = usize;

#[derive(Debug, Clone)]
pub struct Process {
    pub pid: i32,
    /// Start time, nanoseconds since 1970.
    pub start: i64,
    /// `pid@start-in-milliseconds`, as pictures name it.
    pub key: String,
    pub parent: Option<Pidx>,
    pub name: String,
    pub exe: String,
    pub argv: Vec<String>,
    /// The terminal whose family it's in (an index into Herdr's terminals).
    pub terminal: Option<usize>,
    /// It's that terminal's shell.
    pub root: bool,
    pub ended: Option<i64>,
    /// Execs seen.
    pub execs: u32,
}

#[derive(Debug, Default)]
pub struct Procs {
    pub list: Vec<Process>,
    by_key: HashMap<(i32, i64), Pidx>,
    /// The process each pid is now (until it ends).
    live: HashMap<i32, Pidx>,
    /// Terminal shells' pids, and the programs in front of them (an agent
    /// started from the shell), to their terminals.
    shells: HashMap<i32, usize>,
    fronts: HashMap<i32, usize>,
    /// Each terminal's shell once seen.
    roots: HashMap<usize, Pidx>,
}

/// The last part of a program's path: what `ps` calls it.
pub fn base(path: &str) -> &str {
    path.rsplit('/').next().unwrap_or(path)
}

impl Procs {
    pub fn new(terminals: &[Terminal]) -> Procs {
        let mut p = Procs::default();
        for (i, t) in terminals.iter().enumerate() {
            p.shells.insert(t.shell, i);
            if let Some(f) = t.foreground {
                p.fronts.insert(f, i);
            }
        }
        p
    }

    pub fn find(&self, pid: i32, start: i64) -> Option<Pidx> {
        self.by_key.get(&(pid, start)).copied()
    }

    /// The process an event is about; one never seen before is made, under
    /// the parent it had when it started.
    pub fn get(&mut self, p: &event::Proc) -> Pidx {
        if let Some(&i) = self.by_key.get(&(p.pid, p.start)) {
            return i;
        }
        let parent = self.live.get(&p.ppid).copied().filter(|&i| self.list[i].ended.is_none());
        self.make(p, parent, Vec::new())
    }

    fn make(&mut self, p: &event::Proc, parent: Option<Pidx>, argv: Vec<String>) -> Pidx {
        let i = self.list.len();
        let name = base(&p.exe).to_string();
        let argv = if argv.is_empty() { vec![name.clone()] } else { argv };
        // Its family: a terminal's own shell starts one; otherwise the
        // parent's, or (the parent never seen) the terminal whose shell or
        // front program is the parent.
        let (terminal, root) = match self.shells.get(&p.pid) {
            Some(&t) if !self.roots.get(&t).is_some_and(|&r| self.list[r].ended.is_none()) => (Some(t), true),
            _ => match parent {
                Some(pi) => (self.list[pi].terminal, false),
                None => (self.shells.get(&p.ppid).or_else(|| self.fronts.get(&p.ppid)).copied(), false),
            },
        };
        if root {
            self.roots.insert(terminal.unwrap(), i);
        }
        self.list.push(Process {
            pid: p.pid,
            start: p.start,
            key: format!("{}@{}", p.pid, crate::time::ms(p.start)),
            parent,
            name,
            exe: p.exe.clone(),
            argv,
            terminal,
            root,
            ended: None,
            execs: 0,
        });
        self.by_key.insert((p.pid, p.start), i);
        self.live.insert(p.pid, i);
        i
    }

    /// `parent` forked `child`: the child runs the same program with the same
    /// arguments until it execs.
    pub fn fork(&mut self, parent: Pidx, child: &event::Proc) -> Pidx {
        if let Some(&i) = self.by_key.get(&(child.pid, child.start)) {
            // Its own events came first (lines out of order): set its parent now.
            if self.list[i].parent.is_none() && !self.list[i].root && i != parent {
                self.list[i].parent = Some(parent);
                if self.list[i].terminal.is_none() {
                    self.list[i].terminal = self.list[parent].terminal;
                }
            }
            return i;
        }
        let argv = self.list[parent].argv.clone();
        self.make(child, Some(parent), argv)
    }

    /// The process now runs `exe` with `args`: same process, newer name. The
    /// name is the one it was run by (`args[0]`): eslogger names a program
    /// with several hard links by any of them (Apple's /usr/bin/cc came as
    /// /usr/bin/git, rustup's cargo as rustup). An exec straight after one
    /// with the same arguments is a program handing over to another, as
    /// macOS's /bin/sh starts bash: the process takes that program's name.
    pub fn exec(&mut self, i: Pidx, exe: &str, args: &[String]) {
        let p = &mut self.list[i];
        let handover = p.execs > 0 && p.argv == args && !exe.is_empty();
        let by = args.first().map(|a| base(a).trim_start_matches('-')).filter(|n| !n.is_empty());
        p.name = if handover { base(exe) } else { by.unwrap_or_else(|| base(exe)) }.to_string();
        if !exe.is_empty() {
            p.exe = exe.to_string();
        }
        p.argv = args.to_vec();
        p.execs += 1;
    }

    pub fn exit(&mut self, i: Pidx, time: i64) {
        let pid = self.list[i].pid;
        let p = &mut self.list[i];
        if p.ended.is_none() {
            p.ended = Some(time);
        }
        if self.live.get(&pid) == Some(&i) {
            self.live.remove(&pid);
        }
    }

    /// Is `i` running at `now`, or ended no longer than `keep` before it?
    pub fn shown(&self, i: Pidx, now: i64, keep: i64) -> bool {
        self.list[i].ended.is_none_or(|e| now - e <= keep)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn p(pid: i32, start: i64, ppid: i32, exe: &str) -> event::Proc {
        event::Proc { pid, start, ppid, ruid: 503, euid: 503, auid: 503, exe: exe.into() }
    }

    fn terminal(shell: i32, front: Option<i32>) -> Terminal {
        Terminal { address: "t1".into(), shell, foreground: front, space: Some(0), tab: None, agent: None, created_ms: 0 }
    }

    #[test]
    fn families_follow_forks() {
        let mut ps = Procs::new(&[terminal(100, None)]);
        let shell = ps.get(&p(100, 1, 1, "/bin/zsh"));
        assert!(ps.list[shell].root);
        assert_eq!(ps.list[shell].terminal, Some(0));
        let child = ps.fork(shell, &p(101, 2, 100, "/bin/zsh"));
        ps.exec(child, "/usr/bin/git", &["git".into(), "status".into()]);
        let grandchild = ps.fork(child, &p(102, 3, 101, "/usr/bin/git"));
        assert_eq!(ps.list[grandchild].terminal, Some(0));
        assert_eq!(ps.list[grandchild].argv, ["git", "status"], "a fork keeps the arguments");
        // Not in the family: another process, and its child.
        let other = ps.get(&p(200, 1, 1, "/usr/sbin/mds"));
        let other_child = ps.fork(other, &p(201, 2, 200, "/usr/sbin/mds"));
        assert_eq!((ps.list[other].terminal, ps.list[other_child].terminal), (None, None));
    }

    #[test]
    fn a_reparented_child_stays_in_its_family() {
        let mut ps = Procs::new(&[terminal(100, None)]);
        let shell = ps.get(&p(100, 1, 1, "/bin/bash"));
        let cargo = ps.fork(shell, &p(101, 2, 100, "/bin/bash"));
        ps.exit(shell, 5);
        // The shell ended: cargo's ppid turned to 1, but its family stays.
        let again = ps.get(&p(101, 2, 1, "/bin/bash"));
        assert_eq!(again, cargo);
        assert_eq!(ps.list[cargo].terminal, Some(0));
    }

    #[test]
    fn sh_becoming_bash_is_one_process() {
        let mut ps = Procs::new(&[terminal(100, None)]);
        let shell = ps.get(&p(100, 1, 1, "/bin/bash"));
        let c = ps.fork(shell, &p(101, 2, 100, "/bin/bash"));
        let key = ps.list[c].key.clone();
        ps.exec(c, "/bin/sh", &["sh".into(), "-c".into(), "x".into()]);
        ps.exec(c, "/bin/bash", &["sh".into(), "-c".into(), "x".into()]);
        assert_eq!(ps.list.len(), 2);
        assert_eq!(ps.list[c].key, key, "the process keeps its id");
        assert_eq!((ps.list[c].name.as_str(), ps.list[c].exe.as_str()), ("bash", "/bin/bash"), "and takes the newer name");
        // A forked child run with its parent's arguments is no handover.
        let d = ps.fork(c, &p(102, 3, 101, "/bin/bash"));
        ps.exec(d, "/bin/zsh", &["sh".into(), "-c".into(), "x".into()]);
        assert_eq!(ps.list[d].name, "sh");
    }

    #[test]
    fn hard_links_are_named_as_run() {
        // In the scene, rustc's `cc` came as /usr/bin/git, and cargo as rustup.
        let mut ps = Procs::new(&[]);
        let a = ps.get(&p(300, 1, 1, "/rustc"));
        ps.exec(a, "/usr/bin/git", &["cc".into(), "x.o".into()]);
        assert_eq!(ps.list[a].name, "cc");
        ps.exec(a, "/Users/owner/.cargo/bin/rustup", &["/Users/owner/.cargo/bin/cargo".into(), "test".into()]);
        assert_eq!(ps.list[a].name, "cargo");
        ps.exec(a, "/bin/zsh", &["-zsh".into()]);
        assert_eq!(ps.list[a].name, "zsh", "a login shell's dash");
        ps.exec(a, "/bin/ls", &[]);
        assert_eq!(ps.list[a].name, "ls");
    }

    #[test]
    fn a_reused_pid_is_another_process() {
        let mut ps = Procs::new(&[]);
        let a = ps.get(&p(300, 1_000_000, 1, "/bin/cat"));
        ps.exit(a, 2_000_000);
        let b = ps.get(&p(300, 3_000_000, 1, "/bin/ls"));
        assert_ne!(a, b);
        assert_eq!(ps.list[a].key, "300@1");
        assert_eq!(ps.list[b].key, "300@3");
    }

    #[test]
    fn a_parent_never_seen_is_found_by_its_pid() {
        // The shell is idle (no events of its own), but its terminal says
        // which pid it is: an agent the shell started belongs to it, and so
        // does a child of the program in front.
        let mut ps = Procs::new(&[terminal(100, Some(150))]);
        let agent = ps.get(&p(150, 5, 100, "/usr/local/bin/kiro-cli"));
        assert_eq!(ps.list[agent].terminal, Some(0));
        let mut ps = Procs::new(&[terminal(100, Some(150))]);
        let child = ps.get(&p(160, 5, 150, "/bin/bash"));
        assert_eq!(ps.list[child].terminal, Some(0));
    }

    #[test]
    fn a_childs_own_event_before_its_fork() {
        let mut ps = Procs::new(&[terminal(100, None)]);
        let shell = ps.get(&p(100, 1, 1, "/bin/bash"));
        ps.exit(shell, 1); // so the child can't be found as the live pid 100
        let early = ps.get(&p(101, 2, 100, "/bin/bash"));
        assert_eq!(ps.list[early].parent, None);
        let same = ps.fork(shell, &p(101, 2, 100, "/bin/bash"));
        assert_eq!(same, early);
        assert_eq!(ps.list[early].parent, Some(shell));
        assert_eq!(ps.list[early].terminal, Some(0));
    }
}
