//! The folder a space means: the one Herdr names it after (0.1.21 model.rs
//! `space_name`): its first terminal (the first tab that has one, its first
//! terminal) → that terminal's live folder (`foreground.cwd`, else `cwd`) →
//! its checkout's top (a linked worktree's own), else that folder. A space
//! with no terminal: `herdr-app ls`'s `folder`. Each test builds its repos
//! in a temp folder and reads Herdr's state the way replay does.
use comet_core::engine::{Config, Engine};
use comet_core::herdr::Herdr;
use comet_core::settings::{Always, Platform, Settings};

/// This machine's (the Mac's writes /tmp as /private/tmp, Linux's doesn't:
/// a temp folder under /tmp, as the owner's PC has, failed every test).
const PLATFORM: Platform = if cfg!(target_os = "macos") { Platform::Mac } else { Platform::Linux };
use comet_core::temp::TempDir;
use serde_json::json;
use std::path::{Path, PathBuf};

fn real(p: &Path) -> String {
    std::fs::canonicalize(p).unwrap().display().to_string()
}

/// A repo with a commit's worth of git folder: `.git/HEAD` naming a
/// branch that's there.
fn repo(at: &Path) -> PathBuf {
    let at = unborn(at);
    std::fs::write(at.join(".git/refs/heads/main"), "0123456789abcdef0123456789abcdef01234567\n").unwrap();
    at
}

/// A repo `git init` made, nothing committed: its branch isn't there yet.
fn unborn(at: &Path) -> PathBuf {
    std::fs::create_dir_all(at.join(".git/refs/heads")).unwrap();
    std::fs::create_dir_all(at.join(".git/objects")).unwrap();
    std::fs::write(at.join(".git/HEAD"), "ref: refs/heads/main\n").unwrap();
    at.to_path_buf()
}

/// A terminal's record as hc gives it (`cwd`: where its shell started;
/// `fg`: where the program in front is now).
fn rec(address: &str, cwd: Option<&str>, fg: Option<&str>, created: i64) -> serde_json::Value {
    let mut r = json!({"address": address, "pid": 100 + created, "labels": {}, "created_ms": created, "state": "live"});
    if let Some(c) = cwd {
        r["cwd"] = json!(c);
    }
    if let Some(f) = fg {
        r["foreground"] = json!({"pid": 200 + created, "name": "zsh", "argv": ["zsh"], "cwd": f});
    }
    r
}

/// Herdr's state with these spaces (`herdr-app ls`'s) and records, read
/// as replay reads it.
fn load(home: &Path, spaces: serde_json::Value, recs: Vec<serde_json::Value>) -> Herdr {
    let d = TempDir::new("space-folder-state");
    let state = json!({
        "herdr-app ls": {"spaces": spaces, "recent": []},
        "hc ls --json": {"terminals": []},
        "hc events --json": {"seq": 0, "terminals": recs},
    });
    let path = d.path().join("herdr.json");
    std::fs::write(&path, state.to_string()).unwrap();
    Herdr::load(&path, &home.display().to_string(), PLATFORM).unwrap()
}

fn space(id: &str, folder: &str, tabs: serde_json::Value) -> serde_json::Value {
    json!({"id": id, "name": id, "folder": folder, "machine": null, "active": true, "tabs": tabs})
}

#[test]
fn a_space_made_in_one_repo_whose_first_terminal_is_in_another_gets_the_other() {
    let d = TempDir::new("space-folder-p2");
    let (p1, p2) = (repo(&d.path().join("p1")), repo(&d.path().join("p2")));
    let h = load(
        d.path(),
        json!([space("sp1", &real(&p1), json!([{"id": "tab1", "name": "1", "terminals": [{"terminal": "t1"}]}]))]),
        vec![rec("t1", Some(&real(&p2)), Some(&real(&p2)), 1)],
    );
    assert_eq!(h.spaces[0].folder, real(&p2));
    assert_eq!(h.spaces[0].key, real(&p2));
}

#[test]
fn a_first_tab_without_terminals_is_passed_over() {
    let d = TempDir::new("space-folder-tabs");
    let (p1, p2, p3) = (repo(&d.path().join("p1")), repo(&d.path().join("p2")), repo(&d.path().join("p3")));
    let tabs = json!([
        {"id": "tab0", "name": "1", "terminals": []},
        {"id": "tab1", "name": "2", "terminals": [{"terminal": "t2"}, {"terminal": "t3"}]},
    ]);
    let h = load(
        d.path(),
        json!([space("sp1", &real(&p1), tabs)]),
        // t3 is older: the first terminal is herdr-app ls's first, not the oldest.
        vec![rec("t3", Some(&real(&p3)), Some(&real(&p3)), 1), rec("t2", Some(&real(&p2)), Some(&real(&p2)), 2)],
    );
    assert_eq!(h.spaces[0].folder, real(&p2));
}

#[test]
fn a_terminal_in_a_repos_subfolder_means_the_repos_top() {
    let d = TempDir::new("space-folder-sub");
    let p1 = repo(&d.path().join("p1"));
    let p2 = repo(&d.path().join("p2"));
    let sub = p2.join("src/deep");
    std::fs::create_dir_all(&sub).unwrap();
    let h = load(
        d.path(),
        json!([space("sp1", &real(&p1), json!([{"id": "tab1", "name": "1", "terminals": [{"terminal": "t1"}]}]))]),
        vec![rec("t1", Some(&real(&sub)), Some(&real(&sub)), 1)],
    );
    assert_eq!(h.spaces[0].folder, real(&p2));
}

#[test]
fn a_terminal_outside_any_repo_means_its_own_folder() {
    let d = TempDir::new("space-folder-norepo");
    let p1 = repo(&d.path().join("p1"));
    let notes = d.path().join("notes/2026");
    std::fs::create_dir_all(&notes).unwrap();
    let h = load(
        d.path(),
        json!([space("sp1", &real(&p1), json!([{"id": "tab1", "name": "1", "terminals": [{"terminal": "t1"}]}]))]),
        vec![rec("t1", Some(&real(&notes)), Some(&real(&notes)), 1)],
    );
    assert_eq!(h.spaces[0].folder, real(&notes));
}

#[test]
fn a_repo_with_no_commit_yet_means_the_terminals_own_folder() {
    // Herdr's git call fails there (HEAD names no commit), so it names the
    // space after the folder itself; so does comet, also inside a repo that
    // has commits.
    let d = TempDir::new("space-folder-unborn");
    let (p, outer) = (unborn(&d.path().join("p")), repo(&d.path().join("outer")));
    let inner = unborn(&outer.join("inner"));
    for f in [p.join("src"), inner.join("x")] {
        std::fs::create_dir_all(&f).unwrap();
        let h = load(
            d.path(),
            json!([space("sp1", &real(&outer), json!([{"id": "tab1", "name": "1", "terminals": [{"terminal": "t1"}]}]))]),
            vec![rec("t1", Some(&real(&f)), None, 1)],
        );
        assert_eq!((h.spaces[0].folder.clone(), h.spaces[0].key.clone()), (real(&f), real(&f)));
    }
}

#[test]
fn a_linked_worktree_means_its_own_top() {
    let d = TempDir::new("space-folder-wt");
    let main = repo(&d.path().join("p1"));
    let wt = d.path().join("p1-feature");
    std::fs::create_dir_all(wt.join("src")).unwrap();
    // As git lays one out: its own HEAD, its branch in the main git folder.
    let gd = main.join(".git/worktrees/p1-feature");
    std::fs::create_dir_all(&gd).unwrap();
    std::fs::write(gd.join("HEAD"), "ref: refs/heads/feature\n").unwrap();
    std::fs::write(gd.join("commondir"), "../..\n").unwrap();
    std::fs::write(main.join(".git/refs/heads/feature"), "89abcdef0123456789abcdef0123456789abcdef\n").unwrap();
    std::fs::write(wt.join(".git"), format!("gitdir: {}\n", gd.display())).unwrap();
    let h = load(
        d.path(),
        json!([space("sp1", &real(&main), json!([{"id": "tab1", "name": "1", "terminals": [{"terminal": "t1"}]}]))]),
        vec![rec("t1", Some(&real(&wt.join("src"))), Some(&real(&wt.join("src"))), 1)],
    );
    assert_eq!(h.spaces[0].folder, real(&wt));
}

#[test]
fn the_program_in_front_says_where_the_terminal_is_not_its_shells_start() {
    // An agent started from the home folder, working in a repo: hc's `cwd`
    // still says home, `foreground.cwd` says the repo.
    let d = TempDir::new("space-folder-fg");
    let p1 = repo(&d.path().join("p1"));
    let p2 = repo(&d.path().join("p2"));
    let h = load(
        d.path(),
        json!([space("sp1", &real(&p1), json!([{"id": "tab1", "name": "1", "terminals": [{"terminal": "t1"}]}]))]),
        vec![rec("t1", Some(&real(d.path())), Some(&real(&p2)), 1)],
    );
    assert_eq!(h.spaces[0].folder, real(&p2));
    // No program's folder known: hc's `cwd`.
    let h = load(
        d.path(),
        json!([space("sp1", &real(&p1), json!([{"id": "tab1", "name": "1", "terminals": [{"terminal": "t1"}]}]))]),
        vec![rec("t1", Some(&real(&p2.join(".."))), None, 1)],
    );
    assert_eq!(h.spaces[0].folder, real(d.path()));
}

#[test]
fn a_space_with_no_terminal_keeps_herdrs_folder_and_another_machines_too() {
    let d = TempDir::new("space-folder-none");
    let (p1, p2) = (repo(&d.path().join("p1")), repo(&d.path().join("p2")));
    let mut remote = space("sp2", "/srv/p", json!([{"id": "tab2", "name": "1", "terminals": [{"terminal": "vps/t9"}]}]));
    remote["machine"] = json!("vps");
    let h = load(
        d.path(),
        json!([space("sp1", &real(&p1), json!([{"id": "tab1", "name": "1", "terminals": []}])), remote]),
        vec![rec("vps/t9", Some(&real(&p2)), Some(&real(&p2)), 1)],
    );
    assert_eq!(h.spaces[0].folder, real(&p1));
    assert_eq!(h.spaces[1].folder, "/srv/p");
}

#[test]
fn a_first_terminal_in_the_home_folder_makes_a_home_space() {
    // The home folder is never searched for a repo (Herdr doesn't ask git
    // there), even when one is above it.
    let d = TempDir::new("space-folder-home");
    repo(d.path());
    let home = d.path().join("Users/owner");
    std::fs::create_dir_all(&home).unwrap();
    let p1 = repo(&home.join("p1"));
    let h = load(
        &home,
        json!([space("sp1", &real(&p1), json!([{"id": "tab1", "name": "1", "terminals": [{"terminal": "t1"}]}]))]),
        vec![rec("t1", Some(&real(&home)), Some(&real(&home)), 1)],
    );
    assert_eq!(h.spaces[0].folder, real(&home));
    assert_eq!(h.spaces[0].key, real(&home));
}

#[test]
fn the_first_terminal_going_to_another_repo_starts_the_record_again() {
    let d = TempDir::new("space-folder-move");
    let (p1, p2, p3) = (repo(&d.path().join("p1")), repo(&d.path().join("p2")), repo(&d.path().join("p3")));
    let spaces = json!([space("sp1", &real(&p1), json!([{"id": "tab1", "name": "1", "terminals": [{"terminal": "t1"}]}]))]);
    let mut engine = Engine::new(Config {
        settings: Settings::defaults(PLATFORM),
        always: Always::default(),
        herdr: Herdr::default(),
        platform: PLATFORM,
        home: real(d.path()),
        tmp: "/tmp".into(),
        uid: Some(501),
    });
    let first = engine.apply_herdr(load(d.path(), spaces.clone(), vec![rec("t1", Some(&real(&p2)), Some(&real(&p2)), 1)]));
    // sp1 added, and Whole Mac (the space mac, after Herdr's own).
    assert_eq!((first.added, engine.herdr.spaces[0].key.clone(), engine.herdr.spaces[1].id.as_str()), (vec![0, 1], real(&p2), "mac"));
    // Its shell goes to p3 (cd): its record says so.
    let change = engine.apply_herdr(load(d.path(), spaces, vec![rec("t1", Some(&real(&p2)), Some(&real(&p3)), 1)]));
    assert_eq!(change.moved, [0], "its record starts again");
    assert_eq!(engine.herdr.spaces[0].folder, real(&p3));
}

/// Acceptance on a real Mac, read only: `COMET_LIVE_FOLDERS=1 cargo test
/// --test space_folder live -- --ignored --nocapture`. Reads the live
/// `herdr-app ls` and `hc get <first terminal> --json` (nothing else), finds
/// each space's folder by the rule, and says whether the folder's last part
/// is the space's Herdr name (Herdr's `folder_name`: `~` for the home
/// folder). Counts only, unless `COMET_LIVE_FOLDERS=show`.
#[test]
#[ignore]
fn live_spaces_folders_match_their_herdr_names() {
    let Ok(how) = std::env::var("COMET_LIVE_FOLDERS") else { return };
    let run = |args: &[&str]| {
        let out = std::process::Command::new(args[0]).args(&args[1..]).output().unwrap();
        assert!(out.status.success(), "{} didn't answer", args.join(" "));
        serde_json::from_slice::<serde_json::Value>(&out.stdout).unwrap()
    };
    let home = std::env::var("HOME").unwrap();
    let ls = run(&["herdr-app", "ls"]);
    let mut recs = Vec::new();
    for sp in ls["spaces"].as_array().unwrap() {
        let first = sp["tabs"].as_array().into_iter().flatten().flat_map(|t| t["terminals"].as_array().into_iter().flatten()).next();
        if let (Some(t), true) = (first.and_then(|t| t["terminal"].as_str()), sp["machine"].is_null()) {
            recs.push(run(&["hc", "get", t, "--json"]));
        }
    }
    let h = load(Path::new(&home), ls["spaces"].clone(), recs);
    let (mut same, mut differ) = (0, 0);
    for (sp, named) in h.spaces.iter().zip(ls["spaces"].as_array().unwrap()) {
        let path = sp.folder.trim_end_matches('/');
        let last = if path == home.trim_end_matches('/') { "~" } else { path.rsplit('/').find(|s| !s.is_empty()).unwrap_or(path) };
        let ok = last == named["name"].as_str().unwrap_or_default();
        if ok { same += 1 } else { differ += 1 }
        if how == "show" {
            println!("{} {} -> {}", if ok { "same" } else { "DIFFERS" }, sp.name, sp.folder);
        }
    }
    println!("spaces {}: {} match their Herdr names, {} differ", h.spaces.len(), same, differ);
    assert_eq!(differ, 0);
}
