//! comet-scrub: makes a raw eslogger recording safe to keep as a test fixture
//! (see comet_core::scrub for what it does).
use comet_core::scrub::{scrub, Options};
use std::io::IsTerminal;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match Options::parse(&args).and_then(|o| scrub(&o).map(|r| r.line(&o.out))) {
        Ok(line) => println!("{line}"),
        Err(e) => {
            if std::io::stderr().is_terminal() {
                eprintln!("{:?}", miette::Report::new(e));
            } else {
                eprintln!("{}", e.json());
            }
            std::process::exit(1);
        }
    }
}
