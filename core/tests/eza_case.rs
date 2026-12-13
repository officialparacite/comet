//! The owner's `ls` case end to end (part ENG-2C3; the owner, Dec 13 2026:
//! "when I do ls in [his projects folder] it only shows the files in the file
//! tree and not the folders"). His `ls` is `eza --long --header --icons
//! --git`; tests/fixtures/eza-case.py writes what eza does as both watchers
//! see it (eslogger's lines, the Linux watcher's), run in ~/projects, outside
//! space herdr-ram's project, then in the project's own folder, on a layout
//! with files, hidden files, subfolders, a git repo, an ignored log and a
//! symlink. `comet-core replay` over each recording, in the space's view and
//! in Init: every folder and file eza listed or read is in the picture, read
//! by eza, a folder where it is one (the `.git` reads among them); the
//! space's own folder is its root entry once eza read it; what's left out is
//! the library reads, each counted in `hidden_reads`. The truth is the
//! recording's own (eza-case.expect.json, written with it), not the engine's
//! rules.
use serde_json::Value;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::process::Command;

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().join("tests/fixtures")
}

fn replay(args: &[&str]) -> Vec<Value> {
    let fx = fixtures();
    let out = Command::new(env!("CARGO_BIN_EXE_comet-core"))
        .arg("replay")
        .args(args.iter().map(|a| if a.contains(".json") || a.ends_with(".bt") { fx.join(a).display().to_string() } else { a.to_string() }))
        .output()
        .unwrap();
    assert!(out.status.success(), "replay {args:?}: {}", String::from_utf8_lossy(&out.stderr));
    String::from_utf8(out.stdout).unwrap().lines().map(|l| serde_json::from_str(l).unwrap()).collect()
}

fn expect() -> Value {
    serde_json::from_str(&std::fs::read_to_string(fixtures().join("eza-case.expect.json")).unwrap()).unwrap()
}

/// The recording of system `sys`, in the space's view (`init`: Init, tracking
/// t2, the terminal eza runs in): a picture after each scene (eza in
/// ~/projects, then in the project).
fn pictures(sys: &str, init: bool) -> Vec<Value> {
    let mut args: Vec<&str> = match sys {
        "mac" => vec!["eza-case.jsonl", "--herdr", "eza-case.herdr.json"],
        _ => vec!["eza-case-events.bt", "eza-case-stat.bt", "eza-case-readdir.bt", "--herdr", "eza-case-linux.herdr.json"],
    };
    args.extend(["--settings", "eza-case.settings.json", "--at", "+0.5", "--at", "+5.5"]);
    match init {
        true => args.extend(["--space", "mac", "--track", "t2"]),
        false => args.extend(["--files", "eza-case.files.json"]),
    }
    let p = replay(&args);
    assert_eq!(p.len(), 2);
    p
}

/// A path as the picture writes it: in the project (Init: under `/`)
/// relative, "" for its own folder; else `~/…` in the home folder, or whole.
fn spelled(path: &str, project: &str, home: &str) -> (bool, String) {
    if path == project {
        return (true, String::new());
    }
    if let Some(rel) = path.strip_prefix(&format!("{project}/")) {
        return (true, rel.to_string());
    }
    match path.strip_prefix(home) {
        Some(rest) if rest.is_empty() || rest.starts_with('/') => (false, format!("~{rest}")),
        _ => (false, path.to_string()),
    }
}

/// Every path scene `scene` touched, but the library reads, checked in
/// picture `p`: its entry there, read by eza, a folder where it is one.
/// Returns how many library reads the scene made.
fn check_scene(p: &Value, sys: &str, scene: &str, init: bool) -> u64 {
    let e = expect();
    let (home, project) = (e[sys]["home"].as_str().unwrap(), e[sys]["project"].as_str().unwrap());
    let root = if init { "/" } else { project };
    let touched = e[sys][scene]["touched"].as_object().unwrap();
    let mut by: BTreeMap<(bool, String), &Value> = BTreeMap::new();
    for (list, inside) in [("files", true), ("outside", false)] {
        for f in p[list].as_array().unwrap() {
            by.insert((inside, f["path"].as_str().unwrap().to_string()), f);
        }
    }
    let mut libs = 0;
    let mut missing = Vec::new();
    for (path, t) in touched {
        if t["library"] == true {
            libs += 1;
            continue;
        }
        let key = match init {
            true => (true, path.strip_prefix('/').unwrap().to_string()),
            false => spelled(path, root, home),
        };
        let Some(f) = by.get(&key) else {
            missing.push(path.clone());
            continue;
        };
        let what = format!("{sys} {scene}{}: {path} as {key:?}: {f}", if init { " (Init)" } else { "" });
        assert_eq!(f["folder"].as_bool().unwrap_or(false), t["folder"].as_bool().unwrap(), "{what}");
        assert_eq!(f["did"], "read", "{what}");
        let who: Vec<&str> = f["who"].as_array().unwrap().iter().map(|w| w[0].as_str().unwrap()).collect();
        assert!(who.iter().any(|c| c.ends_with("/eza")), "{what}");
    }
    assert!(missing.is_empty(), "{sys} {scene}{}: not in the picture: {missing:?}", if init { " (Init)" } else { "" });
    libs
}

fn check(sys: &str, init: bool) {
    let p = pictures(sys, init);
    // (ENG-2C4) Each scene's eza also read its own program to run it: a
    // library-kind read, counted.
    let first = check_scene(&p[0], sys, "outside", init);
    assert_eq!(p[0]["hidden_reads"].as_u64(), Some(first + 1), "{sys}: each library read counted");
    let second = check_scene(&p[1], sys, "own", init);
    assert_eq!(p[1]["hidden_reads"].as_u64(), Some(first + second + 2), "{sys}");
    // .env's details read by git's status reads none of its secret (the
    // lead's ruling, ENG-2C4): no alert, in either scene; its entry is sent,
    // sensitive, its row's kind `details`.
    assert!(p[1]["alerts"].as_array().unwrap().is_empty(), "{sys}: {}", p[1]["alerts"]);
    let env = if init { "home/owner/projects/.env".to_string() } else { ".env".to_string() };
    let env = if init && sys == "mac" { env.replace("home/", "Users/") } else { env };
    let list = if init { "files" } else { "outside" };
    let entry = p[1][list].as_array().unwrap().iter().chain(p[1]["files"].as_array().unwrap()).find(|f| f["path"] == env.as_str() || f["path"] == "~/projects/.env").unwrap_or_else(|| panic!("{sys}: no {env}"));
    assert_eq!(entry["sensitive"], true, "{entry}");
    assert!(entry["who"].as_array().unwrap().iter().any(|w| w.get(4).is_some_and(|k| k.get("details").is_some())), "{entry}");
    // Nothing more in the picture than eza touched: each entry with a touch
    // is one of the recording's paths.
    let e = expect();
    let (home, project) = (e[sys]["home"].as_str().unwrap(), e[sys]["project"].as_str().unwrap());
    let mut all: Vec<(bool, String)> = Vec::new();
    for scene in ["outside", "own"] {
        for path in e[sys][scene]["touched"].as_object().unwrap().keys() {
            all.push(match init {
                true => (true, path.strip_prefix('/').unwrap().to_string()),
                false => spelled(path, project, home),
            });
        }
    }
    for (list, inside) in [("files", true), ("outside", false)] {
        for f in p[1][list].as_array().unwrap().iter().filter(|f| f.get("did").is_some()) {
            let key = (inside, f["path"].as_str().unwrap().to_string());
            assert!(all.contains(&key), "{sys}: {key:?} isn't one of eza's: {f}");
        }
    }
    let (files, outside) = (p[1]["files"].as_array().unwrap().len(), p[1]["outside"].as_array().unwrap().len());
    println!("{sys}{}: {files} files entries, {outside} outside, hidden_reads {}", if init { " Init" } else { "" }, p[1]["hidden_reads"]);
}

#[test]
fn mac_eza_in_a_folder_outside_the_project_and_in_its_own() {
    let p = pictures("mac", false);
    // The root entry: the project's own folder, read by eza in the second scene.
    assert_ne!(p[0]["files"][0]["path"], "", "none before: {}", p[0]["files"][0]);
    let root = &p[1]["files"][0];
    assert_eq!((root["path"].as_str(), root["folder"].as_bool(), root["did"].as_str()), (Some(""), Some(true), Some("read")), "{root}");
    // `~/projects` itself and its folders: outside boxes, folders.
    let out = |path: &str| p[0]["outside"].as_array().unwrap().iter().find(|f| f["path"] == path).cloned().unwrap_or_else(|| panic!("{path}: {}", p[0]["outside"]));
    for f in ["~/projects", "~/projects/src", "~/projects/src/lib", "~/projects/.git", "~/projects/.git/refs", "/"] {
        assert_eq!(out(f)["folder"], true, "{f}");
    }
    assert_eq!(out("~/projects/link-to-notes").get("folder"), None, "the symlink is a box of its own, not a folder");
    check("mac", false);
}

#[test]
fn linux_eza_in_a_folder_outside_the_project_and_in_its_own() {
    check("linux", false);
}

#[test]
fn mac_eza_in_init() {
    let p = pictures("mac", true);
    assert_eq!((p[0]["files"][0]["path"].as_str(), p[0]["files"][0]["did"].as_str()), (Some(""), Some("read")), "Init's `/`, read: {}", p[0]["files"][0]);
    check("mac", true);
}

#[test]
fn linux_eza_in_init() {
    check("linux", true);
}
