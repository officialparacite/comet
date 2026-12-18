//! Whole Mac (the space `mac`, track.rs) on a real, cleaned recording: the
//! scene (tests/fixtures/mac-scene: Kiro in terminal t1 running a cargo
//! build, the owner's shell in t2) replayed as Whole Mac, tracking t1 or
//! nothing.
use serde_json::Value;
use std::path::Path;
use std::process::Command;

fn replay(extra: &[&str]) -> Vec<Value> {
    let fx = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().join("tests/fixtures");
    let out = Command::new(env!("CARGO_BIN_EXE_comet-core"))
        .env("COMET_WATCHER", "eslogger")
        .arg("replay")
        .arg(fx.join("mac-scene.jsonl.gz"))
        .arg("--herdr")
        .arg(fx.join("mac-scene.herdr.json"))
        .args(["--space", "mac"])
        .args(extra)
        .output()
        .unwrap();
    assert!(out.status.success(), "replay {extra:?}: {}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    String::from_utf8(out.stdout).unwrap().lines().map(|l| serde_json::from_str(l).unwrap()).collect()
}

fn touched(p: &Value) -> Vec<String> {
    p["files"].as_array().unwrap().iter().filter(|f| f.get("did").is_some()).map(|f| f["path"].as_str().unwrap().to_string()).collect()
}

#[test]
fn whole_mac_replays_only_the_tracked_terminal() {
    // Nothing tracked: no programs, no files touched, nothing outside.
    let p = &replay(&[])[0];
    assert_eq!((p["space"]["id"].as_str(), p["space"]["name"].as_str(), p["space"]["folder"].as_str()), (Some("mac"), Some("Init"), Some("/")));
    assert!(p["procs"].as_array().unwrap().is_empty() && touched(p).is_empty() && p["outside"].as_array().unwrap().is_empty(), "{p}");
    assert_eq!(p["hidden_reads"], 0);
    // t1 tracked: Kiro's build, every path it touched from /, the home
    // folder's and the temp folder's (the project is in it, folded deep).
    let p = &replay(&["--track", "t1"])[0];
    let procs = p["procs"].as_array().unwrap();
    assert!(procs.len() > 3, "{}", p["procs"]);
    assert!(procs.iter().all(|c| c["terminal"] == "t1"), "t2's shell isn't tracked");
    assert!(procs.iter().any(|c| c["name"] == "cargo"), "the build");
    assert!(p["outside"].as_array().unwrap().is_empty(), "everything is under /");
    let t = touched(p);
    assert!(t.iter().any(|f| f.starts_with("Users/owner/.cargo/")), "{t:?}");
    assert!(t.iter().any(|f| f.starts_with("private/var/folders/")), "{t:?}");
    for f in p["files"].as_array().unwrap() {
        let path = f["path"].as_str().unwrap();
        assert!(!path.starts_with('/') && !path.starts_with('~') && !path.starts_with('$'), "relative to /: {path}");
    }
    // The build's library reads are hidden, as in any space.
    assert!(p["hidden_reads"].as_u64().unwrap() > 1000, "{}", p["hidden_reads"]);
    assert!(!t.iter().any(|f| f.starts_with("usr/lib") || f.starts_with("System/")), "{t:?}");
    // Tracking t2 alone: none of Kiro's.
    let p = &replay(&["--track", "t2"])[0];
    assert!(p["procs"].as_array().unwrap().iter().all(|c| c["terminal"] == "t2"));
    assert!(!touched(p).iter().any(|f| f.starts_with("Users/owner/.cargo/")), "cargo's files are t1's");
}
