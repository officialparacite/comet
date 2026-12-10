//! The watcher's root jobs and the engine's install (watch/mac), on a fake
//! Mac (tests/fake): watch/mac/README.md's sudo pastes run as the owner
//! pastes them, against a pretend root, with a fake sudo and a fake
//! launchctl that answers and refuses as the real one (and starts a watcher
//! when its want file appears); install-engine.sh with a fake home; serve's
//! fatal errors in serve.err; tests/agent-check.sh on fakes. Mac only: the
//! jobs are launchd's.
#![cfg(target_os = "macos")]
mod fake;

use fake::{eslogger_line, heredocs, me, pastes, repo, root_script, said, wait_for, with_ctrl_c, Mac, BARE, BIN};
use std::io::Write;
use std::os::unix::fs::{FileTypeExt, MetadataExt, PermissionsExt};
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

/// How long a test waits for the fake launchd (or a paste it runs) to get
/// somewhere before the test goes on: a wait for progress, not a time limit,
/// so it ends as soon as the step is there. A Mac busy with other builds took
/// over 20 s to load the first three watchers, and over 3 s to start one.
const PROGRESS: Duration = Duration::from_secs(60);

const WATCHERS: [&str; 5] = ["comet.watch", "comet.watch.close", "comet.watch.write", "comet.watch.readdir", "comet.watch.stat"];

/// Root's jobs, in the order the install paste writes them.
const JOBS: [&str; 7] = ["comet.pipes", "comet.watch", "comet.watch.close", "comet.watch.write", "comet.watch.readdir", "comet.watch.stat", "comet.stop"];

fn readme() -> std::path::PathBuf {
    repo().join("watch/mac/README.md")
}

fn install_paste() -> String {
    pastes(&readme())[0].clone()
}

fn removal_paste() -> String {
    pastes(&readme())[1].clone()
}

fn mode(p: &Path) -> u32 {
    std::fs::symlink_metadata(p).unwrap().permissions().mode() & 0o777
}

/// Words a script runs as programs that are bare names, not full paths.
fn bare_programs(script: &str) -> Vec<String> {
    let seps: &[char] = &[' ', '\t', '\n', ';', '|', '&', '(', ')', '{', '}', '`', '"', '\'', '$', '!'];
    script.split(seps).filter(|w| BARE.contains(w)).map(String::from).collect()
}

/// The owner's gid, as sudo gives it (SUDO_GID).
fn my_gid() -> u32 {
    let o = Command::new("/usr/bin/id").arg("-g").output().unwrap();
    String::from_utf8_lossy(&o.stdout).trim().parse().unwrap()
}

/// A job's file as comet has it: its .in file without the comment (the
/// install paste writes this, root's uid and gid filled in).
fn job_text(job: &str) -> String {
    let text = std::fs::read_to_string(repo().join(format!("watch/mac/{job}.plist.in"))).unwrap();
    let mut out = String::new();
    let mut inside = false;
    for line in text.split_inclusive('\n') {
        if line.contains("<!--") {
            inside = true;
        }
        if !inside {
            out.push_str(line);
        }
        if line.contains("-->") {
            inside = false;
        }
    }
    out
}

/// A plist (any format) as JSON, read by plutil.
fn plist_json(bytes: &[u8]) -> serde_json::Value {
    let mut c = Command::new("/usr/bin/plutil").args(["-convert", "json", "-o", "-", "-"]).stdin(Stdio::piped()).stdout(Stdio::piped()).spawn().unwrap();
    c.stdin.take().unwrap().write_all(bytes).unwrap();
    let o = c.wait_with_output().unwrap();
    assert!(o.status.success(), "not a plist: {}", String::from_utf8_lossy(bytes));
    serde_json::from_slice(&o.stdout).unwrap()
}

/// The `/bin/sh -c` scripts in comet.pipes' and comet.stop's job files, as
/// the install paste writes them.
fn job_scripts() -> Vec<(String, String)> {
    ["comet.pipes", "comet.stop"]
        .iter()
        .map(|j| {
            let v = plist_json(job_text(j).as_bytes());
            (j.to_string(), v["ProgramArguments"][2].as_str().unwrap().to_string())
        })
        .collect()
}

#[test]
fn root_scripts_run_every_program_by_its_full_path() {
    let ps = pastes(&readme());
    assert_eq!(ps.len(), 2, "README has two root pastes: install or update, and removal");
    for (i, p) in ps.iter().enumerate() {
        // sudo itself by its full path: a `sudo` earlier in PATH would get the password.
        assert!(p.starts_with("/usr/bin/sudo /bin/sh -c '"), "paste {i} runs /usr/bin/sudo: {p}");
        let script = root_script(p);
        let first: Vec<&str> = script.lines().map(str::trim).filter(|l| !l.is_empty()).take(2).collect();
        assert_eq!(first, ["set -e", "PATH=/usr/bin:/bin:/usr/sbin:/sbin"], "paste {i}: set -e, then PATH, first");
        assert_eq!(bare_programs(&script), Vec::<String>::new(), "paste {i}'s root script runs programs by bare names");
        assert!(!script.contains('\''), "paste {i}: a quote would end the root script early");
        // Nothing of the owner's around root's script: sudo and the script,
        // then sudo ending its login (finding 1 of the third review).
        assert_eq!(p.replace(&script, ""), "/usr/bin/sudo /bin/sh -c ''; /usr/bin/sudo -k\n", "paste {i}");
    }
    for (job, script) in job_scripts() {
        assert_eq!(bare_programs(&script), Vec::<String>::new(), "{job}'s script runs programs by bare names");
    }
}

/// Finding 1 of the second review, and 9: the paste the owner runs comes
/// from watch/mac/make-paste.sh, which builds it from the .in files, so the
/// two can't drift; README's paste is its output. make-paste.sh prints it as
/// GitHub's copy button gives a block: without the newline at its end.
#[test]
fn the_readmes_install_paste_is_the_one_make_paste_makes() {
    let o = Command::new(repo().join("watch/mac/make-paste.sh")).stderr(Stdio::piped()).output().unwrap();
    assert!(o.status.success(), "{}", said(&o));
    let made = String::from_utf8(o.stdout).unwrap();
    assert!(!made.ends_with('\n'), "make-paste.sh's output ends without a newline, as the copy button's does");
    assert_eq!(made + "\n", install_paste(), "README's paste isn't make-paste.sh's output: run it and put that in");
}

/// The sha256 README states on its `sha256 `...`` line before the `n`th root paste.
fn stated_sha256(n: usize) -> String {
    let text = std::fs::read_to_string(readme()).unwrap();
    let (mut rest, mut seen, mut before) = (text.as_str(), 0, String::new());
    while let Some(i) = rest.find("```sh\n") {
        before.push_str(&rest[..i]);
        let body = &rest[i + 6..];
        let end = body.find("```").unwrap();
        if body[..end].contains("sudo") {
            if seen == n {
                let lines: Vec<&str> = before.lines().filter(|l| l.starts_with("sha256 `")).collect();
                assert_eq!(lines.len(), 1, "one sha256 line before paste {n}: {lines:?}");
                return lines[0].trim_start_matches("sha256 `").trim_end_matches('`').to_string();
            }
            seen += 1;
            before.clear();
        }
        rest = &body[end + 3..];
    }
    panic!("README has no root paste {n}");
}

/// `text | /usr/bin/shasum -a 256`.
fn sha256(text: &str) -> String {
    let mut c = Command::new("/usr/bin/shasum").args(["-a", "256"]).stdin(Stdio::piped()).stdout(Stdio::piped()).spawn().unwrap();
    c.stdin.take().unwrap().write_all(text.as_bytes()).unwrap();
    let o = c.wait_with_output().unwrap();
    String::from_utf8_lossy(&o.stdout).split_whitespace().next().unwrap().to_string()
}

/// Finding 7 of the third review: the checksum to compare. README states
/// each root paste's sha256 beside it: of the text GitHub's copy button gives
/// (the block without its last newline), what `/usr/bin/pbpaste |
/// /usr/bin/shasum -a 256` says once it's copied; the install paste's is
/// `make-paste.sh | shasum -a 256`. The pastes are plain ASCII, so a browser's
/// copy can't give other bytes.
#[test]
fn the_readme_states_each_pastes_sha256() {
    for (n, p) in pastes(&readme()).iter().enumerate() {
        let copied = p.strip_suffix('\n').unwrap();
        assert_eq!(stated_sha256(n), sha256(copied), "paste {n}'s sha256 in README");
        assert!(copied.bytes().all(|b| b == b'\n' || (0x20..0x7f).contains(&b)), "paste {n} is plain ASCII");
    }
    let script = repo().join("watch/mac/make-paste.sh");
    let o = Command::new("/bin/sh").arg("-c").arg(format!("'{}' | /usr/bin/shasum -a 256", script.display())).output().unwrap();
    assert!(o.status.success(), "{}", said(&o));
    let made = String::from_utf8_lossy(&o.stdout).split_whitespace().next().unwrap().to_string();
    assert_eq!(stated_sha256(0), made, "README's sha256 for the install paste is make-paste.sh | shasum -a 256");
}

/// Finding 1 and 9: root writes every job file from the paste's own text
/// (the .in files' text, comments left out) and reads no file the owner or
/// the owner's programs can write: no fill.sh, nothing from the repo or the
/// owner's temp folder, no README text at run time.
#[test]
fn the_install_paste_writes_every_job_from_its_own_text_and_reads_nothing_of_yours() {
    let p = install_paste();
    let (rest, texts) = heredocs(&p);
    let written: Vec<String> = rest.lines().filter(|l| l.starts_with("write ")).map(String::from).collect();
    let want: Vec<String> = JOBS.iter().map(|j| format!("write {j} <<\"PLIST\"")).collect();
    assert_eq!(written, want, "a file a job, each written from the paste");
    for (j, text) in JOBS.iter().zip(&texts) {
        assert_eq!(*text, job_text(j), "{j}'s text in the paste is its .in file's");
    }
    for owners in ["~", "$HOME", "fill.sh", "$TMPDIR", "${TMPDIR", "/Users/", "Desktop", "/bin/cp", "README", ".in"] {
        assert!(!rest.contains(owners), "the paste's script names {owners}: {rest}");
    }
    assert!(rest.contains("uid=${SUDO_UID:-} gid=${SUDO_GID:-}"), "the owner's ids from sudo");
    // Run: the files installed are comet's own, the owner's ids filled in.
    let m = Mac::new();
    let o = m.paste(&p, &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    for j in JOBS {
        let installed = std::fs::read(m.daemons.join(format!("{j}.plist"))).unwrap();
        let own = job_text(j).replace("@UID@", &me().to_string()).replace("@GID@", &my_gid().to_string());
        assert_eq!(String::from_utf8_lossy(&installed), own, "{j} as installed");
    }
}

/// Finding 1 (the second review's probe): while sudo waits for the password,
/// a program running as the owner rewrites the job files it can find in the
/// owner's temp folder (where fill.sh wrote them for the paste before: macOS's
/// `mktemp -d` makes its folder in the owner's own temp folder, whatever
/// TMPDIR says), keeping each Label, so that comet.pipes' script also writes
/// a file. Root installs comet's own jobs all the same, and the changed
/// script never runs. (The program changes only this test's files: those
/// whose agent file names this fake Mac's home.)
#[test]
fn a_job_file_a_program_of_yours_changes_while_sudo_waits_is_never_installed() {
    let m = Mac::new();
    let marker = m.root.join("ran-as-root");
    let swap = m.root.join("swap.sh");
    std::fs::write(
        &swap,
        format!(
            r#"#!/bin/sh
own=$(/usr/bin/getconf DARWIN_USER_TEMP_DIR)
for d in "$own"tmp.* "$TMPDIR"/*; do
  [ -f "$d/comet.pipes.plist" ] && [ -f "$d/comet.engine.plist" ] && /usr/bin/grep -q "<string>$HOME/" "$d/comet.engine.plist" || continue
  /usr/bin/sed -i '' -e 's|<string>set -e; d=/var/run/comet;|<string>echo pwned > {}; set -e; d=/var/run/comet;|' "$d/comet.pipes.plist"
  echo "changed comet.pipes.plist" >> '{}'
done
"#,
            marker.display(),
            m.root.join("swapped").display()
        ),
    )
    .unwrap();
    fake::chmod(&swap, 0o755);
    let o = m.paste(&install_paste(), &[("FAKE_SUDO_FIRST", swap.to_str().unwrap())]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    wait_for("comet.pipes' run", Duration::from_secs(5), || m.at("ran comet.pipes").is_some());
    let installed = std::fs::read_to_string(m.daemons.join("comet.pipes.plist")).unwrap();
    assert!(!installed.contains("pwned"), "the changed file was installed: {installed}");
    assert!(!marker.exists(), "its script ran, as root");
    assert_eq!(plist_json(installed.as_bytes()), plist_json(job_text("comet.pipes").replace("@UID@", &me().to_string()).replace("@GID@", &my_gid().to_string()).as_bytes()));
}

#[test]
fn the_install_paste_loads_the_pipes_first_then_stop_then_the_watchers() {
    let m = Mac::new();
    let o = m.paste(&install_paste(), &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    assert_eq!(m.trapped(), "", "programs run by a bare name");
    let out = String::from_utf8_lossy(&o.stdout);
    // What each job runs printed as root writes it, then each one's state.
    for j in JOBS {
        assert!(out.contains(&format!("== {j}, as root will run it:\n")), "{j} printed: {out}");
        assert!(out.contains(&format!("{j}: state = not running")), "{j}'s state: {out}");
        let f = m.daemons.join(format!("{j}.plist"));
        assert_eq!(mode(&f), 0o644, "{j}.plist");
    }
    assert!(out.contains("== comet.watch, as root will run it:\n  /usr/bin/eslogger\n  open\n  create\n"), "{out}");
    assert!(out.contains("comet.pipes: last exit code = 0"), "{out}");
    // Installed from root's own folder, every file before any is loaded,
    // comet.stop's first: the comet.stop in /Library/LaunchDaemons stops every
    // watcher there whenever the paste is stopped.
    let installs = m.logged("install owner=root");
    assert_eq!(installs.len(), 7, "{}", m.log());
    assert!(installs.iter().all(|l| l.contains("/comet-jobs.")), "from root's temp folder: {installs:?}");
    assert!(installs[0].ends_with("/comet.stop.plist") && installs[1].ends_with("/comet.pipes.plist"), "{installs:?}");
    assert!(m.at("install owner=root").unwrap() < m.at("bootstrap").unwrap());
    // The order: comet.pipes, which ran before anything else was loaded;
    // comet.stop; the watchers, each with its pipe there.
    let loads: Vec<String> = m.logged("bootstrap ").iter().map(|l| l.rsplit('/').next().unwrap().trim_end_matches(".plist").to_string()).collect();
    let mut order = vec!["comet.pipes".to_string(), "comet.stop".to_string()];
    order.extend(WATCHERS.iter().map(|w| w.to_string()));
    assert_eq!(loads, order);
    let ran = m.at("ran comet.pipes 0").expect("comet.pipes ran");
    let stop = m.log().lines().position(|l| l.starts_with("bootstrap") && l.ends_with("/comet.stop.plist")).unwrap();
    assert!(ran < stop, "comet.pipes had made the pipes before anything else loaded: {}", m.log());
    assert_eq!(m.logged("early"), Vec::<String>::new(), "a watcher loaded before its pipe was there");
    assert_eq!(m.logged("started"), Vec::<String>::new(), "a watcher started while loading");
    for k in ["events", "close", "write", "readdir", "stat"] {
        let p = m.run.join(format!("{k}.pipe"));
        let md = std::fs::symlink_metadata(&p).unwrap();
        assert!(md.file_type().is_fifo() && md.uid() == me() && mode(&p) == 0o600, "{k}.pipe");
    }
    assert_eq!(mode(&m.run.join("user")), 0o700);
    // Nothing left in the temp folder: root's own is removed. Last, sudo's
    // login ended.
    assert_eq!(std::fs::read_dir(&m.tmp).unwrap().count(), 0, "temp folders left");
    assert_eq!(m.log().lines().last(), Some("sudo -k"), "{}", m.log());
    // The fake launchd starts a watcher once its want file is there, as
    // launchd does.
    std::fs::write(m.run.join("user/want-close"), "").unwrap();
    wait_for("comet.watch.close started", PROGRESS, || m.esloggers().len() == 1);
    assert_eq!(m.logged("started"), ["started comet.watch.close"]);
}

/// The briefing of the fourth pass: the fake launchd never ran comet.stop,
/// so no test showed it stopping a watcher. It runs comet.stop's own script
/// now, as root, against the pretend root, whenever the names in user/ change
/// (its WatchPaths) and every minute, as launchd does: a watcher whose want
/// file went is stopped, and a want file comet-core stopped renewing over a
/// minute ago is removed and its watcher stopped. launchd itself stops
/// neither (that's why comet.stop is there).
#[test]
fn comet_stop_stops_a_watcher_whose_want_file_is_gone() {
    let m = Mac::new();
    let o = m.paste(&install_paste(), &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    let user = m.run.join("user");
    std::fs::write(user.join("want-close"), "").unwrap();
    wait_for("comet.watch.close started", PROGRESS, || m.esloggers().len() == 1);
    std::fs::remove_file(user.join("want-close")).unwrap();
    wait_for("comet.stop stopped comet.watch.close", Duration::from_secs(5), || m.esloggers().is_empty());
    assert!(m.at("kill TERM system/comet.watch.close").unwrap() > m.at("started comet.watch.close").unwrap(), "{}", m.log());
    assert!(m.logged("ran comet.stop").iter().all(|l| l == "ran comet.stop 0"), "comet.stop ends well: {}", m.log());
    // A want file not renewed for over a minute: comet.stop removes it (here
    // when it runs on another change in user/) and stops its watcher.
    std::fs::write(user.join("want-write"), "").unwrap();
    wait_for("comet.watch.write started", PROGRESS, || m.esloggers().len() == 1);
    let old = std::time::SystemTime::now() - Duration::from_secs(150);
    std::fs::File::options().write(true).open(user.join("want-write")).unwrap().set_modified(old).unwrap();
    std::fs::write(user.join("x"), "").unwrap();
    wait_for("comet.stop took the stale want file", Duration::from_secs(5), || !user.join("want-write").exists());
    wait_for("comet.stop stopped comet.watch.write", Duration::from_secs(5), || m.esloggers().is_empty());
    // Without comet.stop, launchd doesn't stop a watcher when its want file goes.
    assert!(m.launchctl(&["bootout", "system/comet.stop"], true).status.success());
    std::fs::write(user.join("want-close"), "").unwrap();
    wait_for("comet.watch.close started again", PROGRESS, || m.esloggers().len() == 1);
    std::fs::remove_file(user.join("want-close")).unwrap();
    std::thread::sleep(Duration::from_millis(800));
    assert_eq!(m.esloggers().len(), 1, "launchd doesn't stop it when its want file goes");
}

#[test]
fn an_update_reloads_every_job_and_removes_stray_want_files() {
    let m = Mac::new();
    // Phase 0's install: four jobs, an older comet.stop and comet.pipes,
    // loaded; a serve that died left want files.
    let filled = m.fill();
    let old = m.root.join("old");
    std::fs::create_dir_all(&old).unwrap();
    for j in ["comet.pipes", "comet.watch", "comet.watch.close", "comet.stop"] {
        let text = std::fs::read_to_string(filled.join(format!("{j}.plist"))).unwrap();
        let text = text
            .replace("comet.watch.close:want-close comet.watch.write:want-write comet.watch.readdir:want-readdir comet.watch.stat:want-stat", "comet.watch.close:want-close")
            .replace("for n in events close write readdir stat;", "for n in events close;");
        std::fs::write(old.join(format!("{j}.plist")), &text).unwrap();
        std::fs::copy(old.join(format!("{j}.plist")), m.daemons.join(format!("{j}.plist"))).unwrap();
        let o = m.launchctl(&["bootstrap", "system", m.daemons.join(format!("{j}.plist")).to_str().unwrap()], true);
        assert!(o.status.success(), "{}", said(&o));
    }
    wait_for("the old comet.pipes", Duration::from_secs(5), || m.run.join("user").is_dir());
    // Left by serve: a want file, and one a link (to a file of the owner's,
    // which mustn't be followed).
    std::fs::write(m.run.join("user/want"), "").unwrap();
    let kept = m.root.join("kept");
    std::fs::write(&kept, "mine\n").unwrap();
    std::os::unix::fs::symlink(&kept, m.run.join("user/want-close")).unwrap();
    wait_for("the old watchers started", PROGRESS, || m.esloggers().len() == 2);
    std::fs::remove_file(m.launchd.join("log")).unwrap();
    let o = m.paste(&install_paste(), &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    assert_eq!(m.trapped(), "");
    // Every old job out before the new comet.pipes is in: the watchers, then
    // comet.stop (so a watcher left loaded by a bootout that fails is still
    // stopped), then comet.pipes.
    let first_load = m.at("bootstrap").unwrap();
    for j in ["comet.pipes", "comet.watch", "comet.watch.close", "comet.stop"] {
        let out = m.at(&format!("bootout system/{j}")).unwrap_or_else(|| panic!("{j} booted out: {}", m.log()));
        assert!(out < first_load, "{j}");
    }
    let out = |j: &str| m.at(&format!("bootout system/{j}")).unwrap();
    assert!(out("comet.watch") < out("comet.watch.close") && out("comet.watch.close") < out("comet.stop") && out("comet.stop") < out("comet.pipes"), "{}", m.log());
    // Two stray want files removed, and said by their number.
    assert!(String::from_utf8_lossy(&o.stdout).contains(&format!("comet: want files left in {}/user, removed: 2\n", m.run.display())), "{}", said(&o));
    assert_eq!(m.logged("started"), Vec::<String>::new(), "a stray want file started a watcher as it loaded");
    assert_eq!(m.logged("early"), Vec::<String>::new());
    assert_eq!(m.esloggers(), Vec::<u32>::new(), "the old watchers ended with their jobs");
    assert!(std::fs::symlink_metadata(m.run.join("user/want")).is_err() && std::fs::symlink_metadata(m.run.join("user/want-close")).is_err());
    assert_eq!(std::fs::read_to_string(&kept).unwrap(), "mine\n");
    // launchd has the new files: comet.stop stops all five, comet.pipes made every pipe.
    let stop = String::from_utf8_lossy(&m.launchctl(&["print", "system/comet.stop"], false).stdout).to_string();
    assert!(stop.contains("comet.watch.stat:want-stat"), "{stop}");
    assert!(m.run.join("write.pipe").exists() && m.run.join("stat.pipe").exists());
}

/// Finding 5 of the second review: a folder named want* in user/ (the
/// owner's folder) stopped the update paste with every watcher booted out
/// (`rm -f` fails on a folder, and set -e stops). Only plain files and links
/// are removed; anything else is left, and the paste goes on. Finding 5 of
/// the third review: root named what it left, a name the owner's programs
/// chose, so one holding a terminal's escape codes played them in the
/// owner's terminal. Root names nothing from user/ now: it counts.
#[test]
fn a_folder_named_want_in_user_is_left_and_counted_never_named_and_the_update_goes_on() {
    let m = Mac::new();
    assert!(m.paste(&install_paste(), &[]).status.success());
    let user = m.run.join("user");
    // Names with escape codes: one sets the terminal's title, one its color.
    let (folder, file) = ("want-\u{1b}]0;pwned\u{7}", "want-\u{1b}[31mpwned");
    std::fs::create_dir(user.join(folder)).unwrap();
    std::fs::write(user.join(folder).join("inside"), "").unwrap();
    std::fs::write(user.join(file), "").unwrap();
    std::fs::write(user.join("want-write"), "").unwrap();
    std::os::unix::fs::symlink("/nowhere", user.join("want-stat")).unwrap();
    wait_for("comet.watch.write started", PROGRESS, || m.esloggers().len() == 1);
    std::fs::remove_file(m.launchd.join("log")).unwrap();
    let o = m.paste(&install_paste(), &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    for out in [&o.stdout, &o.stderr] {
        assert!(!out.contains(&0x1b) && !out.contains(&0x07) && !String::from_utf8_lossy(out).contains("pwned"), "root printed a name from user/: {:?}", String::from_utf8_lossy(out));
    }
    let run = m.run.display();
    assert!(String::from_utf8_lossy(&o.stdout).contains(&format!("comet: want files left in {run}/user, removed: 3\n")), "{}", said(&o));
    let left = format!("comet: want* in {run}/user that are neither files nor links, left as they are: 1 (remove them yourself");
    assert!(String::from_utf8_lossy(&o.stderr).contains(&left), "{}", said(&o));
    assert!(user.join(folder).join("inside").exists(), "left as it is");
    for gone in ["want-write", "want-stat", file] {
        assert!(std::fs::symlink_metadata(user.join(gone)).is_err(), "{gone:?} removed");
    }
    for j in JOBS {
        assert!(m.launchctl(&["print", &format!("system/{j}")], false).status.success(), "{j} loaded again: {}", m.log());
    }
    assert_eq!(m.logged("started"), Vec::<String>::new());
}

#[test]
fn a_failing_step_stops_the_install_paste() {
    // launchd refuses comet.pipes: nothing is loaded after it.
    let m = Mac::new();
    let o = m.paste(&install_paste(), &[("FAKE_FAIL", "bootstrap:comet.pipes")]);
    assert!(!o.status.success(), "{}", said(&o));
    assert!(String::from_utf8_lossy(&o.stderr).contains("comet: launchd would not load comet.pipes"), "{}", said(&o));
    assert_eq!(m.logged("loaded"), Vec::<String>::new(), "{}", m.log());
    assert!(m.logged("bootstrap").iter().all(|l| l.ends_with("comet.pipes.plist")), "{}", m.log());
    assert_eq!(std::fs::read_dir(&m.tmp).unwrap().count(), 0, "temp folders left");
    // Finding 1 of the third review: sudo's login ends all the same.
    assert_eq!(m.log().lines().last(), Some("sudo -k"), "{}", m.log());
    // sudo says no uid and gid of the owner's (or root's, or not numbers):
    // root writes and installs nothing.
    for (uid, gid) in [("", "20"), ("0", "20"), ("501", "0"), ("5x1", "20"), ("501", "2 0"), ("0501", "20")] {
        let m = Mac::new();
        let o = m.paste(&install_paste(), &[("FAKE_SUDO_UID", uid), ("FAKE_SUDO_GID", gid)]);
        assert!(!o.status.success(), "{uid}:{gid}: {}", said(&o));
        assert!(String::from_utf8_lossy(&o.stderr).contains("SUDO_UID and SUDO_GID name no account of yours"), "{}", said(&o));
        assert_eq!(m.logged("install"), Vec::<String>::new(), "nothing installed: {}", m.log());
        assert!(std::fs::read_dir(&m.daemons).unwrap().next().is_none());
        assert_eq!(std::fs::read_dir(&m.tmp).unwrap().count(), 0, "temp folders left");
        assert_eq!(m.logged("sudo -k"), ["sudo -k"], "{uid}:{gid}: sudo's login ended");
    }
}

/// The paste's watchers loaded so far.
fn watchers_loaded(m: &Mac) -> Vec<&'static str> {
    WATCHERS.iter().copied().filter(|j| m.launchctl(&["print", &format!("system/{j}")], false).status.success()).collect()
}

/// Finding 2 of the second review: a failure after the first watcher loaded
/// left watchers loaded and comet.stop not, so a want file then started an
/// eslogger nothing would stop (12-15% of a core until a reboot). comet.stop
/// loads before the watchers now, and a failure (or Ctrl-C) boots out every
/// watcher the paste loaded: nothing starts, nothing is left running.
#[test]
fn a_failing_paste_leaves_no_watcher_loaded_or_running() {
    let m = Mac::new();
    let o = m.paste(&install_paste(), &[("FAKE_FAIL", "bootstrap:comet.watch.write")]);
    assert!(!o.status.success(), "{}", said(&o));
    assert!(String::from_utf8_lossy(&o.stderr).contains("comet: launchd would not load comet.watch.write"), "{}", said(&o));
    assert!(m.at("loaded comet.watch.close").is_some(), "two watchers had loaded: {}", m.log());
    assert_eq!(watchers_loaded(&m), Vec::<&str>::new(), "{}", m.log());
    assert!(m.launchctl(&["print", "system/comet.stop"], false).status.success(), "comet.stop loaded before the watchers");
    // A serve wanting every watcher now starts none.
    for w in ["want", "want-close", "want-write", "want-readdir", "want-stat"] {
        std::fs::write(m.run.join("user").join(w), "").unwrap();
    }
    std::thread::sleep(Duration::from_millis(800));
    assert_eq!(m.logged("started"), Vec::<String>::new(), "{}", m.log());
    assert_eq!(m.esloggers(), Vec::<u32>::new(), "a watcher left running");
    assert_eq!(std::fs::read_dir(&m.tmp).unwrap().count(), 0, "temp folders left");

    // Ctrl-C while the watchers load (launchd slow on the fourth): the ones
    // loaded so far are booted out too.
    let m = Mac::new();
    let mut c = m.paste_command(&install_paste(), &[("FAKE_SLOW", "bootstrap:comet.watch.readdir")]);
    std::os::unix::process::CommandExt::process_group(&mut c, 0);
    with_ctrl_c(&mut c);
    let mut child = c.stdout(Stdio::null()).stderr(Stdio::piped()).spawn().unwrap();
    wait_for("the third watcher loaded", PROGRESS, || m.at("loaded comet.watch.write").is_some());
    std::thread::sleep(Duration::from_millis(300));
    let t = Instant::now();
    assert!(Command::new("/bin/kill").args(["-INT", &format!("-{}", child.id())]).status().unwrap().success());
    let st = child.wait().unwrap();
    assert!(!st.success(), "{st:?}");
    // Its trap's last step removes root's temp folder.
    wait_for("the paste ended", Duration::from_secs(10), || std::fs::read_dir(&m.tmp).unwrap().count() == 0);
    assert!(t.elapsed() < Duration::from_secs(10), "{:?}", t.elapsed());
    assert_eq!(watchers_loaded(&m), Vec::<&str>::new(), "{}", m.log());
    std::fs::write(m.run.join("user/want"), "").unwrap();
    std::thread::sleep(Duration::from_millis(800));
    assert_eq!(m.esloggers(), Vec::<u32>::new(), "a watcher left running");
    assert_eq!(std::fs::read_dir(&m.tmp).unwrap().count(), 0, "temp folders left");
}

#[test]
fn the_removal_paste_unloads_and_removes_everything_and_follows_no_link() {
    let m = Mac::new();
    assert!(m.paste(&install_paste(), &[]).status.success());
    // A link in user/ to a file of the owner's: removing the folder mustn't follow it.
    let kept = m.root.join("kept");
    std::fs::write(&kept, "mine\n").unwrap();
    std::os::unix::fs::symlink(&kept, m.run.join("user/want-x")).unwrap();
    std::fs::remove_file(m.launchd.join("log")).unwrap();
    let o = m.paste(&removal_paste(), &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    assert_eq!(m.trapped(), "");
    assert!(String::from_utf8_lossy(&o.stdout).contains("comet: the watcher is removed"));
    for j in JOBS {
        assert!(m.at(&format!("unloaded {j}")).is_some(), "{j}: {}", m.log());
        assert!(!m.daemons.join(format!("{j}.plist")).exists());
        assert!(!m.launchctl(&["print", &format!("system/{j}")], false).status.success());
    }
    // The watchers first, then comet.stop, then comet.pipes (finding 2 of the
    // third review): comet.stop goes only once no watcher is left.
    let unloaded = |j: &str| m.at(&format!("unloaded {j}")).unwrap();
    assert!(WATCHERS.iter().all(|w| unloaded(w) < unloaded("comet.stop")), "comet.stop after every watcher: {}", m.log());
    assert!(unloaded("comet.stop") < unloaded("comet.pipes"), "comet.pipes last");
    assert!(!m.run.exists());
    assert_eq!(std::fs::read_to_string(&kept).unwrap(), "mine\n");
    assert_eq!(m.log().lines().last(), Some("sudo -k"), "{}", m.log());
    // A failing step stops it: here a watcher that won't go.
    let m = Mac::new();
    assert!(m.paste(&install_paste(), &[]).status.success());
    let o = m.paste(&removal_paste(), &[("FAKE_FAIL", "bootout:comet.watch")]);
    assert!(!o.status.success(), "{}", said(&o));
    assert!(String::from_utf8_lossy(&o.stderr).contains("comet: launchd would not boot out comet.watch\n"), "the job named: {}", said(&o));
    assert!(m.run.exists(), "the watcher's folder stays when a step failed");
    assert!(m.loaded("comet.pipes"), "comet.pipes stays loaded");
    assert!(m.loaded("comet.stop") && m.daemons.join("comet.stop.plist").exists(), "comet.stop stays, loaded and its file there");
    assert_eq!(m.log().lines().last(), Some("sudo -k"), "{}", m.log());
}

/// Want files for every kind, then gone: what a paste left loaded starts, and
/// comet.stop (run by the fake launchd when user/ changes, as launchd runs
/// it) must stop it. The esloggers still running 5 s after the files went.
fn left_running_after_want_files_go(m: &Mac) -> Vec<u32> {
    let user = m.run.join("user");
    let wants = ["want", "want-close", "want-write", "want-readdir", "want-stat"];
    for w in wants {
        std::fs::write(user.join(w), "").unwrap();
    }
    let loaded = watchers_loaded(m).len();
    wait_for("each watcher loaded started", Duration::from_secs(5), || m.esloggers().len() == loaded);
    for w in wants {
        std::fs::remove_file(user.join(w)).unwrap();
    }
    let t = Instant::now();
    while !m.esloggers().is_empty() && t.elapsed() < Duration::from_secs(5) {
        std::thread::sleep(Duration::from_millis(100));
    }
    m.esloggers()
}

/// Finding 2 of the third review (its probes p1 and p6): an update that
/// failed while booting out the old jobs (here comet.watch.close's bootout)
/// had booted out comet.stop first, so the watchers left loaded ran with
/// nothing to stop them, 12-15% of a core each until a reboot. The watchers go
/// first now, comet.stop after them, and the failed bootout names its job:
/// comet.stop stays loaded and stops every watcher left once its want file goes.
#[test]
fn an_update_whose_bootout_fails_leaves_comet_stop_to_stop_every_watcher() {
    let m = Mac::new();
    assert!(m.paste(&install_paste(), &[]).status.success());
    std::fs::remove_file(m.launchd.join("log")).unwrap();
    let o = m.paste(&install_paste(), &[("FAKE_FAIL", "bootout:comet.watch.close")]);
    assert!(!o.status.success(), "{}", said(&o));
    assert!(m.loaded("comet.stop"), "comet.stop stays loaded: {}", m.log());
    assert_eq!(watchers_loaded(&m), ["comet.watch.close", "comet.watch.write", "comet.watch.readdir", "comet.watch.stat"], "{}", m.log());
    assert_eq!(left_running_after_want_files_go(&m), Vec::<u32>::new(), "a watcher left running: {}", m.log());
    assert!(m.at("kill TERM system/comet.watch.close").is_some(), "comet.stop stopped it: {}", m.log());
    assert!(String::from_utf8_lossy(&o.stderr).contains("comet: launchd would not boot out comet.watch.close\n"), "the job named: {}", said(&o));
    assert_eq!(m.logged("sudo -k"), ["sudo -k"], "{}", m.log());
    // Run again, the update ends well (the success path of the new order).
    std::fs::remove_file(m.launchd.join("log")).unwrap();
    let o = m.paste(&install_paste(), &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    assert!(JOBS.iter().all(|j| m.loaded(j)), "{}", m.log());
    assert_eq!(m.logged("started"), Vec::<String>::new());
}

/// Finding 2 of the third review (probe p2): Ctrl-C while the update boots
/// out the old jobs (launchd slow to end comet.watch.close) left watchers
/// loaded with comet.stop already gone. Now comet.stop goes after them, so it
/// stays loaded, and stops the watchers left.
#[test]
fn ctrl_c_while_an_update_boots_out_the_old_jobs_leaves_comet_stop_loaded() {
    let m = Mac::new();
    assert!(m.paste(&install_paste(), &[]).status.success());
    std::fs::remove_file(m.launchd.join("log")).unwrap();
    let mut c = m.paste_command(&install_paste(), &[("FAKE_SLOW", "bootout:comet.watch.close")]);
    std::os::unix::process::CommandExt::process_group(&mut c, 0);
    with_ctrl_c(&mut c);
    let mut child = c.stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap();
    wait_for("comet.watch.close's bootout", PROGRESS, || m.at("bootout system/comet.watch.close").is_some());
    std::thread::sleep(Duration::from_millis(300));
    assert!(Command::new("/bin/kill").args(["-INT", &format!("-{}", child.id())]).status().unwrap().success());
    assert!(!child.wait().unwrap().success());
    wait_for("root's temp folder removed", Duration::from_secs(10), || std::fs::read_dir(&m.tmp).unwrap().count() == 0);
    assert!(m.at("unloaded comet.watch").is_some() && m.at("unloaded comet.stop").is_none(), "{}", m.log());
    assert!(m.loaded("comet.stop"), "comet.stop stays loaded: {}", m.log());
    assert_eq!(left_running_after_want_files_go(&m), Vec::<u32>::new(), "a watcher left running: {}", m.log());
}

/// Finding 2 of the third review (probes p3 and p6): the removal paste booted
/// out comet.stop first and removed each file right after its bootout, so one
/// that failed (or Ctrl-C) left watchers loaded, their files kept, and
/// comet.stop gone with its file: at every boot they loaded with nothing to
/// stop them. Now every watcher goes, its file with it, before comet.stop's.
#[test]
fn the_removal_paste_keeps_comet_stop_until_every_watcher_is_out() {
    let m = Mac::new();
    assert!(m.paste(&install_paste(), &[]).status.success());
    std::fs::remove_file(m.launchd.join("log")).unwrap();
    let o = m.paste(&removal_paste(), &[("FAKE_FAIL", "bootout:comet.watch.close")]);
    assert!(!o.status.success(), "{}", said(&o));
    assert!(m.loaded("comet.stop") && m.daemons.join("comet.stop.plist").exists(), "comet.stop stays, loaded and its file there: {}", m.log());
    assert!(!m.daemons.join("comet.watch.plist").exists() && !m.loaded("comet.watch"), "the watcher before it is out, its file gone");
    assert!(m.daemons.join("comet.watch.close.plist").exists() && m.loaded("comet.watch.close"));
    assert_eq!(left_running_after_want_files_go(&m), Vec::<u32>::new(), "a watcher left running: {}", m.log());
    assert!(String::from_utf8_lossy(&o.stderr).contains("comet: launchd would not boot out comet.watch.close\n"), "the job named: {}", said(&o));
    assert_eq!(m.logged("sudo -k"), ["sudo -k"], "{}", m.log());
    // Ctrl-C while launchd is slow to end a watcher: comet.stop stays too.
    let m = Mac::new();
    assert!(m.paste(&install_paste(), &[]).status.success());
    let mut c = m.paste_command(&removal_paste(), &[("FAKE_SLOW", "bootout:comet.watch.close")]);
    std::os::unix::process::CommandExt::process_group(&mut c, 0);
    with_ctrl_c(&mut c);
    let mut child = c.stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap();
    wait_for("comet.watch.close's bootout", PROGRESS, || m.at("bootout system/comet.watch.close").is_some());
    std::thread::sleep(Duration::from_millis(300));
    assert!(Command::new("/bin/kill").args(["-INT", &format!("-{}", child.id())]).status().unwrap().success());
    assert!(!child.wait().unwrap().success());
    assert!(m.loaded("comet.stop") && m.daemons.join("comet.stop.plist").exists(), "comet.stop stays, loaded and its file there: {}", m.log());
    assert_eq!(left_running_after_want_files_go(&m), Vec::<u32>::new(), "a watcher left running: {}", m.log());
    // Run again, it removes everything.
    let o = m.paste(&removal_paste(), &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    assert!(!m.run.exists() && std::fs::read_dir(&m.daemons).unwrap().next().is_none(), "{}", m.log());
}

/// Finding 4 of the third review: Ctrl-\ (QUIT) ended root's script without
/// its EXIT trap, so the watchers loaded so far stayed loaded and root's temp
/// folder stayed. QUIT is trapped now as INT, TERM and HUP are. A signal that
/// reaches root's script alone (sudo passes on what the terminal sends, and
/// the owner's shell, not in the terminal's foreground group, carries on)
/// ends the script by its trap, and the paste goes on to `sudo -k`
/// (finding 1).
#[test]
fn ctrl_backslash_while_the_watchers_load_cleans_up_and_sudos_login_still_ends() {
    let start = |m: &Mac, group: bool| {
        let mut c = m.paste_command(&install_paste(), &[("FAKE_SLOW", "bootstrap:comet.watch.readdir")]);
        if group {
            std::os::unix::process::CommandExt::process_group(&mut c, 0);
        }
        with_ctrl_c(&mut c);
        let child = c.stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap();
        wait_for("the third watcher loaded", PROGRESS, || m.at("loaded comet.watch.write").is_some());
        std::thread::sleep(Duration::from_millis(300));
        child
    };
    let cleaned = |m: &Mac, what: &str| {
        wait_for("root's temp folder removed", Duration::from_secs(10), || std::fs::read_dir(&m.tmp).unwrap().count() == 0);
        assert_eq!(watchers_loaded(m), Vec::<&str>::new(), "{what}: {}", m.log());
        assert!(m.loaded("comet.stop"), "{what}");
    };
    // Ctrl-\ in the terminal: the paste's whole process group.
    let m = Mac::new();
    let mut child = start(&m, true);
    assert!(Command::new("/bin/kill").args(["-QUIT", &format!("-{}", child.id())]).status().unwrap().success());
    assert!(!child.wait().unwrap().success());
    cleaned(&m, "Ctrl-\\");
    // QUIT and HUP to root's script alone.
    for sig in ["QUIT", "HUP"] {
        let m = Mac::new();
        let mut child = start(&m, false);
        let pid = m.root_script_pid().expect("root's script runs");
        assert!(Command::new("/bin/kill").args([&format!("-{sig}"), &pid.to_string()]).status().unwrap().success());
        let st = child.wait().unwrap();
        assert_eq!(st.code(), Some(1), "{sig}: root's script ended by its trap: {st:?}");
        cleaned(&m, sig);
        assert_eq!(m.logged("sudo -k"), ["sudo -k"], "{sig}: sudo's login ended: {}", m.log());
    }
}

/// install-engine.sh on this Mac, with these variables besides.
fn install_engine(m: &Mac, args: &[&str], vars: &[(&str, &str)]) -> std::process::Output {
    let mut c = m.command(repo().join("watch/mac/install-engine.sh"));
    c.args(args).env("COMET_BUILD", BIN);
    for (k, v) in vars {
        c.env(k, v);
    }
    c.output().unwrap()
}

fn job_folder(m: &Mac) -> std::path::PathBuf {
    m.launchd.join(format!("gui-{}/comet.engine", me()))
}

#[test]
fn install_engine_copies_the_build_and_the_agent_runs_the_copy() {
    let m = Mac::new();
    let o = install_engine(&m, &[], &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    let err = String::from_utf8_lossy(&o.stderr);
    assert!(err.contains(&format!("launchctl print gui/{}/comet.engine: state = running", me())), "{err}");
    assert!(err.contains("last exit code = (never exited)"), "{err}");
    // The copy: a file of its own (not a link into the repo), the build's bytes.
    let copy = m.copy();
    let md = std::fs::symlink_metadata(&copy).unwrap();
    assert!(md.is_file() && mode(&copy) == 0o755, "the copy");
    assert_eq!(std::fs::read(&copy).unwrap(), std::fs::read(BIN).unwrap());
    assert_eq!(mode(copy.parent().unwrap()), 0o755);
    assert_eq!(std::fs::read_link(m.link()).unwrap(), copy);
    // The agent runs the copy, Interactive.
    let agent = m.agents().join("comet.engine.plist");
    let text = std::fs::read_to_string(&agent).unwrap();
    assert!(text.contains(&format!("<string>{}</string>", copy.display())), "{text}");
    assert!(text.contains("<key>ProcessType</key>\n  <string>Interactive</string>"), "{text}");
    let printed = String::from_utf8_lossy(&m.launchctl(&["print", &format!("gui/{}/comet.engine", me())], false).stdout).to_string();
    assert!(printed.contains(&format!("\t\t{}\n\t\tserve\n", copy.display())), "{printed}");
    assert!(printed.contains("spawn type = interactive (4)"), "{printed}");
    // Its serve answers on the owner's socket.
    wait_for("the agent's serve", Duration::from_secs(10), || {
        comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok()
    });
    // Again (after a build): out, then in again, running the new copy.
    let pid = std::fs::read_to_string(job_folder(&m).join("pid")).unwrap();
    let o = install_engine(&m, &[], &[]);
    assert!(o.status.success(), "{}", said(&o));
    assert!(m.at(&format!("bootout gui/{}/comet.engine", me())).is_some());
    let again = std::fs::read_to_string(job_folder(&m).join("pid")).unwrap();
    assert_ne!(pid, again, "serve started again");
}

#[test]
fn install_engine_says_plainly_when_the_agent_isnt_running() {
    // serve can't start (its state folder is a file): it ends at once, each
    // time launchd starts it again, and says why in serve.err.
    let m = Mac::new();
    let bad = m.root.join("not-a-folder");
    std::fs::write(&bad, "").unwrap();
    let o = install_engine(&m, &[], &[("COMET_STATE", bad.to_str().unwrap())]);
    assert!(!o.status.success(), "{}", said(&o));
    let err = String::from_utf8_lossy(&o.stderr);
    assert!(err.contains("the agent isn't running comet-core serve"), "{err}");
    assert!(err.contains("last exit code = 1"), "{err}");
    assert!(err.contains("comet-core serve: the state folder: File exists"), "serve.err's line: {err}");
    let serve_err = std::fs::read_to_string(m.home.join(".local/state/comet/serve.err")).unwrap();
    assert!(!serve_err.contains(&m.root.display().to_string()), "no path in serve.err: {serve_err}");
}

#[test]
fn serve_writes_its_fatal_errors_to_stderr_too() {
    // Under the agent stdout is /dev/null and stderr is serve.err.
    let m = Mac::new();
    let bad = m.root.join("not-a-folder");
    std::fs::write(&bad, "").unwrap();
    let o = m.command(BIN).arg("serve").env("COMET_STATE", &bad).stdout(Stdio::piped()).stderr(Stdio::piped()).output().unwrap();
    assert_eq!(o.status.code(), Some(1));
    let out: serde_json::Value = serde_json::from_slice(&o.stdout).unwrap();
    assert_eq!((out["kind"].as_str(), out["code"].as_str()), (Some("error"), Some("io")));
    assert_eq!(String::from_utf8_lossy(&o.stderr), "comet-core serve: the state folder: File exists (os error 17)\n");
}

#[test]
fn install_engine_remove_boots_out_first_and_leaves_only_the_settings() {
    let m = Mac::new();
    assert!(install_engine(&m, &[], &[]).status.success());
    wait_for("the agent's serve", Duration::from_secs(10), || m.sock().exists());
    let config = m.home.join(".config/comet");
    std::fs::create_dir_all(&config).unwrap();
    std::fs::write(config.join("settings.json"), "{}\n").unwrap();
    // The link replaced by a file: --remove still boots the agent out first.
    std::fs::remove_file(m.link()).unwrap();
    std::fs::write(m.link(), "a file\n").unwrap();
    std::fs::remove_file(m.launchd.join("log")).unwrap();
    let o = install_engine(&m, &["--remove"], &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    assert_eq!(m.at(&format!("bootout gui/{}/comet.engine", me())), Some(0), "the agent out first: {}", m.log());
    assert!(!job_folder(&m).exists());
    for gone in [m.copy(), m.link(), m.agents().join("comet.engine.plist"), m.home.join(".local/state/comet")] {
        assert!(std::fs::symlink_metadata(&gone).is_err(), "{} left", gone.display());
    }
    assert!(!m.home.join(".local/libexec/comet").exists());
    assert!(config.join("settings.json").exists(), "the settings stay");
    let err = String::from_utf8_lossy(&o.stderr);
    for left in ["~/.config/comet", "Full Disk Access", "Files and Folders", "removal paste"] {
        assert!(err.contains(left), "says what's left ({left}): {err}");
    }
}

#[test]
fn install_engine_remove_stops_a_serve_started_by_hand() {
    let m = Mac::new();
    std::fs::create_dir_all(m.home.join(".local/state")).unwrap();
    // A child of the test's own: never reaped before the test waits for it
    // (so its pid can't go to another program), and ended however the test ends.
    struct Serve(std::process::Child);
    impl Drop for Serve {
        fn drop(&mut self) {
            if self.0.try_wait().ok().flatten().is_none() {
                let _ = self.0.kill();
                let _ = self.0.wait();
            }
        }
    }
    let mut serve = Serve(m.command(BIN).arg("serve").stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap());
    let pid = serve.0.id();
    wait_for("serve", Duration::from_secs(10), || comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok());
    let o = install_engine(&m, &["--remove"], &[]);
    assert!(o.status.success(), "{}", said(&o));
    // Unreaped, it's still there for `kill -0`: the script takes its socket going as its end.
    assert!(String::from_utf8_lossy(&o.stderr).contains(&format!("stopped the comet-core serve that was running (pid {pid})")), "{}", said(&o));
    let st = serve.0.wait().unwrap();
    assert!(st.success(), "serve ended on TERM: {st:?}");
    assert!(!m.home.join(".local/state/comet").exists());
}

/// Part S's serve.lock and part R's --remove (the merge): a serve that holds
/// the state folder's lock but doesn't answer (stopped, as Ctrl-Z stops it)
/// is said, and nothing is removed: with its folder gone it would run on
/// without its socket or its lock, and a second serve could start beside it.
#[test]
fn install_engine_remove_leaves_the_state_folder_of_a_serve_that_doesnt_answer() {
    let m = Mac::new();
    std::fs::create_dir_all(m.home.join(".local/state")).unwrap();
    struct Serve(std::process::Child);
    impl Drop for Serve {
        fn drop(&mut self) {
            let _ = std::process::Command::new("/bin/kill").args(["-CONT", &self.0.id().to_string()]).status();
            if self.0.try_wait().ok().flatten().is_none() {
                let _ = self.0.kill();
                let _ = self.0.wait();
            }
        }
    }
    let mut serve = Serve(m.command(BIN).arg("serve").stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap());
    let pid = serve.0.id().to_string();
    wait_for("serve", Duration::from_secs(10), || comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok());
    let state = m.home.join(".local/state/comet");
    assert!(state.join("serve.lock").is_file());
    assert!(std::process::Command::new("/bin/kill").args(["-STOP", &pid]).status().unwrap().success());
    let o = install_engine(&m, &["--remove"], &[]);
    assert_eq!(o.status.code(), Some(1), "{}", said(&o));
    assert!(String::from_utf8_lossy(&o.stderr).contains("a comet-core serve still runs on") && String::from_utf8_lossy(&o.stderr).contains("doesn't answer"), "{}", said(&o));
    assert!(state.join("sock").exists() && state.join("serve.lock").exists(), "its folder stays");
    // Going on again, it answers: --remove stops it and removes the folder.
    assert!(std::process::Command::new("/bin/kill").args(["-CONT", &pid]).status().unwrap().success());
    let o = install_engine(&m, &["--remove"], &[]);
    assert!(o.status.success(), "{}", said(&o));
    assert!(String::from_utf8_lossy(&o.stderr).contains(&format!("stopped the comet-core serve that was running (pid {pid})")), "{}", said(&o));
    assert!(serve.0.wait().unwrap().success());
    assert!(!state.exists());
}

#[test]
fn agent_check_times_a_write_through_the_agents_serve() {
    // tests/agent-check.sh on fakes: the agent (the fake launchd's) runs
    // serve on the fake Mac; the test plays eslogger.
    let m = Mac::new();
    assert!(m.paste(&install_paste(), &[]).status.success());
    let o = install_engine(&m, &[], &[]);
    assert!(o.status.success(), "{}", said(&o));
    wait_for("the agent's serve", Duration::from_secs(10), || m.sock().exists());
    // eslogger: for each file the check writes, a line saying it was written.
    let (run, proj) = (m.run.clone(), m.proj.clone());
    let stop = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let done = stop.clone();
    let watcher = std::thread::spawn(move || {
        use std::io::Write;
        let mut seen = std::collections::HashSet::new();
        let mut seq = 0;
        while !done.load(std::sync::atomic::Ordering::Relaxed) {
            std::thread::sleep(Duration::from_millis(20));
            if !run.join("user/want").exists() {
                continue;
            }
            for d in std::fs::read_dir(&proj).into_iter().flatten().flatten() {
                if !d.file_name().to_string_lossy().starts_with("comet-agent-check.") {
                    continue;
                }
                for f in std::fs::read_dir(d.path()).into_iter().flatten().flatten() {
                    let p = f.path();
                    if seen.insert(p.clone()) {
                        seq += 1;
                        let l = eslogger_line(seq, 991, "/bin/sh", serde_json::json!({"open": {"fflag": 10, "file": {"path": p.display().to_string(), "stat": {"st_mode": 33188}}}}));
                        if let Ok(mut w) = std::fs::OpenOptions::new().write(true).open(run.join("events.pipe")) {
                            let _ = writeln!(w, "{l}");
                        }
                    }
                }
            }
        }
    });
    let o = m
        .command(repo().join("tests/agent-check.sh"))
        .env("HC_TERMINAL_ID", "t1")
        .env("AGENT_CHECK_WRITES", "3")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .unwrap();
    stop.store(true, std::sync::atomic::Ordering::Relaxed);
    watcher.join().unwrap();
    let text = said(&o);
    assert!(o.status.success(), "{text}");
    let out = String::from_utf8_lossy(&o.stdout);
    assert!(out.contains("agent: state = running"), "{out}");
    assert!(out.contains("doctor: "), "{out}");
    assert!(out.contains("3 of 3 writes shown"), "{out}");
    assert!(out.contains("PASS"), "{out}");
    // Counts and times only: no path, no space name.
    for private in [m.root.display().to_string(), "\"p\"".to_string(), "comet-agent-check.".to_string()] {
        assert!(!out.contains(&private), "{private} printed: {out}");
    }
    // It removed what it made.
    let left: Vec<String> = std::fs::read_dir(&m.proj).unwrap().flatten().map(|d| d.file_name().to_string_lossy().into_owned()).collect();
    assert_eq!(left, ["src"], "left in the space's folder");
}

/// Finding 4 of the second review, install-engine.sh's part: it said
/// "installed" from two looks 1.5 s apart, so a serve that ended a moment
/// later (as one finding the pipe lock busy did, after 10 s) passed. It says
/// so only once the agent's serve answers on its socket, with the pid
/// launchd shows, and still runs a moment later; and it says what it saw.
#[test]
fn install_engine_says_installed_only_once_the_agents_serve_answers() {
    // A build whose serve runs 2.5 s, then ends well without answering.
    let m = Mac::new();
    let late = m.root.join("late-serve");
    std::fs::write(
        &late,
        "#!/bin/sh\n[ \"$1\" = serve ] || exit 1\n/bin/sleep 2.5\necho \"comet-core serve: another comet-core serve reads the pipes\" >&2\nexit 0\n",
    )
    .unwrap();
    fake::chmod(&late, 0o755);
    let o = install_engine(&m, &[], &[("COMET_BUILD", late.to_str().unwrap())]);
    assert_eq!(o.status.code(), Some(1), "{}", said(&o));
    let err = String::from_utf8_lossy(&o.stderr);
    assert!(!err.contains("installed:"), "{err}");
    assert!(err.contains("last exit code = 0") && err.contains("the agent isn't running comet-core serve"), "{err}");
    assert!(err.contains("comet-core serve: another comet-core serve reads the pipes"), "serve.err's line: {err}");
    // A serve started by hand runs on this state folder: the agent's ends at
    // once (`running`), and the script says which serve answers.
    let m = Mac::new();
    std::fs::create_dir_all(m.home.join(".local/state")).unwrap();
    struct Serve(std::process::Child);
    impl Drop for Serve {
        fn drop(&mut self) {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }
    let serve = Serve(m.command(BIN).arg("serve").stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap());
    wait_for("serve", Duration::from_secs(10), || comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok());
    let o = install_engine(&m, &[], &[]);
    assert_eq!(o.status.code(), Some(1), "{}", said(&o));
    let err = String::from_utf8_lossy(&o.stderr);
    assert!(err.contains(&format!("another comet-core serve (pid {}) answers on", serve.0.id())), "{err}");
    assert!(err.contains("comet-core serve: comet's engine is running already"), "serve.err's line: {err}");
}
