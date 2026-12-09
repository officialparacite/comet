//! One error type for the whole program, as rift has.
//!
//! Every failure carries a short code a program can branch on, a sentence for
//! a person, and sometimes a line of help. In a terminal it's drawn the way
//! rustc draws its errors (miette); otherwise it's printed as
//! `{"comet":1,"kind":"error","code":...}` so the mod can show it without
//! reading prose.
use serde::Serialize;
use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Code {
    /// The arguments don't make sense.
    BadArgs,
    /// A recording's line isn't eslogger's JSON.
    BadEvents,
    /// eslogger's lines are of a schema this comet-core doesn't read.
    Schema,
    /// The Herdr state isn't shaped like Herdr's commands print it.
    BadHerdr,
    /// settings.json or always.json says something comet can't use.
    BadSettings,
    /// No such space in Herdr's state.
    NoSpace,
    /// serve isn't running (no socket, or it refuses).
    NoEngine,
    /// The space is on another machine: comet watches this one only.
    OtherMachine,
    /// serve is running already.
    Running,
    /// Reading or writing a file went wrong.
    Io,
}

impl Code {
    pub fn as_str(self) -> &'static str {
        match self {
            Code::BadArgs => "bad_args",
            Code::BadEvents => "bad_events",
            Code::Schema => "schema",
            Code::BadHerdr => "bad_herdr",
            Code::BadSettings => "bad_settings",
            Code::NoSpace => "no_space",
            Code::NoEngine => "no_engine",
            Code::OtherMachine => "other_machine",
            Code::Running => "running",
            Code::Io => "io",
        }
    }
}

/// What went wrong, and `at`: the file (and line) it happened in.
#[derive(Debug, Clone, thiserror::Error)]
#[error("{message}")]
pub struct Error {
    pub code: Code,
    pub message: String,
    pub help: Option<String>,
    pub at: Option<String>,
}

impl Error {
    pub fn new(code: Code, message: impl Into<String>) -> Self {
        Error { code, message: message.into(), help: None, at: None }
    }
    pub fn help(mut self, help: impl Into<String>) -> Self {
        self.help = Some(help.into());
        self
    }
    pub fn at(mut self, at: impl Into<String>) -> Self {
        self.at = Some(at.into());
        self
    }
    pub fn json(&self) -> serde_json::Value {
        serde_json::json!({
            "comet": 1,
            "kind": "error",
            "code": self.code.as_str(),
            "message": self.message,
            "help": self.help,
            "at": self.at,
        })
    }
}

impl miette::Diagnostic for Error {
    fn code<'a>(&'a self) -> Option<Box<dyn fmt::Display + 'a>> {
        Some(Box::new(format!("comet::{}", self.code.as_str())))
    }
    fn help<'a>(&'a self) -> Option<Box<dyn fmt::Display + 'a>> {
        match (&self.help, &self.at) {
            (Some(h), Some(a)) => Some(Box::new(format!("{h}\nin {a}"))),
            (Some(h), None) => Some(Box::new(h.clone())),
            (None, Some(a)) => Some(Box::new(format!("in {a}"))),
            (None, None) => None,
        }
    }
    fn severity(&self) -> Option<miette::Severity> {
        Some(miette::Severity::Error)
    }
}

pub type Result<T> = std::result::Result<T, Error>;

pub fn io(what: &str, e: std::io::Error) -> Error {
    Error::new(Code::Io, format!("{what}: {e}"))
}
