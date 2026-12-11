//! `next --changes` (changes.rs): a changes answer applied to the picture
//! a caller has, as the contract says the mod does (files and outside by
//! path, every other field whole), gives the whole picture of that moment
//! exactly, and is checked as the mod checks it (files_n, outside_n, and
//! the digest worked out here on its own).
use crate::rules_tests::{family, listed, S};
use crate::time::NS_PER_MS;
use serde_json::Value;
use std::collections::BTreeMap;

const LISTS: [&str; 2] = ["files", "outside"];
/// The fields a changes answer has that a picture hasn't.
const ITS_OWN: [&str; 4] = ["after", "files_n", "outside_n", "digest"];

/// What a caller holds, as the mod's parts keep it: files and outside by
/// path (each entry's JSON, `v` in it), every other field's JSON in order.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Held {
    pub seq: u64,
    pub fields: Vec<(String, String)>,
    pub lists: [BTreeMap<String, String>; 2],
}

pub(crate) fn parse(line: &str) -> serde_json::Map<String, Value> {
    match serde_json::from_str(line) {
        Ok(Value::Object(m)) => m,
        _ => panic!("not an answer: {}", &line[..line.len().min(300)]),
    }
}

fn fields_of(m: &serde_json::Map<String, Value>) -> Vec<(String, String)> {
    m.iter().filter(|(k, _)| !["comet", "kind", "files", "outside"].contains(&k.as_str()) && !ITS_OWN.contains(&k.as_str())).map(|(k, v)| (k.clone(), v.to_string())).collect()
}

/// A whole picture (kind "picture") as a caller takes it: each entry with
/// its `v`, each path once in its list.
pub(crate) fn whole(line: &str) -> Held {
    let m = parse(line);
    assert_eq!(m["kind"], "picture", "{}", &line[..line.len().min(200)]);
    let mut lists = [BTreeMap::new(), BTreeMap::new()];
    for (l, key) in LISTS.iter().enumerate() {
        for e in m[*key].as_array().unwrap() {
            assert!(e["v"].as_u64().is_some_and(|v| v >= 1 && v <= m["seq"].as_u64().unwrap()), "{key}: v of {e}");
            let path = e["path"].as_str().unwrap().to_string();
            assert!(lists[l].insert(path.clone(), e.to_string()).is_none(), "{key}: {path} twice");
        }
    }
    Held { seq: m["seq"].as_u64().unwrap(), fields: fields_of(&m), lists }
}

/// The digest worked out here on its own: FNV-1a 32-bit over the UTF-16
/// code units of `L:path\0v`, XOR over every entry.
pub(crate) fn digest_of(h: &Held) -> String {
    let mut d: u32 = 0;
    for (l, letter) in ["f", "o"].iter().enumerate() {
        for json in h.lists[l].values() {
            let e: Value = serde_json::from_str(json).unwrap();
            let s = format!("{letter}:{}\u{0}{}", e["path"].as_str().unwrap(), e["v"].as_u64().unwrap());
            let mut x: u32 = 2_166_136_261;
            for u in s.encode_utf16() {
                x ^= u as u32;
                x = x.wrapping_mul(16_777_619);
            }
            d ^= x;
        }
    }
    format!("{d:08x}")
}

/// A changes answer applied to `held`, as the mod's parts apply it, and
/// checked as they check it: `after` is its seq, every entry of `set`
/// newer than it, the counts and the digest those of the result.
pub(crate) fn apply(held: &Held, line: &str) -> Held {
    let m = parse(line);
    assert_eq!(m["kind"], "changes", "{}", &line[..line.len().min(200)]);
    assert_eq!(m["after"].as_u64(), Some(held.seq));
    let mut lists = held.lists.clone();
    for (l, key) in LISTS.iter().enumerate() {
        let c = m[*key].as_object().unwrap_or_else(|| panic!("{key} isn't set and gone"));
        assert_eq!(c.len(), 2, "{key}");
        for p in c["gone"].as_array().unwrap() {
            lists[l].remove(p.as_str().unwrap());
        }
        for e in c["set"].as_array().unwrap() {
            assert!(e["v"].as_u64().unwrap() > held.seq, "{key}: {e} not newer than {}", held.seq);
            lists[l].insert(e["path"].as_str().unwrap().to_string(), e.to_string());
        }
    }
    let h = Held { seq: m["seq"].as_u64().unwrap(), fields: fields_of(&m), lists };
    assert_eq!((m["files_n"].as_u64(), m["outside_n"].as_u64()), (Some(h.lists[0].len() as u64), Some(h.lists[1].len() as u64)), "the counts");
    assert_eq!(m["digest"].as_str(), Some(digest_of(&h).as_str()), "the digest");
    h
}

/// A changes answer's `set`s come in their whole picture's order.
pub(crate) fn in_order(changes: &str, whole: &str) {
    let (c, w) = (parse(changes), parse(whole));
    for key in LISTS {
        let all: Vec<&str> = w[key].as_array().unwrap().iter().map(|e| e["path"].as_str().unwrap()).collect();
        let mut at = 0;
        for e in c[key]["set"].as_array().unwrap() {
            let p = e["path"].as_str().unwrap();
            at += all[at..].iter().position(|x| *x == p).unwrap_or_else(|| panic!("{key}: {p} out of order")) + 1;
        }
    }
}

impl S {
    /// `next --changes` at `ms` for a caller that has picture `after` (as
    /// serve asks: the record kept bounded first, which counts deleted
    /// boxes gone past their 10 s).
    pub(crate) fn changes(&mut self, ms: i64, after: Option<u64>) -> String {
        self.e.maintain(ms * NS_PER_MS);
        self.e.tick(ms * NS_PER_MS);
        self.e.changes_line(0, ms * NS_PER_MS, &[], after, None).unwrap()
    }

    /// The whole picture a caller that has picture `after` would get now
    /// (its places since that one): what a changes answer to it must give.
    pub(crate) fn whole_for(&mut self, ms: i64, after: Option<u64>) -> Held {
        let _ = self.changes(ms, None);
        whole(&whole_line(&self.e, 0, &[], after))
    }
}

/// The newest picture of space `space`'s series for `unfold`, whole, for a
/// caller that has picture `after`.
pub(crate) fn whole_line(e: &crate::engine::Engine, space: usize, unfold: &[String], after: Option<u64>) -> String {
    let w = e.watched(space).unwrap();
    let key = crate::changes::key(unfold);
    let s = w.series.iter().find(|s| s.key == key).expect("a series");
    s.line(None, crate::picture::since(w.seq, after))
}

// ---------------------------------------------------------------- E10, item 1

#[test]
fn e10_a_changes_answer_applied_to_the_picture_before_is_the_whole_picture() {
    // cat reads src/a.rs, then src/b.rs and ~/notes.txt; README.md is
    // deleted and crossed out its 10 s, then gone: each picture asked with
    // --changes after every one before gives the whole picture of its
    // moment when applied (its places since the caller's), and only what
    // changed comes.
    use crate::event::{Node, What};
    let mut s = listed(&["src/a.rs", "src/b.rs", "README.md"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    let first = s.changes(100, None);
    let h1 = whole(&first);
    assert!(h1.lists[0].values().all(|e| e.contains(&format!(r#""v":{}"#, h1.seq))), "{first}");
    // Without --changes, as before: no `v`.
    let plain = crate::serve::picture_line(&s.e.picture(0, 100 * NS_PER_MS, &[]).unwrap());
    assert!(!plain.contains(r#""v":"#) && plain.starts_with(r#"{"comet":1,"kind":"picture","seq":"#), "{plain}");
    s.open(200, &cat, "/w/p/src/b.rs", false);
    s.open(210, &cat, "/Users/o/notes.txt", false);
    s.at(220, cat.clone(), What::Unlink { path: "/w/p/README.md".into(), node: Node::File });
    let mut held = vec![h1];
    let mut first_after = Vec::new();
    for ms in [300, 5_000, 10_300, 12_000] {
        for h in &held {
            let c = s.changes(ms, Some(h.seq));
            in_order(&c, &s.changes(ms, None));
            assert_eq!(apply(h, &c), s.whole_for(ms, Some(h.seq)), "at {ms} ms after {}", h.seq);
        }
        first_after.push(parse(&s.changes(ms, Some(held[0].seq))));
        held.push(whole(&s.changes(ms, None)));
    }
    // 300 ms: b.rs and notes.txt came, README.md crossed out; 12 s: gone.
    let set = |c: &serde_json::Map<String, Value>, key: &str| -> Vec<String> { c[key]["set"].as_array().unwrap().iter().map(|e| e["path"].as_str().unwrap().to_string()).collect() };
    let f = set(&first_after[0], "files");
    assert!(f.contains(&"src/b.rs".to_string()) && f.contains(&"README.md".to_string()), "{f:?}");
    assert_eq!(set(&first_after[0], "outside"), ["~/notes.txt"]);
    assert_eq!(first_after[3]["files"]["gone"], serde_json::json!(["README.md"]), "{}", first_after[3]["files"]);
    assert_eq!(parse(&s.changes(12_000, Some(held[1].seq)))["files"]["gone"], serde_json::json!(["README.md"]));
}

#[test]
fn e10_a_picture_is_built_once_for_its_seq() {
    // Every call at one seq gets the same picture (its time too), what came
    // since that the seq hasn't counted yet aside; only their places follow
    // each one's --after.
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    let one = whole(&s.changes(100, None));
    // In the same tenth of a second as the seq: not counted yet.
    s.open(150, &cat, "/w/p/src/b.rs", false);
    let again = whole(&s.changes(150, None));
    assert_eq!(again, one);
    assert!(!again.lists[0].contains_key("src/b.rs") || !again.lists[0]["src/b.rs"].contains(r#""did""#));
    let c = parse(&s.changes(170, Some(one.seq)));
    assert_eq!((c["kind"].as_str(), c["seq"].as_u64(), c["after"].as_u64()), (Some("changes"), Some(one.seq), Some(one.seq)));
    assert_eq!((c["files"]["set"].as_array().map(Vec::len), c["files"]["gone"].as_array().map(Vec::len)), (Some(0), Some(0)));
    assert_eq!(c["at"], 100);
    // A seq this record never had: a whole picture, the same entries.
    let odd = whole(&s.changes(180, Some(999)));
    assert_eq!((odd.seq, &odd.lists), (one.seq, &one.lists));
    // The next tenth: the read counted, in a picture of its own; the places
    // since each caller's own picture (a.rs came in the first one's).
    let later = parse(&s.changes(260, Some(one.seq)));
    assert_eq!((later["seq"].as_u64(), later["after"].as_u64()), (Some(one.seq + 1), Some(one.seq)));
    let set = later["files"]["set"].as_array().unwrap();
    assert!(set.iter().any(|e| e["path"] == "src/b.rs" && e["did"] == "read"), "{set:?}");
    let places = |p: &serde_json::Map<String, Value>| -> Vec<String> {
        let cat = p["procs"].as_array().unwrap().iter().find(|c| c["name"] == "cat").unwrap();
        cat["places"].as_array().unwrap().iter().map(|x| x[0].as_str().unwrap().to_string()).collect()
    };
    assert_eq!(places(&later), ["src/b.rs"]);
    assert_eq!(places(&parse(&s.changes(270, Some(one.seq - 1)))), ["src/a.rs", "src/b.rs"]);
    assert_eq!(places(&parse(&s.changes(280, Some(one.seq)))), ["src/b.rs"]);
}

// ---------------------------------------------------------------- E10, item 2

#[test]
fn e10_entries_carry_no_score_and_folds_no_dots_so_a_read_changes_one_entry() {
    // Nothing in the mod reads `score` or a folded folder's `cells` (the
    // tree is the only map): neither is sent, in a picture or a changes
    // answer, so time passing changes no entry and a read changes one.
    let files = [".gitignore", "src/a.rs", "src/b.rs", "target/x/a.o", "target/x/b.o"];
    let (_d, mut s) = crate::rules_tests::walked(&files, "/target/\n");
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    s.open(12, &cat, "/w/p/target/x/a.o", false);
    let plain = crate::serve::picture_line(&s.e.picture(0, 100 * NS_PER_MS, &[]).unwrap());
    let one = s.changes(100, None);
    for line in [&plain, &one] {
        assert!(!line.contains(r#""score":"#) && !line.contains(r#""cells":"#), "{line}");
        assert!(line.contains(r#""folded":true"#), "a fold is there: {line}");
    }
    let h = whole(&one);
    // Ten seconds on, b.rs read: only its entry comes.
    s.open(10_000, &cat, "/w/p/src/b.rs", false);
    let c = s.changes(10_100, Some(h.seq));
    let m = parse(&c);
    let set: Vec<&str> = m["files"]["set"].as_array().unwrap().iter().map(|e| e["path"].as_str().unwrap()).collect();
    assert_eq!((set, m["files"]["gone"].as_array().unwrap().len(), m["outside"]["set"].as_array().unwrap().len()), (vec!["src/b.rs"], 0, 0), "{c}");
    assert_eq!(apply(&h, &c), s.whole_for(10_100, Some(h.seq)));
    assert!(!c.contains(r#""score":"#) && !c.contains(r#""cells":"#));
}
