//! comet-core: comet's engine. It turns the watcher's file and process
//! events into the pictures comet's Herdr mod draws (DESIGN.md §7).
//!
//! Phase 1 runs it on recordings (`replay`); phase 2 adds live input and the
//! socket on top of the same engine.
pub mod caught;
pub mod changes;
pub mod engine;
pub mod doctor;
pub mod err;
pub mod folders;
pub mod history;
pub mod event;
pub mod herdr;
pub mod listing;
pub mod ls;
pub mod merge;
pub mod open;
pub mod paths;
pub mod pipes;
pub mod picture;
pub mod procs;
pub mod proto;
pub mod replay;
pub mod run;
pub mod scrub;
pub mod secrets;
pub mod serve;
pub mod shell;
pub mod settings;
pub mod space;
pub mod sys;
pub mod temp;
pub mod time;
pub mod touch;
pub mod track;

#[cfg(test)]
mod changes_tests;
#[cfg(test)]
mod history_tests;
#[cfg(test)]
mod rules_tests;
#[cfg(test)]
mod show_tests;
#[cfg(test)]
mod whole_tests;
