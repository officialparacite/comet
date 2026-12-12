//! Herdr's spaces and terminals, as its commands print them (DESIGN.md §7 and
//! its appendix):
//! - `herdr-app ls`: each space's id, name and folder, and its tabs;
//! - `hc ls --json`: which program each terminal runs (`agent`: `kiro-cli`
//!   for Kiro, `zsh` for a plain shell);
//! - `hc events --json`'s first line: every terminal's record (`address`,
//!   `pid` = its shell, `labels` with `herdr.space` and `herdr.tab`,
//!   `foreground`).
//!
//! Live, comet-core runs those commands (phase 2). A replay reads them from
//! one file holding the three outputs under the commands' names.
use crate::err::{io, Code, Error, Result};
use crate::settings::Platform;
use serde::Deserialize;
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Deserialize)]
pub struct State {
    #[serde(rename = "herdr-app ls")]
    pub ls: Ls,
    #[serde(rename = "hc ls --json")]
    pub hc_ls: HcLs,
    #[serde(rename = "hc events --json")]
    pub events: Snapshot,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Ls {
    pub spaces: Vec<LsSpace>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LsSpace {
    pub id: String,
    pub name: String,
    pub folder: String,
    #[serde(default)]
    pub machine: Option<serde_json::Value>,
    #[serde(default)]
    pub active: bool,
    #[serde(default)]
    pub tabs: Vec<LsTab>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LsTab {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub terminals: Vec<LsTerminal>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LsTerminal {
    pub terminal: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HcLs {
    pub terminals: Vec<HcTerminal>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HcTerminal {
    pub address: String,
    #[serde(default)]
    pub agent: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Snapshot {
    /// hc's event number when it was taken: the events after it follow.
    #[serde(default)]
    pub seq: Option<u64>,
    pub terminals: Vec<SnapTerminal>,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct SnapTerminal {
    pub address: String,
    /// Its shell's pid (null while hc is still starting its program).
    #[serde(default)]
    pub pid: Option<i32>,
    #[serde(default)]
    pub labels: HashMap<String, String>,
    #[serde(default)]
    pub foreground: Option<Foreground>,
    #[serde(default)]
    pub created_ms: Option<i64>,
    /// The folder its shell started in (hc's `cwd`; it may be stale: the
    /// live one is `foreground.cwd`).
    #[serde(default)]
    pub cwd: Option<String>,
    /// `live`, or `finished` once its shell ended.
    #[serde(default)]
    pub state: Option<String>,
}

/// One line of `hc events --json` (hc's API, `hc schema`): the first is a
/// snapshot of every terminal, then JSON-RPC notifications: `event` for
/// each change, `heartbeat` every 15 s, and `missed` with a fresh snapshot
/// when hc dropped changes for a reader that fell behind.
#[derive(Debug, Clone)]
pub enum HcLine {
    Snapshot(Snapshot),
    /// `created` (data: the whole record), `foreground` (`{argv, cwd, name,
    /// pid}`), `finished`, `removed`, `restarted`, `lost`, `labels`, `keep`,
    /// `status`, `turn`, `title`, `size`; `doc` with `--doc`.
    Event { kind: String, terminal: Option<String>, seq: Option<u64>, data: serde_json::Value },
    Heartbeat,
    /// Changes were dropped: the fresh snapshot, when it came with it.
    Missed(Option<Snapshot>),
    /// A notification of another kind.
    Other,
}

impl HcLine {
    pub fn parse(line: &str) -> Result<HcLine> {
        let bad = |what: &str, e: serde_json::Error| Error::new(Code::BadHerdr, format!("{what}: {e}"));
        let v: serde_json::Value = serde_json::from_str(line).map_err(|e| bad("not one of hc's event lines", e))?;
        if v.get("terminals").is_some() {
            return serde_json::from_value(v).map(HcLine::Snapshot).map_err(|e| bad("hc's snapshot", e));
        }
        let p = v.get("params").cloned().unwrap_or_default();
        match v.get("method").and_then(|m| m.as_str()).unwrap_or_default() {
            "event" => Ok(HcLine::Event {
                kind: p.get("type").and_then(|t| t.as_str()).unwrap_or_default().to_string(),
                terminal: p.get("terminal").and_then(|t| t.as_str()).map(str::to_string),
                seq: p.get("seq").and_then(|s| s.as_u64()),
                data: p.get("data").cloned().unwrap_or_default(),
            }),
            "heartbeat" => Ok(HcLine::Heartbeat),
            "missed" => {
                // The snapshot as its params, or under them.
                let snap = [Some(&p), p.get("snapshot"), p.get("result")].into_iter().flatten().find(|s| s.get("terminals").is_some());
                match snap {
                    Some(s) => serde_json::from_value(s.clone()).map(|s| HcLine::Missed(Some(s))).map_err(|e| bad("hc's snapshot", e)),
                    None => Ok(HcLine::Missed(None)),
                }
            }
            _ => Ok(HcLine::Other),
        }
    }
}

/// Herdr as comet-core serve follows it: the last `herdr-app ls`, the last
/// `hc ls --json`'s agents, and every terminal's record from `hc events`
/// (its snapshot, then each change, and `hc get` for a record read again),
/// put together as a `Herdr`.
#[derive(Debug, Clone, Default)]
pub struct Live {
    pub ls: Option<Ls>,
    pub agents: HashMap<String, Option<String>>,
    pub terminals: HashMap<String, SnapTerminal>,
    /// Events numbered up to this are in the last snapshot already.
    floor: Option<u64>,
    /// Terminals made whose record didn't come whole: read with `hc get`.
    expected: HashSet<String>,
    /// A snapshot has come: the terminals' records (their folders) are known.
    pub snapped: bool,
}

/// What one `hc events` line asks of serve.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Took {
    /// The terminals' records changed: the engine takes them.
    pub changed: bool,
    /// `herdr-app ls` read again (with `hc ls`): a terminal made or
    /// removed, or a fresh snapshot.
    pub ls: bool,
    /// `hc ls --json` read again: the program in front of a terminal
    /// changed, so its agent may have.
    pub agents: bool,
    /// This terminal's record read again (`hc get`): it restarted (a kept
    /// terminal's new shell), was lost, its labels changed, or a change of
    /// a kind serve doesn't know came.
    pub reread: Option<String>,
    /// Changes were dropped and no snapshot came: `hc events` started
    /// again, for its snapshot.
    pub restart: bool,
}

impl Live {
    /// One `hc events` line.
    pub fn take(&mut self, line: HcLine) -> Took {
        let mut took = Took::default();
        match line {
            HcLine::Snapshot(s) | HcLine::Missed(Some(s)) => {
                self.floor = s.seq;
                self.snapped = true;
                self.terminals = s.terminals.into_iter().map(|t| (t.address.clone(), t)).collect();
                self.expected.clear();
                took.changed = true;
                took.ls = true;
            }
            HcLine::Missed(None) => took.restart = true,
            HcLine::Heartbeat | HcLine::Other => {}
            // Already in the snapshot.
            HcLine::Event { seq: Some(n), .. } if self.floor.is_some_and(|f| n <= f) => {}
            HcLine::Event { kind, terminal: Some(t), data, .. } => match kind.as_str() {
                "created" => {
                    took.ls = true;
                    match serde_json::from_value::<SnapTerminal>(data) {
                        Ok(rec) => {
                            self.expected.remove(&t);
                            // Its program not started yet: its pid comes with its record later.
                            if rec.pid.is_none() {
                                took.reread = Some(t.clone());
                            }
                            self.terminals.insert(t, rec);
                            took.changed = true;
                        }
                        Err(_) => {
                            self.expected.insert(t.clone());
                            took.reread = Some(t);
                        }
                    }
                }
                "foreground" => {
                    took.agents = true;
                    if let (Some(rec), Some(pid)) = (self.terminals.get_mut(&t), data.get("pid").and_then(|p| p.as_i64())) {
                        // Where it runs: the space's folder may follow it.
                        let cwd = data.get("cwd").and_then(|c| c.as_str()).map(str::to_string);
                        rec.foreground = Some(Foreground { pid: pid as i32, cwd });
                        took.changed = true;
                    }
                }
                "finished" => {
                    if let Some(rec) = self.terminals.get_mut(&t) {
                        rec.state = Some("finished".into());
                        took.changed = true;
                    }
                }
                "removed" => {
                    self.expected.remove(&t);
                    took.changed = self.terminals.remove(&t).is_some();
                    took.ls = true;
                }
                // What a picture doesn't show: a program's own word for what
                // it does, its turns, its title, its size, whether it's kept.
                "status" | "turn" | "title" | "size" | "keep" | "doc" => {}
                // restarted, lost, labels, and kinds hc may add.
                _ => took.reread = Some(t),
            },
            HcLine::Event { .. } => {}
        }
        took
    }

    /// A terminal's record read again (`hc get <t> --json`). One removed
    /// meanwhile stays removed. Says whether it changed.
    pub fn got(&mut self, rec: SnapTerminal) -> bool {
        if !self.terminals.contains_key(&rec.address) && !self.expected.remove(&rec.address) {
            return false;
        }
        if self.terminals.get(&rec.address) == Some(&rec) {
            return false;
        }
        self.terminals.insert(rec.address.clone(), rec);
        true
    }

    /// The state as replay's file holds it, from what's known now.
    pub fn state(&self) -> State {
        let mut terminals: Vec<SnapTerminal> = self.terminals.values().cloned().collect();
        terminals.sort_by(|a, b| a.created_ms.cmp(&b.created_ms).then_with(|| a.address.cmp(&b.address)));
        State {
            ls: self.ls.clone().unwrap_or(Ls { spaces: Vec::new() }),
            hc_ls: HcLs { terminals: self.agents.iter().map(|(a, g)| HcTerminal { address: a.clone(), agent: g.clone() }).collect() },
            events: Snapshot { seq: self.floor, terminals },
        }
    }
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct Foreground {
    pub pid: i32,
    /// Its working folder now, as the OS has it (hc's `foreground.cwd`).
    #[serde(default)]
    pub cwd: Option<String>,
}

/// A space's first terminal, as Herdr names an unnamed space (0.1.21
/// model.rs `space_name`: `tabs.flat_map(root.terminals()).next()`): the
/// first terminal of the first tab that has one, in `herdr-app ls`'s order.
pub fn first_terminal(sp: &LsSpace) -> Option<&str> {
    sp.tabs.iter().flat_map(|t| t.terminals.iter()).map(|t| t.terminal.as_str()).next()
}

/// A terminal's live folder: where the program in front of it is
/// (`foreground.cwd`: an agent started from `~` in a repo says the repo),
/// else hc's `cwd`.
pub fn live_folder(rec: &SnapTerminal) -> Option<&str> {
    rec.foreground.as_ref().and_then(|f| f.cwd.as_deref()).or(rec.cwd.as_deref()).filter(|c| !c.is_empty())
}

/// A space, with its folder as eslogger names it.
#[derive(Debug, Clone, PartialEq)]
pub struct Space {
    pub id: String,
    pub name: String,
    /// The folder comet watches and the picture shows: the one Herdr names
    /// the space after (`Herdr::tops`): its first terminal's live folder's
    /// checkout top. Until that's known, and for a space with no terminal
    /// or on another machine, `herdr-app ls`'s `folder` (where its new
    /// terminals start).
    pub folder: String,
    /// The same folder as the watcher writes it (macOS's /var is /private/var).
    pub key: String,
    /// Its first terminal (`first_terminal`) and that one's live folder
    /// (`live_folder`), when Herdr has said.
    pub first: Option<String>,
    pub cwd: Option<String>,
    pub active: bool,
    /// On this machine (§13.8: a space over ssh isn't watched here).
    pub local: bool,
    /// Not in Herdr any more (its index stays, for what pointed at it).
    pub gone: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Terminal {
    pub address: String,
    /// Its shell's pid: the root of its family.
    pub shell: i32,
    /// The program in front (an agent started from the shell, say).
    pub foreground: Option<i32>,
    pub space: Option<usize>,
    /// The tab's name, as Herdr shows it.
    pub tab: Option<String>,
    /// The agent it runs (`kiro` for `kiro-cli`), or None for the owner's shell.
    pub agent: Option<String>,
    /// What `hc ls` says it runs (`zsh`, `kiro-cli`), as it says it: an
    /// idle terminal's entry is named by it (Settings › Show › Shells and
    /// idle terminals) while its shell isn't known yet.
    pub program: Option<String>,
    pub created_ms: i64,
    /// Removed from Herdr (its index stays: its processes keep their family).
    pub gone: bool,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Herdr {
    pub spaces: Vec<Space>,
    pub terminals: Vec<Terminal>,
}

/// What `hc ls` names a plain shell with: such a terminal is the owner's.
const SHELLS: [&str; 10] = ["zsh", "bash", "sh", "fish", "dash", "ksh", "tcsh", "nu", "elvish", "xonsh"];

/// An agent's name from `hc ls`'s `agent`: `kiro-cli` is `kiro`; a shell
/// (or nothing) is no agent.
pub fn agent_name(agent: Option<&str>) -> Option<String> {
    let a = agent?.trim();
    if a.is_empty() || SHELLS.contains(&a) {
        return None;
    }
    Some(a.strip_suffix("-cli").unwrap_or(a).to_string())
}

/// A folder as the watcher writes paths: `~` spelled out, no `/` at the end,
/// and on the Mac /var, /tmp and /etc as their real /private/... folders.
pub fn folder_key(folder: &str, home: &str, platform: Platform) -> String {
    let mut f = match folder.strip_prefix('~') {
        Some(rest) if rest.is_empty() || rest.starts_with('/') => format!("{}{rest}", home.trim_end_matches('/')),
        _ => folder.to_string(),
    };
    while f.len() > 1 && f.ends_with('/') {
        f.pop();
    }
    if platform == Platform::Mac {
        for top in ["/var", "/tmp", "/etc"] {
            if f == top || f.starts_with(&format!("{top}/")) {
                f = format!("/private{f}");
                break;
            }
        }
    }
    f
}

impl Herdr {
    pub fn from_state(s: &State, home: &str, platform: Platform) -> Herdr {
        let records: HashMap<&str, &SnapTerminal> = s.events.terminals.iter().map(|t| (t.address.as_str(), t)).collect();
        let spaces: Vec<Space> = s
            .ls
            .spaces
            .iter()
            .map(|sp| {
                let local = match &sp.machine {
                    None | Some(serde_json::Value::Null) => true,
                    Some(serde_json::Value::String(m)) => m.is_empty() || m == "local",
                    Some(_) => false,
                };
                // Another machine's space keeps Herdr's folder (it isn't watched here).
                let first = first_terminal(sp).filter(|_| local).map(str::to_string);
                let cwd = first.as_deref().and_then(|t| records.get(t)).and_then(|r| live_folder(r)).map(|c| folder_key(c, home, platform));
                Space {
                    id: sp.id.clone(),
                    name: sp.name.clone(),
                    folder: sp.folder.clone(),
                    key: folder_key(&sp.folder, home, platform),
                    first,
                    cwd,
                    active: sp.active,
                    local,
                    gone: false,
                }
            })
            .collect();
        let tab_names: HashMap<&str, &str> =
            s.ls.spaces.iter().flat_map(|sp| sp.tabs.iter().map(|t| (t.id.as_str(), t.name.as_str()))).collect();
        // A terminal's space and tab from herdr-app ls's tree, when its
        // labels don't say (a terminal just made).
        let mut in_tree: HashMap<&str, (usize, &str)> = HashMap::new();
        for (i, sp) in s.ls.spaces.iter().enumerate() {
            for tab in &sp.tabs {
                for t in &tab.terminals {
                    in_tree.insert(t.terminal.as_str(), (i, tab.name.as_str()));
                }
            }
        }
        let agents: HashMap<&str, Option<&str>> = s.hc_ls.terminals.iter().map(|t| (t.address.as_str(), t.agent.as_deref())).collect();
        let mut terminals: Vec<Terminal> = s
            .events
            .terminals
            .iter()
            .map(|t| {
                let tree = in_tree.get(t.address.as_str());
                let space =
                    t.labels.get("herdr.space").and_then(|id| spaces.iter().position(|sp| &sp.id == id)).or(tree.map(|x| x.0));
                let tab = t
                    .labels
                    .get("herdr.tab")
                    .and_then(|id| tab_names.get(id.as_str()))
                    .map(|n| n.to_string())
                    .or(tree.map(|x| x.1.to_string()));
                Terminal {
                    address: t.address.clone(),
                    // No pid yet: no process is its shell.
                    shell: t.pid.unwrap_or(-1),
                    foreground: t.foreground.as_ref().map(|f| f.pid).filter(|&p| Some(p) != t.pid),
                    space,
                    tab,
                    agent: agent_name(agents.get(t.address.as_str()).copied().flatten()),
                    program: agents.get(t.address.as_str()).copied().flatten().map(str::trim).filter(|a| !a.is_empty()).map(str::to_string),
                    created_ms: t.created_ms.unwrap_or(0),
                    // Its shell ended: its pid may go to someone else.
                    gone: t.state.as_deref() == Some("finished"),
                }
            })
            .collect();
        terminals.sort_by_key(|t| t.created_ms);
        let mut h = Herdr { spaces, terminals };
        h.add_mac();
        h
    }

    /// Whole Mac (track.rs): the space `mac`, its folder `/`, on this
    /// machine, with no terminals of its own; after Herdr's own spaces, so
    /// their indices are Herdr's. Not when Herdr has a space of that id.
    pub fn add_mac(&mut self) {
        if self.spaces.iter().any(|s| s.id == crate::track::MAC) {
            return;
        }
        self.spaces.push(Space {
            id: crate::track::MAC.into(),
            name: crate::track::MAC_NAME.into(),
            folder: "/".into(),
            key: "/".into(),
            first: None,
            cwd: None,
            active: false,
            local: true,
            gone: false,
        });
    }

    pub fn load(path: &Path, home: &str, platform: Platform) -> Result<Herdr> {
        let text = std::fs::read_to_string(path).map_err(|e| io(&path.display().to_string(), e))?;
        let state: State = serde_json::from_str(&text).map_err(|e| {
            Error::new(Code::BadHerdr, format!("not Herdr's state: {e}"))
                .help(r#"it holds the outputs of "herdr-app ls", "hc ls --json" and "hc events --json" (its first line) under those names"#)
                .at(path.display().to_string())
        })?;
        let mut h = Herdr::from_state(&state, home, platform);
        // A recording's folders may be gone: a folder not there is its own top.
        let real_home = std::fs::canonicalize(home).unwrap_or_else(|_| home.into());
        h.tops(|cwd| {
            let real = std::fs::canonicalize(cwd).unwrap_or_else(|_| cwd.into());
            Some(crate::folders::checkout_top(&real, &real_home).display().to_string())
        });
        Ok(h)
    }

    /// Each local space with a first terminal whose live folder is known
    /// takes that folder's checkout top (`top`: None while it's being looked
    /// up) as its folder and key; the others keep `herdr-app ls`'s folder.
    /// Returns the spaces whose top isn't known yet.
    pub fn tops(&mut self, mut top: impl FnMut(&str) -> Option<String>) -> Vec<usize> {
        let mut waiting = Vec::new();
        for (i, sp) in self.spaces.iter_mut().enumerate() {
            let Some(cwd) = sp.cwd.as_deref().filter(|_| sp.local) else { continue };
            match top(cwd) {
                Some(t) => {
                    sp.folder = t.clone();
                    sp.key = t;
                }
                None => waiting.push(i),
            }
        }
        waiting
    }

    /// A space by its id or its name (one that's gone isn't found).
    pub fn space(&self, which: &str) -> Option<usize> {
        let here = |s: &&Space| !s.gone;
        self.spaces.iter().position(|s| here(&s) && s.id == which).or_else(|| self.spaces.iter().position(|s| here(&s) && s.name == which))
    }

    /// The agents of a space's terminals, in the order their terminals appeared.
    pub fn agents(&self, space: usize) -> Vec<String> {
        let mut out: Vec<String> = Vec::new();
        let mut terms: Vec<&Terminal> = self.terminals.iter().filter(|t| t.space == Some(space) && !t.gone).collect();
        terms.sort_by_key(|t| t.created_ms);
        for t in terms {
            if let Some(a) = &t.agent {
                if !out.contains(a) {
                    out.push(a.clone());
                }
            }
        }
        out
    }
}

/// How long a space's new folder must hold before the space takes it.
pub const FOLDER_HOLD: Duration = Duration::from_secs(10);

/// Each space's folder as it holds (serve): a space takes a new folder
/// (its first terminal gone to another repo, its first tab closed) only
/// once that folder has held for FOLDER_HOLD (`$COMET_FOLDER_HOLD_MS` in
/// tests), so a quick `cd` elsewhere and back starts nothing again.
/// Meanwhile it keeps the folder it has, and its record with it. A space
/// seen the first time takes its folder at once, and so does one whose
/// folder was only a stand-in (`herdr-app ls`'s, its first terminal's
/// record not known yet, as when serve starts before Herdr) once its first
/// terminal's live folder is known.
#[derive(Debug)]
pub struct Settled {
    /// Each space's folder (by id): its key and folder, and whether it came
    /// from its first terminal's live folder.
    now: HashMap<String, (String, String, bool)>,
    /// A different folder each space has had since then, and since when.
    next: HashMap<String, (String, String, Instant)>,
    /// How long a new folder must hold (FOLDER_HOLD; tests: shorter).
    hold: Duration,
}

impl Default for Settled {
    fn default() -> Settled {
        Settled::new(FOLDER_HOLD)
    }
}

impl Settled {
    /// A space's new folder counts once it has held for `hold`.
    pub fn new(hold: Duration) -> Settled {
        Settled { now: HashMap::new(), next: HashMap::new(), hold }
    }

    /// Gives each of `fresh`'s spaces the folder that holds at `now`.
    /// `unknown`: the spaces whose folder is still being looked up; one
    /// that has a folder already keeps it meanwhile (and leaves `unknown`:
    /// it stays watched). Returns when a new folder will have held, for
    /// serve to look again then.
    pub fn hold(&mut self, fresh: &mut Herdr, unknown: &mut HashSet<String>, now: Instant) -> Option<Instant> {
        let ids: HashSet<&str> = fresh.spaces.iter().map(|s| s.id.as_str()).collect();
        self.now.retain(|id, _| ids.contains(id.as_str()));
        self.next.retain(|id, _| ids.contains(id.as_str()));
        let mut due: Option<Instant> = None;
        for sp in fresh.spaces.iter_mut() {
            let live = sp.cwd.is_some();
            let Some((key, folder, was_live)) = self.now.get(&sp.id).cloned() else {
                if !unknown.contains(&sp.id) {
                    self.now.insert(sp.id.clone(), (sp.key.clone(), sp.folder.clone(), live));
                }
                continue;
            };
            if unknown.remove(&sp.id) {
                (sp.key, sp.folder) = (key, folder);
                continue;
            }
            // The same folder, or the first live one after a stand-in.
            if sp.key == key || (live && !was_live) {
                self.next.remove(&sp.id);
                self.now.insert(sp.id.clone(), (sp.key.clone(), sp.folder.clone(), live));
                continue;
            }
            let since = match self.next.get(&sp.id) {
                Some((k, _, since)) if *k == sp.key => *since,
                _ => {
                    self.next.insert(sp.id.clone(), (sp.key.clone(), sp.folder.clone(), now));
                    now
                }
            };
            if now.saturating_duration_since(since) >= self.hold {
                self.next.remove(&sp.id);
                self.now.insert(sp.id.clone(), (sp.key.clone(), sp.folder.clone(), live));
            } else {
                let at = since + self.hold;
                due = Some(due.map_or(at, |d| d.min(at)));
                (sp.key, sp.folder) = (key, folder);
            }
        }
        due
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_spaces_new_folder_counts_once_it_has_held_ten_seconds() {
        // The clock stepped by hand: `at(ms)` is ms after t0.
        let t0 = Instant::now();
        let at = |ms: u64| t0 + Duration::from_millis(ms);
        fn herdr(id: &str, key: &str) -> Herdr {
            let sp = Space {
                id: id.into(),
                name: "p".into(),
                folder: key.into(),
                key: key.into(),
                first: Some("t1".into()),
                cwd: Some(key.into()),
                active: true,
                local: true,
                gone: false,
            };
            Herdr { spaces: vec![sp], ..Herdr::default() }
        }
        // The folder the space has at `ms` when Herdr says `key`, and when to look again.
        fn step(held: &mut Settled, key: &str, now: Instant, unknown: &mut HashSet<String>) -> (String, Option<Instant>) {
            let mut fresh = herdr("sp1", key);
            let due = held.hold(&mut fresh, unknown, now);
            assert_eq!(fresh.spaces[0].folder, fresh.spaces[0].key, "folder and key go together");
            (fresh.spaces[0].key.clone(), due)
        }
        let (mut held, mut unknown) = (Settled::default(), HashSet::new());
        let p = |s: &str| s.to_string();
        assert_eq!(step(&mut held, "/p1", at(0), &mut unknown), (p("/p1"), None), "the first folder at once");
        // A quick cd elsewhere and back: nothing starts again.
        assert_eq!(step(&mut held, "/p2", at(1_000), &mut unknown), (p("/p1"), Some(at(11_000))));
        assert_eq!(step(&mut held, "/p2", at(6_000), &mut unknown), (p("/p1"), Some(at(11_000))));
        assert_eq!(step(&mut held, "/p1", at(7_000), &mut unknown), (p("/p1"), None));
        // Away again: 10 s from this move, not the last one.
        assert_eq!(step(&mut held, "/p2", at(8_000), &mut unknown), (p("/p1"), Some(at(18_000))));
        assert_eq!(step(&mut held, "/p2", at(17_999), &mut unknown), (p("/p1"), Some(at(18_000))));
        // Somewhere else before it held: the count starts over.
        assert_eq!(step(&mut held, "/p3", at(17_999), &mut unknown), (p("/p1"), Some(at(27_999))));
        assert_eq!(step(&mut held, "/p3", at(27_998), &mut unknown), (p("/p1"), Some(at(27_999))));
        assert_eq!(step(&mut held, "/p3", at(27_999), &mut unknown), (p("/p3"), None), "held 10 s: taken");
        assert_eq!(step(&mut held, "/p3", at(40_000), &mut unknown), (p("/p3"), None));
        // A new folder still being looked up: the old one stays, watched.
        unknown.insert(p("sp1"));
        assert_eq!(step(&mut held, "/from-herdr-ls", at(41_000), &mut unknown), (p("/p3"), None));
        assert!(unknown.is_empty(), "it stays watched at its folder");
        // A space seen the first time while its folder is looked up waits for it, then takes it at once.
        let mut fresh = herdr("sp2", "/q");
        let mut waiting = HashSet::from([p("sp2")]);
        assert_eq!(held.hold(&mut fresh, &mut waiting, at(42_000)), None);
        assert!(waiting.contains("sp2"), "not watched until its folder is known");
        assert_eq!(held.hold(&mut fresh, &mut HashSet::new(), at(42_500)), None);
        assert_eq!(fresh.spaces[0].key, "/q");
        // A space removed, then back: a new space, its folder at once.
        assert_eq!(held.hold(&mut Herdr::default(), &mut HashSet::new(), at(50_000)), None);
        assert_eq!(step(&mut held, "/p9", at(51_000), &mut unknown), (p("/p9"), None));
        // Seen before its first terminal's record (serve up before Herdr):
        // herdr-app ls's folder stands in, and the first live folder
        // replaces it at once; after that, a new one holds again.
        let stand_in = |key: &str| {
            let mut h = herdr("sp3", key);
            h.spaces[0].cwd = None;
            h
        };
        let mut fresh = stand_in("/made-from");
        assert_eq!(held.hold(&mut fresh, &mut HashSet::new(), at(60_000)), None);
        assert_eq!(fresh.spaces[0].key, "/made-from");
        let mut fresh = herdr("sp3", "/live");
        assert_eq!(held.hold(&mut fresh, &mut HashSet::new(), at(60_500)), None, "taken at once");
        assert_eq!(fresh.spaces[0].key, "/live");
        let mut fresh = herdr("sp3", "/live2");
        assert_eq!(held.hold(&mut fresh, &mut HashSet::new(), at(61_000)), Some(at(71_000)), "a live folder holds");
        assert_eq!(fresh.spaces[0].key, "/live");
        // Its first terminal gone (no record): herdr-app ls's folder holds too.
        let mut fresh = stand_in("/made-from");
        assert_eq!(held.hold(&mut fresh, &mut HashSet::new(), at(62_000)), Some(at(72_000)));
        assert_eq!(fresh.spaces[0].key, "/live");
        let mut fresh = stand_in("/made-from");
        assert_eq!(held.hold(&mut fresh, &mut HashSet::new(), at(72_000)), None);
        assert_eq!(fresh.spaces[0].key, "/made-from");
        // A stand-in held the same as the live folder: the live one next time.
        let mut fresh = herdr("sp3", "/made-from");
        assert_eq!(held.hold(&mut fresh, &mut HashSet::new(), at(73_000)), None);
        let mut fresh = herdr("sp3", "/live3");
        assert_eq!(held.hold(&mut fresh, &mut HashSet::new(), at(73_500)), Some(at(83_500)), "it was live: it holds");
    }

    #[test]
    fn agents_and_shells() {
        assert_eq!(agent_name(Some("kiro-cli")).as_deref(), Some("kiro"));
        assert_eq!(agent_name(Some("claude")).as_deref(), Some("claude"));
        assert_eq!(agent_name(Some("zsh")), None);
        assert_eq!(agent_name(None), None);
    }

    #[test]
    fn folders_as_the_watcher_writes_them() {
        let mac = Platform::Mac;
        assert_eq!(folder_key("~/Repos/rift/", "/Users/owner", mac), "/Users/owner/Repos/rift");
        assert_eq!(folder_key("/var/folders/00/x", "/Users/owner", mac), "/private/var/folders/00/x");
        assert_eq!(folder_key("/private/var/folders/00/x", "/Users/owner", mac), "/private/var/folders/00/x");
        assert_eq!(folder_key("/tmp", "/Users/owner", mac), "/private/tmp");
        assert_eq!(folder_key("/variable", "/Users/owner", mac), "/variable");
        assert_eq!(folder_key("/tmp/x", "/home/owner", Platform::Linux), "/tmp/x");
    }

    #[test]
    fn live_follows_hc_events_lines() {
        let mut live = Live::default();
        let ls: Ls = serde_json::from_str(
            r#"{"spaces": [{"id": "sp1", "name": "p", "folder": "/p", "machine": null, "active": true,
                 "tabs": [{"id": "tabA", "name": "1", "terminals": [{"terminal": "t1"}, {"terminal": "t2"}]}]}]}"#,
        )
        .unwrap();
        live.ls = Some(ls);
        let take = |live: &mut Live, line: &str| live.take(HcLine::parse(line).unwrap());
        let snap = r#"{"channel":null,"seq":0,"terminals":[{"address":"t1","pid":10,"labels":{"herdr.space":"sp1","herdr.tab":"tabA"},"created_ms":1,"state":"live","screen":"x"}]}"#;
        assert_eq!(take(&mut live, snap), Took { changed: true, ls: true, ..Took::default() });
        // A new terminal whose labels come empty: herdr-app ls's tree places it.
        let created = r#"{"jsonrpc":"2.0","method":"event","params":{"type":"created","terminal":"t2","seq":1,"data":{"address":"t2","pid":20,"labels":{},"created_ms":2,"state":"live"}}}"#;
        assert_eq!(take(&mut live, created), Took { changed: true, ls: true, ..Took::default() });
        // Its program in front: hc ls says the agent (herdr-app ls isn't read).
        let front = r#"{"jsonrpc":"2.0","method":"event","params":{"type":"foreground","terminal":"t2","seq":2,"data":{"argv":["kiro-cli"],"cwd":"/p","name":"kiro-cli","pid":25}}}"#;
        assert_eq!(take(&mut live, front), Took { changed: true, agents: true, ..Took::default() });
        live.agents.insert("t2".into(), Some("kiro-cli".into()));
        let h = Herdr::from_state(&live.state(), "/Users/o", Platform::Mac);
        let t2 = h.terminals.iter().find(|t| t.address == "t2").unwrap();
        assert_eq!((t2.space, t2.tab.as_deref(), t2.foreground, t2.agent.as_deref(), t2.gone), (Some(0), Some("1"), Some(25), Some("kiro"), false));
        // Its shell ends: gone (its pid may be someone else's soon); then removed.
        let done = r#"{"jsonrpc":"2.0","method":"event","params":{"type":"finished","terminal":"t2","seq":3,"data":{"exit_code":0,"finished_ms":9,"reason":"exit","signal":null}}}"#;
        assert!(take(&mut live, done).changed);
        let h = Herdr::from_state(&live.state(), "/Users/o", Platform::Mac);
        assert!(h.terminals.iter().find(|t| t.address == "t2").unwrap().gone);
        let removed = r#"{"jsonrpc":"2.0","method":"event","params":{"type":"removed","terminal":"t2","seq":4,"data":{}}}"#;
        assert_eq!(take(&mut live, removed), Took { changed: true, ls: true, ..Took::default() });
        assert_eq!(Herdr::from_state(&live.state(), "/Users/o", Platform::Mac).terminals.len(), 1);
        assert_eq!(take(&mut live, r#"{"jsonrpc":"2.0","method":"event","params":{"type":"doc","seq":5,"data":{}}}"#), Took::default());
    }

    #[test]
    fn live_reads_a_record_again_when_hc_says_less_than_it() {
        let mut live = Live::default();
        let take = |live: &mut Live, line: &str| live.take(HcLine::parse(line).unwrap());
        let ev = |kind: &str, seq: u64, data: &str| format!(r#"{{"jsonrpc":"2.0","method":"event","params":{{"type":"{kind}","terminal":"t1","seq":{seq},"data":{data}}}}}"#);
        // A terminal still starting has no pid yet: the snapshot is read all the same.
        let snap = r#"{"channel":null,"seq":10,"terminals":[{"address":"t1","pid":10,"labels":{"herdr.space":"sp1"},"created_ms":1,"state":"live"},{"address":"t9","pid":null,"labels":{},"created_ms":2,"state":"live"}]}"#;
        assert!(take(&mut live, snap).changed);
        let h = Herdr::from_state(&live.state(), "/Users/o", Platform::Mac);
        assert_eq!(h.terminals.iter().map(|t| (t.address.as_str(), t.shell)).collect::<Vec<_>>(), [("t1", 10), ("t9", -1)]);
        // A kept terminal's program ended and hc started a new shell; it was
        // lost; its labels changed; a kind hc may add: each reads t1's record again.
        for kind in ["restarted", "lost", "labels", "something_new"] {
            assert_eq!(take(&mut live, &ev(kind, 11, "{}")), Took { reread: Some("t1".into()), ..Took::default() }, "{kind}");
        }
        // What a picture doesn't show, and the heartbeat: nothing.
        for kind in ["status", "turn", "title", "size", "keep"] {
            assert_eq!(take(&mut live, &ev(kind, 12, "{}")), Took::default(), "{kind}");
        }
        assert_eq!(take(&mut live, r#"{"jsonrpc":"2.0","method":"heartbeat","params":{"seq":14041}}"#), Took::default());
        // An event already in the snapshot (its seq not above the snapshot's) is passed over.
        assert_eq!(take(&mut live, &ev("removed", 10, "{}")), Took::default());
        // The record read again: the new shell's pid.
        let mut rec: SnapTerminal = serde_json::from_str(r#"{"address":"t1","pid":77,"labels":{"herdr.space":"sp1"},"created_ms":1,"state":"live"}"#).unwrap();
        assert!(live.got(rec.clone()));
        assert!(!live.got(rec.clone()), "the same record again: no change");
        assert_eq!(Herdr::from_state(&live.state(), "/Users/o", Platform::Mac).terminals[0].shell, 77);
        // One removed meanwhile stays removed.
        assert!(take(&mut live, &ev("removed", 13, "{}")).changed);
        rec.pid = Some(78);
        assert!(!live.got(rec.clone()));
        assert!(!live.terminals.contains_key("t1"));
        // A terminal made whose record didn't come whole: read again, and taken.
        let t = take(&mut live, &ev("created", 14, "{}"));
        assert_eq!((t.reread.as_deref(), t.ls), (Some("t1"), true));
        assert!(live.got(rec));
        // hc dropped changes: the fresh snapshot that comes with it is taken whole.
        let missed = r#"{"jsonrpc":"2.0","method":"missed","params":{"seq":40,"terminals":[{"address":"t3","pid":30,"labels":{},"created_ms":3,"state":"live"}]}}"#;
        assert_eq!(take(&mut live, missed), Took { changed: true, ls: true, ..Took::default() });
        assert_eq!(live.terminals.keys().collect::<Vec<_>>(), ["t3"]);
        assert_eq!(take(&mut live, &ev("removed", 40, "{}")), Took::default(), "in that snapshot already");
        // Without one: hc events is started again, for its snapshot.
        assert_eq!(take(&mut live, r#"{"jsonrpc":"2.0","method":"missed","params":{"seq":50}}"#), Took { restart: true, ..Took::default() });
    }

    #[test]
    fn a_terminals_live_folder_is_where_the_program_in_front_is() {
        let mut live = Live::default();
        let take = |live: &mut Live, line: &str| live.take(HcLine::parse(line).unwrap());
        assert!(!live.snapped);
        let snap = r#"{"seq":0,"terminals":[{"address":"t1","pid":10,"labels":{},"created_ms":1,"state":"live","cwd":"/home/o","foreground":{"pid":11,"name":"kiro-cli","argv":["kiro-cli"],"cwd":"/w/p2"}}]}"#;
        take(&mut live, snap);
        assert!(live.snapped);
        assert_eq!(live_folder(&live.terminals["t1"]), Some("/w/p2"), "foreground.cwd before cwd");
        // The program in front changes: hc's event says where it is.
        let ev = r#"{"jsonrpc":"2.0","method":"event","params":{"type":"foreground","terminal":"t1","seq":1,"data":{"argv":["zsh"],"cwd":"/w/p3","name":"zsh","pid":10}}}"#;
        assert!(take(&mut live, ev).changed);
        assert_eq!(live_folder(&live.terminals["t1"]), Some("/w/p3"));
        // A finished program: hc's cwd.
        live.terminals.get_mut("t1").unwrap().foreground = None;
        assert_eq!(live_folder(&live.terminals["t1"]), Some("/home/o"));
        let ls: Ls = serde_json::from_str(
            r#"{"spaces": [{"id": "sp1", "name": "p", "folder": "/w/p1", "machine": null, "active": true,
                 "tabs": [{"id": "tab0", "name": "1", "terminals": []}, {"id": "tabA", "name": "2", "terminals": [{"terminal": "t1"}]}]}]}"#,
        )
        .unwrap();
        assert_eq!(first_terminal(&ls.spaces[0]), Some("t1"));
        live.ls = Some(ls);
        let mut h = Herdr::from_state(&live.state(), "/home/o", Platform::Linux);
        assert_eq!((h.spaces[0].first.as_deref(), h.spaces[0].cwd.as_deref(), h.spaces[0].folder.as_str()), (Some("t1"), Some("/home/o"), "/w/p1"));
        // Its top not looked up yet: waiting, Herdr's folder meanwhile; then the top.
        assert_eq!(h.tops(|_| None), [0]);
        assert_eq!(h.spaces[0].key, "/w/p1");
        assert!(h.tops(|c| Some(c.to_string())).is_empty());
        assert_eq!((h.spaces[0].folder.as_str(), h.spaces[0].key.as_str()), ("/home/o", "/home/o"));
    }

    #[test]
    fn reads_the_three_commands() {
        let state: State = serde_json::from_str(
            r#"{
              "herdr-app ls": {"spaces": [{"id": "sp1", "name": "rift", "folder": "/p", "machine": null, "active": true,
                 "tabs": [{"id": "tabA", "name": "1", "terminals": [{"terminal": "t1"}]}]}], "recent": []},
              "hc ls --json": {"terminals": [{"address": "t1", "agent": "kiro-cli"}, {"address": "t2", "agent": "zsh"}]},
              "hc events --json": {"channel": null, "seq": 0, "terminals": [
                 {"address": "t2", "pid": 20, "labels": {"herdr.space": "sp1", "herdr.tab": "tabA"}, "created_ms": 2},
                 {"address": "t1", "pid": 10, "labels": {"herdr.space": "sp1", "herdr.tab": "tabA"}, "foreground": {"pid": 11}, "created_ms": 1}]}
            }"#,
        )
        .unwrap();
        let h = Herdr::from_state(&state, "/Users/owner", Platform::Mac);
        assert_eq!(h.terminals[0].address, "t1", "in the order they appeared");
        assert_eq!(h.terminals[0].agent.as_deref(), Some("kiro"));
        assert_eq!(h.terminals[0].foreground, Some(11));
        assert_eq!(h.terminals[0].tab.as_deref(), Some("1"));
        assert_eq!(h.terminals[1].agent, None);
        assert_eq!(h.space("rift"), Some(0));
        assert_eq!(h.space("sp1"), Some(0));
        assert_eq!(h.agents(0), ["kiro"]);
        assert!(h.spaces[0].local);
    }
}
