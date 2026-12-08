// A stand-in for an agent in tests/scene.sh: a program named `kiro` that
// edits one file itself, then runs a bash script as its child, as an agent
// edits code and runs commands. (A renamed copy of /bin/bash won't do: macOS
// stops a copy of its own programs run from elsewhere.)
//   kiro FILE SCRIPT     appends a line to FILE, then runs `/bin/bash -c SCRIPT`
use std::io::Write;
use std::process::{exit, Command};

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.len() != 2 {
        eprintln!("usage: kiro FILE SCRIPT");
        exit(2);
    }
    let mut f = std::fs::OpenOptions::new().append(true).open(&args[0]).unwrap_or_else(|e| {
        eprintln!("kiro: {}: {e}", args[0]);
        exit(1)
    });
    writeln!(f, "// kiro was here").expect("kiro: write");
    drop(f);
    let status = Command::new("/bin/bash").arg("-c").arg(&args[1]).status().expect("kiro: bash");
    exit(status.code().unwrap_or(1));
}
