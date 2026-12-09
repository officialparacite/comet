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
use std::collections::HashMap;
use std::path::Path;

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
    pub terminals: Vec<SnapTerminal>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SnapTerminal {
    pub address: String,
    pub pid: i32,
    #[serde(default)]
    pub labels: HashMap<String, String>,
    #[serde(default)]
    pub foreground: Option<Foreground>,
    #[serde(default)]
    pub created_ms: Option<i64>,
    /// `live`, or `finished` once its shell ended.
    #[serde(default)]
    pub state: Option<String>,
}

/// One line of `hc events --json`: the first is a snapshot of every
/// terminal, then one JSON-RPC line a change.
#[derive(Debug, Clone)]
pub enum HcLine {
    Snapshot(Snapshot),
    /// `created` (data: the whole record), `foreground` (`{argv, cwd, name,
    /// pid}`), `finished`, `removed`; `doc` with `--doc`; others pass.
    Event { kind: String, terminal: Option<String>, data: serde_json::Value },
}

impl HcLine {
    pub fn parse(line: &str) -> Result<HcLine> {
        let v: serde_json::Value = serde_json::from_str(line).map_err(|e| Error::new(Code::BadHerdr, format!("not one of hc's event lines: {e}")))?;
        if v.get("terminals").is_some() {
            let s: Snapshot = serde_json::from_value(v).map_err(|e| Error::new(Code::BadHerdr, format!("hc's snapshot: {e}")))?;
            return Ok(HcLine::Snapshot(s));
        }
        let p = v.get("params").cloned().unwrap_or_default();
        Ok(HcLine::Event {
            kind: p.get("type").and_then(|t| t.as_str()).unwrap_or_default().to_string(),
            terminal: p.get("terminal").and_then(|t| t.as_str()).map(str::to_string),
            data: p.get("data").cloned().unwrap_or_default(),
        })
    }
}

/// Herdr as comet-core serve follows it: the last `herdr-app ls`, the last
/// `hc ls --json`'s agents, and every terminal's record from `hc events`
/// (its snapshot, then each change), put together as a `Herdr`.
#[derive(Debug, Clone, Default)]
pub struct Live {
    pub ls: Option<Ls>,
    pub agents: HashMap<String, Option<String>>,
    pub terminals: HashMap<String, SnapTerminal>,
}

impl Live {
    /// One `hc events` line. Says whether the terminals changed (then
    /// `hc ls` may say a new agent).
    pub fn take(&mut self, line: HcLine) -> bool {
        match line {
            HcLine::Snapshot(s) => {
                self.terminals = s.terminals.into_iter().map(|t| (t.address.clone(), t)).collect();
                true
            }
            HcLine::Event { kind, terminal: Some(t), data } => match kind.as_str() {
                "created" => match serde_json::from_value::<SnapTerminal>(data) {
                    Ok(rec) => {
                        self.terminals.insert(t, rec);
                        true
                    }
                    Err(_) => false,
                },
                "foreground" => match (self.terminals.get_mut(&t), data.get("pid").and_then(|p| p.as_i64())) {
                    (Some(rec), Some(pid)) => {
                        rec.foreground = Some(Foreground { pid: pid as i32 });
                        true
                    }
                    _ => false,
                },
                "finished" => match self.terminals.get_mut(&t) {
                    Some(rec) => {
                        rec.state = Some("finished".into());
                        true
                    }
                    None => false,
                },
                "removed" => self.terminals.remove(&t).is_some(),
                _ => false,
            },
            HcLine::Event { .. } => false,
        }
    }

    /// The state as replay's file holds it, from what's known now.
    pub fn state(&self) -> State {
        let mut terminals: Vec<SnapTerminal> = self.terminals.values().cloned().collect();
        terminals.sort_by(|a, b| a.created_ms.cmp(&b.created_ms).then_with(|| a.address.cmp(&b.address)));
        State {
            ls: self.ls.clone().unwrap_or(Ls { spaces: Vec::new() }),
            hc_ls: HcLs { terminals: self.agents.iter().map(|(a, g)| HcTerminal { address: a.clone(), agent: g.clone() }).collect() },
            events: Snapshot { terminals },
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct Foreground {
    pub pid: i32,
}

/// A space, with its folder as eslogger names it.
#[derive(Debug, Clone, PartialEq)]
pub struct Space {
    pub id: String,
    pub name: String,
    /// The folder as Herdr gives it (the picture shows this one).
    pub folder: String,
    /// The same folder as the watcher writes it (macOS's /var is /private/var).
    pub key: String,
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
        let spaces: Vec<Space> = s
            .ls
            .spaces
            .iter()
            .map(|sp| Space {
                id: sp.id.clone(),
                name: sp.name.clone(),
                folder: sp.folder.clone(),
                key: folder_key(&sp.folder, home, platform),
                active: sp.active,
                local: match &sp.machine {
                    None | Some(serde_json::Value::Null) => true,
                    Some(serde_json::Value::String(m)) => m.is_empty() || m == "local",
                    Some(_) => false,
                },
                gone: false,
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
                    shell: t.pid,
                    foreground: t.foreground.as_ref().map(|f| f.pid).filter(|&p| p != t.pid),
                    space,
                    tab,
                    agent: agent_name(agents.get(t.address.as_str()).copied().flatten()),
                    created_ms: t.created_ms.unwrap_or(0),
                    // Its shell ended: its pid may go to someone else.
                    gone: t.state.as_deref() == Some("finished"),
                }
            })
            .collect();
        terminals.sort_by_key(|t| t.created_ms);
        Herdr { spaces, terminals }
    }

    pub fn load(path: &Path, home: &str, platform: Platform) -> Result<Herdr> {
        let text = std::fs::read_to_string(path).map_err(|e| io(&path.display().to_string(), e))?;
        let state: State = serde_json::from_str(&text).map_err(|e| {
            Error::new(Code::BadHerdr, format!("not Herdr's state: {e}"))
                .help(r#"it holds the outputs of "herdr-app ls", "hc ls --json" and "hc events --json" (its first line) under those names"#)
                .at(path.display().to_string())
        })?;
        Ok(Herdr::from_state(&state, home, platform))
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

#[cfg(test)]
mod tests {
    use super::*;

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
        let snap = r#"{"channel":null,"seq":0,"terminals":[{"address":"t1","pid":10,"labels":{"herdr.space":"sp1","herdr.tab":"tabA"},"created_ms":1,"state":"live","screen":"x"}]}"#;
        assert!(live.take(HcLine::parse(snap).unwrap()));
        // A new terminal whose labels come empty: herdr-app ls's tree places it.
        let created = r#"{"jsonrpc":"2.0","method":"event","params":{"type":"created","terminal":"t2","seq":1,"data":{"address":"t2","pid":20,"labels":{},"created_ms":2,"state":"live"}}}"#;
        assert!(live.take(HcLine::parse(created).unwrap()));
        let front = r#"{"jsonrpc":"2.0","method":"event","params":{"type":"foreground","terminal":"t2","seq":2,"data":{"argv":["kiro-cli"],"cwd":"/p","name":"kiro-cli","pid":25}}}"#;
        assert!(live.take(HcLine::parse(front).unwrap()));
        live.agents.insert("t2".into(), Some("kiro-cli".into()));
        let h = Herdr::from_state(&live.state(), "/Users/o", Platform::Mac);
        let t2 = h.terminals.iter().find(|t| t.address == "t2").unwrap();
        assert_eq!((t2.space, t2.tab.as_deref(), t2.foreground, t2.agent.as_deref(), t2.gone), (Some(0), Some("1"), Some(25), Some("kiro"), false));
        // Its shell ends: gone (its pid may be someone else's soon); then removed.
        let done = r#"{"jsonrpc":"2.0","method":"event","params":{"type":"finished","terminal":"t2","seq":3,"data":{"exit_code":0,"finished_ms":9,"reason":"exit","signal":null}}}"#;
        assert!(live.take(HcLine::parse(done).unwrap()));
        let h = Herdr::from_state(&live.state(), "/Users/o", Platform::Mac);
        assert!(h.terminals.iter().find(|t| t.address == "t2").unwrap().gone);
        let removed = r#"{"jsonrpc":"2.0","method":"event","params":{"type":"removed","terminal":"t2","seq":4,"data":{}}}"#;
        assert!(live.take(HcLine::parse(removed).unwrap()));
        assert_eq!(Herdr::from_state(&live.state(), "/Users/o", Platform::Mac).terminals.len(), 1);
        assert!(!live.take(HcLine::parse(r#"{"jsonrpc":"2.0","method":"event","params":{"type":"doc","seq":5,"data":{}}}"#).unwrap()));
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
