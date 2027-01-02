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
pub struct LiveState {
    pub state: &'static str,
    pub cpu: u16,
    pub rss_mb: u32,
    pub prev_ticks: u64,
    pub prev_ns: i64,
}

#[derive(Debug, Clone)]
pub struct Process {
    pub pid: i32,
    /// Start time, nanoseconds since 1970.
    pub start: i64,
    /// Start time on the boot clock (nanoseconds, Linux `/proc/pid/stat` field 22).
    pub boot_start: Option<i64>,
    /// `pid@start-in-milliseconds`, as pictures name it.
    pub key: String,
    pub parent: Option<Pidx>,
    pub name: String,
    pub exe: String,
    pub argv: Vec<String>,
    /// How many words its command line had: `argv`'s, or more when its
    /// watcher sent only the first (Linux's exec line: 1,020 bytes of them
    /// at most, and ARGC; part ENG-2C10).
    pub argc: usize,
    /// The terminal whose family it's in (an index into Herdr's terminals).
    pub terminal: Option<usize>,
    /// It's that terminal's shell.
    pub root: bool,
    pub ended: Option<i64>,
    /// Execs seen.
    pub execs: u32,
    /// Its children still kept: a process is let go only after them.
    pub kids: u32,
    /// Its newest event (nanoseconds): one silent for long is checked for.
    pub seen: i64,
    /// Let go: the slot is free for another process.
    pub free: bool,
    /// Its real and effective uids, as its newest event gave them.
    pub ruid: u32,
    pub euid: u32,
    /// Another account's: its real, effective and audit uids all others'
    /// than the owner's (the engine sets it; Settings › Show › Other
    /// accounts' programs). It's in no family, and never looks for one
    /// through the system's process tree.
    pub other: bool,
    /// The account it runs as when its real or effective uid isn't the
    /// owner's (the effective one's name first): a `sudo` command's `root`.
    /// None: the owner's, or the owner not known yet.
    pub account: Option<String>,
    /// What its exec said of its program (part ENG-2C4): the path it was
    /// started by (links not followed), the file it runs (links followed),
    /// a `#!` script it runs. A forked child has its parent's until it
    /// execs.
    pub given: Option<String>,
    pub real: Option<String>,
    pub script: Option<String>,
    /// Exit status and signal from Linux `e CODE` (None while running or unknown).
    pub exit_code: Option<i32>,
    pub signal: Option<i32>,
    /// Live /proc diagnostic snapshot (CPU%, RSS MB, wait state label).
    pub live: Option<LiveState>,
}

#[derive(Debug, Default)]
pub struct Procs {
    /// Every process kept, by index; let-go ones' slots are reused.
    pub list: Vec<Process>,
    free: Vec<Pidx>,
    by_key: HashMap<(i32, i64), Pidx>,
    /// The newest process seen with each pid, running or ended: a parent is
    /// found by its pid and a start no later than its child's.
    newest: HashMap<i32, Pidx>,
    /// Terminal shells' pids, and the programs in front of them (an agent
    /// started from the shell), to their terminals.
    shells: HashMap<i32, usize>,
    fronts: HashMap<i32, usize>,
    /// When each terminal was made (nanoseconds): its shell started then or later.
    created: Vec<i64>,
    /// Each terminal's shell once seen. A terminal has one: a process given
    /// the pid of a shell that ended is someone else.
    roots: HashMap<usize, Pidx>,
}

/// The last part of a program's path: what `ps` calls it.
pub fn base(path: &str) -> &str {
    path.rsplit('/').next().unwrap_or(path)
}

impl Procs {
    pub fn new(terminals: &[Terminal]) -> Procs {
        let mut p = Procs::default();
        p.set_terminals(terminals);
        p
    }

    /// Herdr's terminals now (live: one added, removed or its shell
    /// restarted). Terminal indices stay what they were; a terminal whose
    /// shell has another pid now may have a new shell. A shell whose own
    /// events came before its terminal did is claimed now, with what it
    /// started: the processes whose family changed are returned.
    pub fn set_terminals(&mut self, terminals: &[Terminal]) -> Vec<Pidx> {
        let old: HashMap<usize, i32> = self.shells.iter().map(|(&pid, &t)| (t, pid)).collect();
        self.shells.clear();
        self.fronts.clear();
        for (i, t) in terminals.iter().enumerate() {
            if t.gone {
                continue;
            }
            self.shells.insert(t.shell, i);
            if let Some(f) = t.foreground {
                self.fronts.insert(f, i);
            }
            let made = t.created_ms * crate::time::NS_PER_MS;
            if i >= self.created.len() {
                self.created.resize(i + 1, made);
            }
            if old.get(&i).is_some_and(|&pid| pid != t.shell) {
                self.roots.remove(&i);
            }
            self.created[i] = made;
        }
        let mut changed = Vec::new();
        for (i, t) in terminals.iter().enumerate() {
            if t.gone || self.roots.contains_key(&i) {
                continue;
            }
            let Some(&p) = self.newest.get(&t.shell) else { continue };
            let pr = &self.list[p];
            if pr.free || pr.terminal.is_some() || pr.start < self.created[i] {
                continue;
            }
            self.list[p].root = true;
            self.list[p].parent = None;
            self.roots.insert(i, p);
            changed.extend(self.adopt(p, i));
        }
        changed
    }

    /// Terminal `t`'s shell, once seen (it may have ended).
    pub fn root_of(&self, t: usize) -> Option<Pidx> {
        // (Its slot may have gone to another process since it was let go.)
        self.roots.get(&t).copied().filter(|&p| !self.list[p].free && self.list[p].root && self.list[p].terminal == Some(t))
    }

    /// Processes kept (let-go slots aside).
    pub fn kept(&self) -> usize {
        self.list.len() - self.free.len()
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
        let parent = self.parent_of(p);
        self.make(p, parent, Vec::new(), None)
    }

    /// As `get`, live: a process first seen with no parent known (it
    /// started before the watcher did) finds its family through
    /// `ancestors`, the system's own tree (a pid's parents, nearest first):
    /// one of them may be a terminal's shell or the program in front of it.
    pub fn get_live(&mut self, p: &event::Proc, ancestors: &mut dyn FnMut(i32) -> Vec<i32>) -> Pidx {
        if let Some(&i) = self.by_key.get(&(p.pid, p.start)) {
            return i;
        }
        let parent = self.parent_of(p);
        let known = |s: &Procs, pid: i32| s.shells.get(&pid).or_else(|| s.fronts.get(&pid)).copied();
        let family = match parent {
            None if self.shell_of(p).is_none() && known(self, p.ppid).is_none() => {
                ancestors(p.ppid).into_iter().find_map(|a| known(self, a)).filter(|&t| p.start >= self.created[t])
            }
            _ => None,
        };
        self.make(p, parent, Vec::new(), family)
    }

    /// The process with `p`'s parent's pid that was running when `p` started.
    fn parent_of(&self, p: &event::Proc) -> Option<Pidx> {
        let &i = self.newest.get(&p.ppid)?;
        let q = &self.list[i];
        (q.start <= p.start && q.ended.is_none_or(|e| e >= p.start)).then_some(i)
    }

    /// The terminal whose shell `p` is: its pid, a start no earlier than the
    /// terminal, and no shell seen for it before.
    fn shell_of(&self, p: &event::Proc) -> Option<usize> {
        let &t = self.shells.get(&p.pid)?;
        (!self.roots.contains_key(&t) && p.start >= self.created[t]).then_some(t)
    }

    fn make(&mut self, p: &event::Proc, parent: Option<Pidx>, argv: Vec<String>, family: Option<usize>) -> Pidx {
        let i = self.free.pop().unwrap_or(self.list.len());
        let name = base(&p.exe).to_string();
        let argv = if argv.is_empty() { vec![name.clone()] } else { argv };
        // Its family: a terminal's own shell starts one; otherwise the
        // parent's, or (the parent never seen) the terminal whose shell or
        // front program is the parent, if it started after that terminal.
        let (terminal, root) = match self.shell_of(p) {
            Some(t) => (Some(t), true),
            None => match parent {
                Some(pi) => (self.list[pi].terminal, false),
                None => {
                    let t = self.shells.get(&p.ppid).or_else(|| self.fronts.get(&p.ppid)).copied();
                    (t.filter(|&t| p.start >= self.created[t]).or(family), false)
                }
            },
        };
        if root {
            self.roots.insert(terminal.unwrap(), i);
        }
        if let Some(pi) = parent {
            self.list[pi].kids += 1;
        }
        let process = Process {
            pid: p.pid,
            start: p.start,
            boot_start: p.boot_start,
            // (Linux: from its start on the boot clock, the same in every
            // serve of one boot: part ENG-2C9.)
            key: format!("{}@{}", p.pid, crate::time::ms(p.boot_start.unwrap_or(p.start))),
            parent,
            name,
            exe: p.exe.clone(),
            argc: argv.len(),
            argv,
            terminal,
            root,
            ended: None,
            execs: 0,
            kids: 0,
            seen: p.start,
            free: false,
            ruid: p.ruid,
            euid: p.euid,
            other: false,
            account: None,
            // A process first seen without its exec (started before the
            // watcher: the terminal's shell, an agent) runs the program its
            // events name, when they name its file (the Mac's
            // `executable.path`, Linux's /proc/PID/exe live): its forks say
            // where they run too (part ENG-2C5, the review of ENG-2C4, its
            // issue 1). A fork takes its parent's (`fork`), an exec its own.
            given: None,
            real: p.exe.starts_with('/').then(|| p.exe.clone()),
            script: None,
            exit_code: None,
            signal: None,
            live: None,
        };
        if i == self.list.len() {
            self.list.push(process);
        } else {
            self.list[i] = process;
        }
        self.by_key.insert((p.pid, p.start), i);
        if self.newest.get(&p.pid).is_none_or(|&n| self.list[n].start <= p.start) {
            self.newest.insert(p.pid, i);
        }
        i
    }

    /// `parent` forked `child`: the child runs the same program with the same
    /// arguments until it execs. The child is returned, and the processes
    /// whose place changed: the child, if it was known already without its
    /// parent (its own lines came before its fork line), and what it started
    /// meanwhile if that brings them into a family. Their circles move.
    pub fn fork(&mut self, parent: Pidx, child: &event::Proc) -> (Pidx, Vec<Pidx>) {
        if let Some(&i) = self.by_key.get(&(child.pid, child.start)) {
            if self.list[i].parent.is_none() && !self.list[i].root && i != parent {
                self.list[i].parent = Some(parent);
                self.list[parent].kids += 1;
                let mut moved = vec![i];
                if self.list[i].terminal.is_none() {
                    if let Some(t) = self.list[parent].terminal {
                        moved.extend(self.adopt(i, t).into_iter().filter(|&k| k != i));
                    }
                }
                return (i, moved);
            }
            return (i, Vec::new());
        }
        let argv = self.list[parent].argv.clone();
        let c = self.make(child, Some(parent), argv, None);
        let up = &self.list[parent];
        let (given, real, script, argc) = (up.given.clone(), up.real.clone(), up.script.clone(), up.argc);
        let p = &mut self.list[c];
        (p.given, p.real, p.script, p.argc) = (given, real, script, argc);
        (c, Vec::new())
    }

    /// What process `i`'s exec said of its program: the path it was started
    /// by, the file it runs, a `#!` script (part ENG-2C4).
    pub fn ran(&mut self, i: Pidx, given: Option<String>, real: Option<String>, script: Option<String>) {
        let p = &mut self.list[i];
        (p.given, p.real, p.script) = (given, real, script);
    }

    /// The process a circle standing for `group` names (its pid, command
    /// line, program's files, a record's start and end): the newest that ran
    /// a program of its own (an exec seen), else the newest. A fork that
    /// never exec'd is a copy of its parent (a shell's prompt subshells):
    /// a script run among them names the circle (part ENG-2C5, the review of
    /// ENG-2C4, its issue 1: `./run.sh` in his bash showed a subshell's
    /// `bash`, no file).
    pub fn named_by(&self, group: &[Pidx]) -> Option<Pidx> {
        let newest = |it: &mut dyn Iterator<Item = Pidx>| it.max_by_key(|&p| (self.list[p].start, p));
        newest(&mut group.iter().copied().filter(|&p| self.list[p].execs > 0)).or_else(|| newest(&mut group.iter().copied()))
    }

    /// `i` turned out to be in terminal `t`'s family, and so does whatever it
    /// started meanwhile. Returns the processes that changed.
    fn adopt(&mut self, i: Pidx, t: usize) -> Vec<Pidx> {
        let mut changed = Vec::new();
        let mut todo = vec![i];
        while let Some(j) = todo.pop() {
            if self.list[j].terminal.is_some() && j != i {
                continue;
            }
            self.list[j].terminal = Some(t);
            changed.push(j);
            todo.extend((0..self.list.len()).filter(|&k| !self.list[k].free && self.list[k].parent == Some(j) && !self.list[k].root));
        }
        changed
    }

    /// The process now runs `exe` with `args`: same process, newer name. The
    /// name is the one it was run by (`args[0]`): eslogger names a program
    /// with several hard links by any of them (Apple's /usr/bin/cc came as
    /// /usr/bin/git, rustup's cargo as rustup). An exec straight after one
    /// with the same arguments is a program handing over to another, as
    /// macOS's /bin/sh starts bash: the process takes that program's name.
    /// Says whether the name changed (its circle does then).
    pub fn exec(&mut self, i: Pidx, exe: &str, args: &[String], argc: Option<usize>) -> bool {
        let p = &mut self.list[i];
        let handover = p.execs > 0 && p.argv == args && !exe.is_empty();
        let by = args.first().map(|a| base(a).trim_start_matches('-')).filter(|n| !n.is_empty());
        let name = if handover { base(exe) } else { by.unwrap_or_else(|| base(exe)) }.to_string();
        let renamed = name != p.name;
        p.name = name;
        if !exe.is_empty() {
            p.exe = exe.to_string();
        }
        p.argv = args.to_vec();
        // Every word it had (Linux's ARGC), never fewer than the words its
        // line gave (part ENG-2C11, the review of ENG-2C10, its nit 5: so
        // `argc - argv.length` is never below 0, whatever a line says).
        p.argc = argc.map_or(args.len(), |c| c.max(args.len()));
        p.execs += 1;
        renamed
    }

    pub fn exit(&mut self, i: Pidx, time: i64) {
        self.exit_with(i, time, None, None);
    }

    pub fn exit_with(&mut self, i: Pidx, time: i64, code: Option<i32>, signal: Option<i32>) {
        let p = &mut self.list[i];
        if p.ended.is_none() {
            p.ended = Some(time);
            p.exit_code = code;
            p.signal = signal;
        }
    }

    /// Apply a Linux `/proc` sample with quantization hysteresis so steady processes
    /// never spam `seq` updates. Returns true only on a meaningful visible change.
    pub fn apply_sample(&mut self, i: Pidx, s: &crate::sys::ProcSample, has_net: bool, now_ns: i64, clk_tck: u64) -> bool {
        let p = &mut self.list[i];
        if p.free || p.ended.is_some() {
            return false;
        }
        let label = crate::sys::classify_wait(s.state, &s.wchan, has_net);
        let (cpu, changed) = match p.live.as_ref() {
            None => {
                let st = LiveState { state: label, cpu: 0, rss_mb: s.rss_mb, prev_ticks: s.cpu_ticks, prev_ns: now_ns };
                p.live = Some(st);
                (0, true)
            }
            Some(prev) => {
                let dt_s = (now_ns - prev.prev_ns).max(1) as f64 / 1_000_000_000.0;
                let dticks = s.cpu_ticks.saturating_sub(prev.prev_ticks) as f64;
                let cpu_pct = ((dticks / clk_tck.max(1) as f64) / dt_s * 100.0).clamp(0.0, 6400.0) as u16;
                let state_chg = prev.state != label;
                let cpu_chg = (prev.cpu == 0) != (cpu_pct == 0) || prev.cpu.abs_diff(cpu_pct) >= 10;
                let rss_chg = prev.rss_mb.abs_diff(s.rss_mb) >= 8;
                p.live = Some(LiveState { state: label, cpu: cpu_pct, rss_mb: s.rss_mb, prev_ticks: s.cpu_ticks, prev_ns: now_ns });
                (cpu_pct, state_chg || cpu_chg || rss_chg)
            }
        };
        let _ = cpu;
        changed
    }

    /// Is `i` running at `now`, or ended no longer than `keep` before it?
    pub fn shown(&self, i: Pidx, now: i64, keep: i64) -> bool {
        self.list[i].ended.is_none_or(|e| now - e <= keep)
    }

    /// Lets process `i` go: it ended, nothing points at it any more (no
    /// circle in any space, no child kept: the engine checks), and its slot
    /// goes to the next new process.
    pub fn let_go(&mut self, i: Pidx) {
        let p = &self.list[i];
        if p.free || p.kids > 0 {
            return;
        }
        let key = (p.pid, p.start);
        if self.by_key.get(&key) == Some(&i) {
            self.by_key.remove(&key);
        }
        if self.newest.get(&p.pid) == Some(&i) {
            self.newest.remove(&p.pid);
        }
        if let Some(up) = p.parent {
            self.list[up].kids = self.list[up].kids.saturating_sub(1);
        }
        let p = &mut self.list[i];
        p.free = true;
        p.parent = None;
        p.key = String::new();
        p.name = String::new();
        p.exe = String::new();
        p.argv = Vec::new();
        (p.given, p.real, p.script) = (None, None, None);
        p.account = None;
        p.other = false;
        self.free.push(i);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn p(pid: i32, start: i64, ppid: i32, exe: &str) -> event::Proc {
        event::Proc { pid, start, ppid, ruid: 503, euid: 503, auid: 503, exe: exe.into(), boot_start: None }
    }

    fn terminal(shell: i32, front: Option<i32>) -> Terminal {
        Terminal { address: "t1".into(), shell, foreground: front, space: Some(0), tab: None, agent: None, program: None, created_ms: 0, gone: false }
    }

    #[test]
    fn families_follow_forks() {
        let mut ps = Procs::new(&[terminal(100, None)]);
        let shell = ps.get(&p(100, 1, 1, "/bin/zsh"));
        assert!(ps.list[shell].root);
        assert_eq!(ps.list[shell].terminal, Some(0));
        let child = ps.fork(shell, &p(101, 2, 100, "/bin/zsh")).0;
        ps.exec(child, "/usr/bin/git", &["git".into(), "status".into()], None);
        let grandchild = ps.fork(child, &p(102, 3, 101, "/usr/bin/git")).0;
        assert_eq!(ps.list[grandchild].terminal, Some(0));
        assert_eq!(ps.list[grandchild].argv, ["git", "status"], "a fork keeps the arguments");
        // Not in the family: another process, and its child.
        let other = ps.get(&p(200, 1, 1, "/usr/sbin/mds"));
        let other_child = ps.fork(other, &p(201, 2, 200, "/usr/sbin/mds")).0;
        assert_eq!((ps.list[other].terminal, ps.list[other_child].terminal), (None, None));
    }

    #[test]
    fn a_reparented_child_stays_in_its_family() {
        let mut ps = Procs::new(&[terminal(100, None)]);
        let shell = ps.get(&p(100, 1, 1, "/bin/bash"));
        let cargo = ps.fork(shell, &p(101, 2, 100, "/bin/bash")).0;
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
        let c = ps.fork(shell, &p(101, 2, 100, "/bin/bash")).0;
        let key = ps.list[c].key.clone();
        ps.exec(c, "/bin/sh", &["sh".into(), "-c".into(), "x".into()], None);
        ps.exec(c, "/bin/bash", &["sh".into(), "-c".into(), "x".into()], None);
        assert_eq!(ps.list.len(), 2);
        assert_eq!(ps.list[c].key, key, "the process keeps its id");
        assert_eq!((ps.list[c].name.as_str(), ps.list[c].exe.as_str()), ("bash", "/bin/bash"), "and takes the newer name");
        // A forked child run with its parent's arguments is no handover.
        let d = ps.fork(c, &p(102, 3, 101, "/bin/bash")).0;
        ps.exec(d, "/bin/zsh", &["sh".into(), "-c".into(), "x".into()], None);
        assert_eq!(ps.list[d].name, "sh");
    }

    #[test]
    fn hard_links_are_named_as_run() {
        // In the scene, rustc's `cc` came as /usr/bin/git, and cargo as rustup.
        let mut ps = Procs::new(&[]);
        let a = ps.get(&p(300, 1, 1, "/rustc"));
        ps.exec(a, "/usr/bin/git", &["cc".into(), "x.o".into()], None);
        assert_eq!(ps.list[a].name, "cc");
        ps.exec(a, "/Users/owner/.cargo/bin/rustup", &["/Users/owner/.cargo/bin/cargo".into(), "test".into()], None);
        assert_eq!(ps.list[a].name, "cargo");
        ps.exec(a, "/bin/zsh", &["-zsh".into()], None);
        assert_eq!(ps.list[a].name, "zsh", "a login shell's dash");
        ps.exec(a, "/bin/ls", &[], None);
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
    fn eng2c9_a_linux_processs_key_is_its_start_on_the_boot_clock() {
        // (Part ENG-2C9, REV-ENG-2C's nit 9) Linux's start is the boot
        // clock's, made wall time through each serve's own reading of the two
        // clocks: a wall clock set between two serves moved it, and the key
        // with it. The key is the boot clock's start, the same in both; the
        // start shown stays wall time.
        let at = |wall: i64| event::Proc { boot_start: Some(5_000_000_000), ..p(300, wall, 1, "/bin/cat") };
        let (mut a, mut b) = (Procs::new(&[]), Procs::new(&[]));
        let (x, y) = (a.get(&at(1_765_000_000_000_000_000)), b.get(&at(1_765_003_600_000_000_000)));
        assert_eq!((a.list[x].key.as_str(), b.list[y].key.as_str()), ("300@5000", "300@5000"));
        assert_eq!(b.list[y].start - a.list[x].start, 3_600_000_000_000);
        // A fork's child too.
        let child = event::Proc { boot_start: Some(6_000_000_000), ..p(301, 1_765_003_601_000_000_000, 300, "/bin/cat") };
        let c = b.fork(y, &child).0;
        assert_eq!(b.list[c].key, "301@6000");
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
        let (same, moved) = ps.fork(shell, &p(101, 2, 100, "/bin/bash"));
        assert_eq!((same, moved), (early, vec![early]));
        assert_eq!(ps.list[early].parent, Some(shell));
        assert_eq!(ps.list[early].terminal, Some(0));
    }

    #[test]
    fn a_terminal_has_one_shell() {
        // The terminal was made at 10 ms; its shell is pid 100.
        let mut ps = Procs::new(&[Terminal { program: None, created_ms: 10, ..terminal(100, None) }]);
        // A pid 100 that started before the terminal was made isn't its shell.
        let old = ps.get(&p(100, 5_000_000, 1, "/usr/sbin/old"));
        assert!(!ps.list[old].root);
        let shell = ps.get(&p(100, 20_000_000, 1, "/bin/zsh"));
        assert!(ps.list[shell].root);
        ps.exit(shell, 30_000_000);
        // Once the shell ended, a program given its pid is someone else.
        let reuse = ps.get(&p(100, 90_000_000, 1, "/usr/libexec/x"));
        assert_eq!((ps.list[reuse].root, ps.list[reuse].terminal), (false, None));
    }

    #[test]
    fn live_a_process_older_than_the_watcher_finds_its_family() {
        // Kiro (pid 150, in front of shell 100) ran bash 160, which ran
        // cargo 170, all before the watcher started: cargo's first line
        // names only its parent, bash, never seen.
        let mut ps = Procs::new(&[terminal(100, Some(150))]);
        let tree = |pid: i32| -> Vec<i32> {
            match pid {
                160 => vec![150, 100, 1],
                _ => vec![1],
            }
        };
        let cargo = ps.get_live(&p(170, 5, 160, "/usr/bin/cargo"), &mut { tree });
        assert_eq!((ps.list[cargo].terminal, ps.list[cargo].parent), (Some(0), None));
        // Someone else's: no shell among its parents.
        let other = ps.get_live(&p(300, 5, 290, "/usr/bin/top"), &mut { tree });
        assert_eq!(ps.list[other].terminal, None);
    }

    #[test]
    fn a_parent_that_ended_is_still_found() {
        // `( cmd & )`: the subshell forks and ends before its child's first line.
        let mut ps = Procs::new(&[terminal(100, None)]);
        let shell = ps.get(&p(100, 1, 1, "/bin/bash"));
        let sub = ps.fork(shell, &p(101, 2, 100, "/bin/bash")).0;
        ps.exit(sub, 4);
        let child = ps.get(&p(102, 3, 101, "/bin/sleep"));
        assert_eq!((ps.list[child].parent, ps.list[child].terminal), (Some(sub), Some(0)));
        // Started after that subshell ended: some other pid 101's child.
        let late = ps.get(&p(103, 10, 101, "/bin/cat"));
        assert_eq!(ps.list[late].parent, None);
    }
}
