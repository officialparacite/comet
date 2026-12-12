//! Pictures of what changed (`next --changes`; the contract with the mod's
//! parts is ~/.local/state/comet-dev/changes-protocol.md, its JSON in
//! README.md's `next`): a caller that has picture SEQ of a record, while
//! serve still knows SEQ, gets the `files` and `outside` entries whose sent
//! form changed since (`set`, whole) and the paths that left (`gone`), every
//! other field whole; else a whole picture. Every entry of both carries `v`,
//! the seq its sent form last changed; a changes answer also `files_n`,
//! `outside_n` and `digest`, to check the result by.
//!
//! A record's pictures for one `--unfold` list are a series (each lives in
//! its record, `Watched::series`): a series builds a picture once, at the
//! first such call at its seq, and keeps it while it's the newest, so every
//! caller at that seq gets the same one (the 20 s wait running out too),
//! only `places` following each caller's `--after`. Per entry it keeps the
//! seq its sent form last changed and, per path that left, the seq of the
//! first picture without it (a tombstone), for the window: the newest
//! picture always (a quiet space's callers hold it, however old), each one
//! before it for WINDOW_NS after the next one replaced it, the newest
//! WINDOW_PICTURES at most. A base is a picture the series
//! built, exactly: a caller whose `--unfold` list changed had none of them
//! (unless another caller had its new list then: the counts and the digest
//! then say so, and it asks a whole picture; one built in the very call is
//! never a base: engine.rs `changes_line`). A caller gets changes only when
//! they're the smaller answer (fewer set and gone than the whole picture's
//! entries), and the window moves on at each new picture and each upkeep
//! (`trim`).
use crate::picture::{Picture, PlaceSrc};
use crate::time::NS_PER_S;
use serde_json::Value;
use std::collections::{HashMap, VecDeque};
use std::sync::Arc;

/// The window a caller's picture is answered with changes in: the newest,
/// or replaced by the next one in the last 60 s, among the newest 600
/// pictures (10 a second at most: both bite at once).
pub const WINDOW_NS: i64 = 60 * NS_PER_S;
pub const WINDOW_PICTURES: usize = 600;
/// A series no call asked for in this long goes, its pictures and
/// tombstones with it (space.rs `maintain`, every 10 s in serve): the
/// window, and the longest a caller waits between two answers (proto.rs
/// MAX_WAIT, 60 s), since `asked` moves when serve answers a call. So a
/// caller asking at its longest wait keeps its series, and an always-on
/// space whose monitor closed lets go of it.
pub const UNASKED_NS: i64 = WINDOW_NS + 60 * NS_PER_S;
/// A series keeps at most this many tombstones (about 10 MB): past it the
/// oldest go, and so do the pictures before them (their callers get a
/// whole picture), so a churn of hundreds of thousands of files in a minute
/// (an `rm -rf node_modules`) can't hold more. The review's 40,000-file
/// install keeps 36,000 at most.
pub const TOMBS: usize = 50_000;

/// The lists a changes answer sends as changes, and their letters in the
/// digest.
const LISTS: [&str; 2] = ["files", "outside"];
const LETTERS: [&str; 2] = ["f", "o"];

/// A series' list for `--unfold` folders `unfold`: as `picture::unfolded`
/// takes them (a `/` at the end no matter), each once, in order.
pub fn key(unfold: &[String]) -> Vec<String> {
    let mut k: Vec<String> = unfold.iter().map(|p| p.trim_end_matches('/').to_string()).collect();
    k.sort_unstable();
    k.dedup();
    k
}

/// An entry's part of the digest: FNV-1a 32-bit over the UTF-16 code units
/// of `L:path\0v` (L `f` for files, `o` for outside; v in decimal), as
/// JavaScript's `Math.imul((h ^ s.charCodeAt(i)), 16777619) >>> 0` from
/// 2166136261.
pub fn digest_part(letter: &str, path: &str, v: u64) -> u32 {
    let mut h: u32 = 0x811c_9dc5;
    let v = v.to_string();
    for c in letter.encode_utf16().chain(":".encode_utf16()).chain(path.encode_utf16()).chain([0u16]).chain(v.encode_utf16()) {
        h = (h ^ c as u32).wrapping_mul(0x0100_0193);
    }
    h
}

/// An entry of the newest picture as a series keeps it: path, sent form
/// (its JSON without `v`), v.
type Sent = (Arc<str>, Arc<str>, u64);

/// An entry as a series keeps it.
#[derive(Debug)]
struct Track {
    path: Arc<str>,
    /// Its sent form in the newest picture (its JSON without `v`); empty
    /// once it left.
    json: Arc<str>,
    v: u64,
    /// The seq of the first picture without it since it was last in one;
    /// None while the newest has it.
    left: Option<u64>,
    /// Its part of the digest while the newest has it.
    dig: u32,
    /// The registration that saw it last.
    seen: u64,
}

/// The newest picture of a series, built once for its seq: what every
/// caller at that seq gets.
#[derive(Debug)]
struct Built {
    seq: u64,
    /// Its fields but `files` and `outside` (left empty: `lists`).
    pic: Picture,
    /// Each list's entries in the picture's order: path, sent form, v.
    lists: [Vec<Sent>; 2],
    /// What each circle's places come from (picture.rs PlaceSrc), in the
    /// order of `pic.procs`, and the `since` they were made for.
    srcs: Vec<PlaceSrc>,
    since: u64,
    /// The XOR of its entries' digest parts.
    digest: u32,
}

/// A record's pictures for one `--unfold` list (the module's comment).
#[derive(Debug)]
pub struct Series {
    pub key: Vec<String>,
    /// The pictures it built, oldest first, within the window: the
    /// pictures a changes answer can be from. Each (seq, ns): when the next
    /// one replaced it (the newest: when it was built).
    built: VecDeque<(u64, i64)>,
    tracks: [HashMap<Arc<str>, Track>; 2],
    /// (the seq it left at, list, path), in the order they left.
    tombs: VecDeque<(u64, usize, Arc<str>)>,
    newest: Option<Built>,
    /// When a caller last asked for it (space.rs `maintain` lets it go
    /// UNASKED_NS later).
    pub asked: i64,
    seen: u64,
    digest: u32,
}

impl Series {
    pub fn new(key: Vec<String>, now: i64) -> Series {
        Series { key, built: VecDeque::new(), tracks: [HashMap::new(), HashMap::new()], tombs: VecDeque::new(), newest: None, asked: now, seen: 0, digest: 0 }
    }

    /// The seq of its newest picture.
    pub fn seq(&self) -> Option<u64> {
        self.newest.as_ref().map(|b| b.seq)
    }

    /// What it keeps: entries (in the newest picture or tombstones), the
    /// tombstones among them, the pictures it can answer changes from, and
    /// about how many bytes all that takes (paths, sent forms, the maps' and
    /// lists' slots; the newest picture's other fields aside).
    pub fn kept(&self) -> (usize, usize, usize, usize) {
        let entries: usize = self.tracks.iter().map(HashMap::len).sum();
        let tombs = self.tracks.iter().flat_map(|t| t.values()).filter(|t| t.left.is_some()).count();
        let slot = std::mem::size_of::<(Arc<str>, Track)>() + 8;
        let mut bytes = entries * slot + self.tombs.len() * std::mem::size_of::<(u64, usize, Arc<str>)>() + self.built.len() * 16;
        for t in self.tracks.iter().flat_map(|t| t.values()) {
            bytes += t.path.len() + 16 + if t.json.is_empty() { 0 } else { t.json.len() + 16 };
        }
        if let Some(b) = &self.newest {
            bytes += b.lists.iter().map(|l| l.len() * std::mem::size_of::<Sent>()).sum::<usize>();
        }
        (entries, tombs, self.built.len(), bytes)
    }

    /// Takes picture `pic` (built at `now`, newer than its newest), each
    /// circle's places made for `since` (`srcs`, in the order of its
    /// procs): its entries' `v` are the seq their sent form last changed,
    /// those its newest had and it hasn't left at its seq, and the window
    /// moves on (the tombstones of what left before it go).
    pub fn register(&mut self, mut pic: Picture, srcs: Vec<PlaceSrc>, since: u64, now: i64) {
        let seq = pic.seq;
        self.seen += 1;
        let seen = self.seen;
        let entries = [std::mem::take(&mut pic.files), std::mem::take(&mut pic.outside)];
        let mut lists: [Vec<Sent>; 2] = [Vec::new(), Vec::new()];
        let mut twice = false;
        for (l, list) in entries.into_iter().enumerate() {
            let tracks = &mut self.tracks[l];
            let out = &mut lists[l];
            out.reserve(list.len());
            for e in list {
                let json: String = serde_json::to_string(&e).unwrap_or_default();
                match tracks.get_mut(e.path.as_str()) {
                    // A path twice in one list: no caller can map it.
                    Some(t) if t.seen == seen => {
                        twice = true;
                        out.push((t.path.clone(), Arc::from(json), seq));
                    }
                    Some(t) if t.left.is_none() && *t.json == *json => {
                        t.seen = seen;
                        out.push((t.path.clone(), t.json.clone(), t.v));
                    }
                    Some(t) => {
                        if t.left.is_none() {
                            self.digest ^= t.dig;
                        }
                        (t.json, t.v, t.left, t.seen) = (Arc::from(json), seq, None, seen);
                        t.dig = digest_part(LETTERS[l], &t.path, seq);
                        self.digest ^= t.dig;
                        out.push((t.path.clone(), t.json.clone(), seq));
                    }
                    None => {
                        let path: Arc<str> = Arc::from(e.path.as_str());
                        let json: Arc<str> = Arc::from(json);
                        let dig = digest_part(LETTERS[l], &path, seq);
                        self.digest ^= dig;
                        tracks.insert(path.clone(), Track { path: path.clone(), json: json.clone(), v: seq, left: None, dig, seen });
                        out.push((path, json, seq));
                    }
                }
            }
        }
        // What the newest had that this one doesn't send: left at this seq.
        if let Some(old) = self.newest.take() {
            for (l, list) in old.lists.iter().enumerate() {
                for (path, _, _) in list {
                    let Some(t) = self.tracks[l].get_mut(&**path) else { continue };
                    if t.seen != seen && t.left.is_none() {
                        self.digest ^= t.dig;
                        (t.left, t.json) = (Some(seq), Arc::from(""));
                        self.tombs.push_back((seq, l, t.path.clone()));
                    }
                }
            }
        }
        if twice {
            // Answered whole until a picture has each path once: the
            // series starts again from it (what it had is no base).
            for e in lists.iter_mut().flatten() {
                e.2 = seq;
            }
            self.tracks = [HashMap::new(), HashMap::new()];
            self.tombs.clear();
            self.built.clear();
            self.digest = 0;
            let digest = lists.iter().enumerate().flat_map(|(l, list)| list.iter().map(move |(p, _, v)| digest_part(LETTERS[l], p, *v))).fold(0, |a, d| a ^ d);
            self.newest = Some(Built { seq, pic, lists, srcs, since, digest });
            return;
        }
        // The newest so far stops being the newest now: a picture's 60 s
        // count from the moment the next one replaced it, so a quiet
        // space's newest, which its monitors hold however old it is, is a
        // base for a minute after the next seq too.
        if let Some(b) = self.built.back_mut() {
            b.1 = now;
        }
        self.built.push_back((seq, now));
        self.newest = Some(Built { seq, pic, lists, srcs, since, digest: self.digest });
        self.trim(now);
    }

    /// Keeps the window: the pictures replaced over WINDOW_NS ago go (the
    /// newest stays, a base at any age), and the oldest past
    /// WINDOW_PICTURES; the tombstones no picture left needs go (past
    /// TOMBS, the oldest, with the pictures that need them); and the maps
    /// and deques give back the room they keep well past their length. At
    /// every picture registered and at every upkeep (space.rs `maintain`,
    /// every 10 s), so a quiet space keeps only what its newest needs and
    /// a burst's room goes once the window is past it (the review of E10b,
    /// its finding 3).
    pub fn trim(&mut self, now: i64) {
        if self.built.is_empty() {
            return;
        }
        while self.built.len() > WINDOW_PICTURES || (self.built.len() > 1 && self.built[0].1 < now - WINDOW_NS) {
            self.built.pop_front();
        }
        // A tombstone of a path that left at or before the oldest picture
        // a changes answer can be from isn't needed by any; past TOMBS, the
        // oldest go with the pictures that need them.
        while self.tombs.len() > TOMBS {
            let at = self.tombs[0].0;
            while self.built.len() > 1 && self.built[0].0 < at {
                self.built.pop_front();
            }
            if self.built[0].0 < at {
                break;
            }
            let (_, l, path) = self.tombs.pop_front().expect("a tombstone");
            if self.tracks[l].get(&*path).is_some_and(|t| t.left == Some(at)) {
                self.tracks[l].remove(&*path);
            }
        }
        let oldest = self.built[0].0;
        while let Some(&(at, l, _)) = self.tombs.front() {
            if at > oldest {
                break;
            }
            let (_, _, path) = self.tombs.pop_front().expect("a tombstone");
            if self.tracks[l].get(&*path).is_some_and(|t| t.left == Some(at)) {
                self.tracks[l].remove(&*path);
            }
        }
        // Room kept past four times the length (a small one aside) goes,
        // twice the length kept.
        let roomy = |len: usize, room: usize| room > 64 && room > 4 * len;
        for t in &mut self.tracks {
            if roomy(t.len(), t.capacity()) {
                t.shrink_to(2 * t.len());
            }
        }
        if roomy(self.tombs.len(), self.tombs.capacity()) {
            self.tombs.shrink_to(2 * self.tombs.len());
        }
        if roomy(self.built.len(), self.built.capacity()) {
            self.built.shrink_to(2 * self.built.len());
        }
    }

    /// The room its maps and deques keep, in slots (their capacities).
    pub fn slots(&self) -> usize {
        self.tracks.iter().map(HashMap::capacity).sum::<usize>() + self.tombs.capacity() + self.built.capacity()
    }

    /// The picture a caller that has picture `after` (this record's) gets
    /// changes from at `now`: `after` itself when this series built it,
    /// it's in the window (the newest always), and its changes are the
    /// smaller answer: fewer entries set and paths gone together than the
    /// whole picture has entries (after a quiet spell past the 35-minute
    /// window the paths aged out would outweigh it: the review of E10b, its
    /// finding 1); else none (a whole picture).
    pub fn base(&self, after: Option<u64>, now: i64) -> Option<u64> {
        let a = after?;
        let b = self.newest.as_ref()?;
        let &(seq, at) = self.built.get(self.built.partition_point(|x| x.0 < a))?;
        if seq != a || (seq != b.seq && at < now - WINDOW_NS) {
            return None;
        }
        let set = b.lists.iter().flatten().filter(|e| e.2 > a).count();
        let gone: usize = (0..LISTS.len()).map(|l| self.gone(l, a).count()).sum();
        (set + gone < b.lists[0].len() + b.lists[1].len()).then_some(a)
    }

    /// The paths of list `l` the newest picture doesn't send that left
    /// since picture `a` (one that came and went since too), the last to
    /// leave first, each once (at its last leaving).
    fn gone(&self, l: usize, a: u64) -> impl Iterator<Item = &str> + '_ {
        self.tombs.iter().rev().take_while(move |t| t.0 > a).filter(move |t| t.1 == l && self.tracks[l].get(&*t.2).is_some_and(|x| x.left == Some(t.0))).map(|t| &*t.2)
    }

    /// The answer line of its newest picture for a caller whose picture is
    /// `base` (`base`: kind "changes"; None: a whole picture, kind
    /// "picture"), each circle's places since picture `since`
    /// (picture::since of the caller's `--after`).
    pub fn line(&self, base: Option<u64>, since: u64) -> String {
        let Some(b) = self.newest.as_ref() else { return String::new() };
        let mut m = match serde_json::to_value(&b.pic) {
            Ok(Value::Object(m)) => m,
            _ => serde_json::Map::new(),
        };
        if since != b.since {
            if let Some(Value::Array(procs)) = m.get_mut("procs") {
                for (p, src) in procs.iter_mut().zip(&b.srcs) {
                    let (places, skipped) = src.since(since);
                    p["places"] = serde_json::to_value(places).unwrap_or_default();
                    p["skipped"] = Value::from(skipped);
                }
            }
        }
        let size: usize = b.lists.iter().flatten().filter(|e| base.is_none_or(|a| e.2 > a)).map(|e| e.1.len() + 16).sum();
        let mut s = String::with_capacity(size + 65_536);
        s.push_str(r#"{"comet":1,"kind":"#);
        s.push_str(if base.is_some() { r#""changes""# } else { r#""picture""# });
        let after_at = if m.contains_key("run") { "run" } else { "seq" };
        for (k, v) in &m {
            s.push(',');
            s.push_str(&serde_json::to_string(k).unwrap_or_default());
            s.push(':');
            match LISTS.iter().position(|l| l == k) {
                Some(l) => self.list(&mut s, l, base),
                None => s.push_str(&serde_json::to_string(v).unwrap_or_default()),
            }
            if let (Some(a), true) = (base, k == after_at) {
                s.push_str(&format!(r#","after":{a}"#));
            }
        }
        if base.is_some() {
            s.push_str(&format!(r#","files_n":{},"outside_n":{},"digest":"{:08x}""#, b.lists[0].len(), b.lists[1].len(), b.digest));
        }
        s.push('}');
        s
    }

    /// List `l` of the newest picture: whole (`base` None), or the entries
    /// changed since picture `base` (`set`, in the picture's order) and the
    /// paths it had that left since (`gone`, in the order they left).
    fn list(&self, s: &mut String, l: usize, base: Option<u64>) {
        let Some(b) = self.newest.as_ref() else { return };
        // Whole (`after` None): every entry, whatever its v (a picture at
        // seq 0 has v 0); else those changed since picture `after`.
        let entries = |s: &mut String, after: Option<u64>| {
            s.push('[');
            let mut first = true;
            for (_, json, v) in b.lists[l].iter().filter(|e| after.is_none_or(|a| e.2 > a)) {
                if !first {
                    s.push(',');
                }
                first = false;
                // Its sent form with `"v":V` last.
                s.push_str(&json[..json.len().saturating_sub(1)]);
                s.push_str(&format!(r#","v":{v}}}"#));
            }
            s.push(']');
        };
        let Some(a) = base else {
            entries(s, None);
            return;
        };
        s.push_str(r#"{"set":"#);
        entries(s, Some(a));
        s.push_str(r#","gone":["#);
        let gone: Vec<&str> = self.gone(l, a).collect();
        for (i, p) in gone.iter().rev().enumerate() {
            if i > 0 {
                s.push(',');
            }
            s.push_str(&serde_json::to_string(p).unwrap_or_default());
        }
        s.push_str("]}");
    }
}
