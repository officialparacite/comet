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
const ITS_OWN: [&str; 5] = ["after", "files_n", "outside_n", "procs_n", "digest"];

/// What a caller holds, as the mod's parts keep it: files and outside by
/// path (each entry's JSON, `v` in it), procs by id in the picture's order
/// (SHOW-E2), every other field's JSON in order.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Held {
    pub seq: u64,
    pub fields: Vec<(String, String)>,
    pub lists: [BTreeMap<String, String>; 2],
    pub procs: Vec<(String, String)>,
}

pub(crate) fn parse(line: &str) -> serde_json::Map<String, Value> {
    match serde_json::from_str(line) {
        Ok(Value::Object(m)) => m,
        _ => panic!("not an answer: {}", &line[..line.len().min(300)]),
    }
}

fn fields_of(m: &serde_json::Map<String, Value>) -> Vec<(String, String)> {
    m.iter().filter(|(k, _)| !["comet", "kind", "files", "outside", "procs"].contains(&k.as_str()) && !ITS_OWN.contains(&k.as_str())).map(|(k, v)| (k.clone(), v.to_string())).collect()
}

/// The order a picture's procs come in (the caller's too): by `started`,
/// then by `id` as JavaScript's `<` compares strings (UTF-16 code units).
pub(crate) fn proc_order(a: &Value, b: &Value) -> std::cmp::Ordering {
    let id = |e: &Value| e["id"].as_str().unwrap().encode_utf16().collect::<Vec<u16>>();
    a["started"].as_i64().unwrap().cmp(&b["started"].as_i64().unwrap()).then_with(|| id(a).cmp(&id(b)))
}

/// A picture's procs as a caller holds them: (id, JSON), each id once, in
/// the procs' order.
fn procs_of(list: &[Value]) -> Vec<(String, String)> {
    for w in list.windows(2) {
        assert_eq!(proc_order(&w[0], &w[1]), std::cmp::Ordering::Less, "procs out of order: {} then {}", w[0]["id"], w[1]["id"]);
    }
    list.iter().map(|e| (e["id"].as_str().unwrap().to_string(), e.to_string())).collect()
}

/// A whole picture (kind "picture") as a caller takes it: each entry with
/// its `v` (1 to its seq), each path once in its list.
pub(crate) fn whole(line: &str) -> Held {
    whole_from(line, 1)
}

/// The same, each `v` from `least` (0 only for a series begun at seq 0).
pub(crate) fn whole_from(line: &str, least: u64) -> Held {
    let m = parse(line);
    assert_eq!(m["kind"], "picture", "{}", &line[..line.len().min(200)]);
    let seq = m["seq"].as_u64().unwrap();
    let mut lists = [BTreeMap::new(), BTreeMap::new()];
    for (l, key) in LISTS.iter().enumerate() {
        for e in m[*key].as_array().unwrap() {
            assert!(e["v"].as_u64().is_some_and(|v| v >= least && v <= seq), "{key}: v of {e}");
            let path = e["path"].as_str().unwrap().to_string();
            assert!(lists[l].insert(path.clone(), e.to_string()).is_none(), "{key}: {path} twice");
        }
    }
    let procs = m["procs"].as_array().unwrap();
    for e in procs {
        assert!(e["v"].as_u64().is_some_and(|v| v >= least && v <= seq), "procs: v of {e}");
    }
    Held { seq, fields: fields_of(&m), lists, procs: procs_of(procs) }
}

/// The digest worked out here on its own: FNV-1a 32-bit over the UTF-16
/// code units of `L:key\0v` (`f:path`, `o:path`, `p:id`), XOR over every
/// entry.
pub(crate) fn digest_of(h: &Held) -> String {
    let part = |letter: &str, key: &str, json: &str| {
        let e: Value = serde_json::from_str(json).unwrap();
        let s = format!("{letter}:{key}\u{0}{}", e["v"].as_u64().unwrap());
        let mut x: u32 = 2_166_136_261;
        for u in s.encode_utf16() {
            x ^= u as u32;
            x = x.wrapping_mul(16_777_619);
        }
        x
    };
    let mut d: u32 = 0;
    for (l, letter) in ["f", "o"].iter().enumerate() {
        for (path, json) in &h.lists[l] {
            d ^= part(letter, path, json);
        }
    }
    for (id, json) in &h.procs {
        d ^= part("p", id, json);
    }
    format!("{d:08x}")
}

/// A field of what a caller holds beside its files and outside (its procs
/// as a list).
fn field(h: &Held, key: &str) -> Option<Value> {
    match key {
        "procs" => Some(Value::Array(h.procs.iter().map(|(_, j)| serde_json::from_str(j).unwrap()).collect())),
        _ => h.fields.iter().find(|f| f.0 == key).map(|(_, json)| serde_json::from_str(json).unwrap()),
    }
}

/// A changes answer's procs applied to the ones `held` has, as the mod's
/// parts apply them (changes-protocol.md, procs as changes): `gone` goes,
/// `set` replaces or joins by id, every other one stays but with no places
/// and its `last30` moved on the whole seconds between the two pictures'
/// `at` (never back: the engine says so); then in the procs' order. Each
/// of `set` changed since (a `v` past held's) or with places since.
fn procs_applied(held: &Held, m: &serde_json::Map<String, Value>) -> Vec<(String, String)> {
    let c = m["procs"].as_object().unwrap_or_else(|| panic!("procs isn't set and gone"));
    assert_eq!(c.len(), 2, "procs");
    let gone: std::collections::HashSet<&str> = c["gone"].as_array().unwrap().iter().map(|p| p.as_str().unwrap()).collect();
    let set = c["set"].as_array().unwrap();
    let mut ids = std::collections::HashSet::new();
    for e in set {
        let did = !e["places"].as_array().unwrap().is_empty() || e["skipped"].as_u64() != Some(0);
        assert!(e["v"].as_u64().unwrap() > held.seq || did, "procs: {e} neither newer than {} nor with places", held.seq);
        assert!(ids.insert(e["id"].as_str().unwrap()), "procs: {} twice in set", e["id"]);
    }
    let sec = |at: &Value| at.as_i64().unwrap().div_euclid(1_000);
    let k = sec(&m["at"]) - sec(&field(held, "at").unwrap());
    let mut out: Vec<Value> = Vec::new();
    for (id, json) in &held.procs {
        if gone.contains(id.as_str()) || ids.contains(id.as_str()) {
            continue;
        }
        let mut e: Value = serde_json::from_str(json).unwrap();
        assert!(k >= 0, "{id} kept as held over a clock gone back {k} s");
        e["places"] = Value::Array(Vec::new());
        e["skipped"] = Value::from(0);
        for list in ["read", "written"] {
            let a = e["last30"][list].as_array_mut().unwrap();
            let n = (k as usize).min(a.len());
            a.drain(..n);
            a.extend(std::iter::repeat_n(Value::from(0), n));
        }
        out.push(e);
    }
    out.extend(set.iter().cloned());
    out.sort_by(proc_order);
    out.iter().map(|e| (e["id"].as_str().unwrap().to_string(), e.to_string())).collect()
}

/// A changes answer applied to `held`, as the mod's parts apply it, and
/// checked as they check it: `after` is its seq, every entry of `set`
/// newer than it (a proc's, or with places), the counts and the digest
/// those of the result.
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
    let procs = procs_applied(held, &m);
    let h = Held { seq: m["seq"].as_u64().unwrap(), fields: fields_of(&m), lists, procs };
    let n = |key: &str| m[key].as_u64();
    assert_eq!((n("files_n"), n("outside_n"), n("procs_n")), (Some(h.lists[0].len() as u64), Some(h.lists[1].len() as u64), Some(h.procs.len() as u64)), "the counts");
    assert_eq!(m["digest"].as_str(), Some(digest_of(&h).as_str()), "the digest");
    h
}

/// A changes answer's `set`s come in their whole picture's order.
pub(crate) fn in_order(changes: &str, whole: &str) {
    let (c, w) = (parse(changes), parse(whole));
    for (key, by) in [("files", "path"), ("outside", "path"), ("procs", "id")] {
        let all: Vec<&str> = w[key].as_array().unwrap().iter().map(|e| e[by].as_str().unwrap()).collect();
        let mut at = 0;
        for e in c[key]["set"].as_array().unwrap() {
            let p = e[by].as_str().unwrap();
            at += all[at..].iter().position(|x| *x == p).unwrap_or_else(|| panic!("{key}: {p} out of order")) + 1;
        }
    }
}

/// The entries of list `key` an answer carries: a whole picture's, or a
/// changes answer's `set`.
pub(crate) fn sent<'a>(m: &'a serde_json::Map<String, Value>, key: &str) -> &'a Vec<Value> {
    match &m[key] {
        Value::Array(a) => a,
        c => c["set"].as_array().unwrap_or_else(|| panic!("{key} is neither a list nor set and gone")),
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

/// (SHOW-E3) The procs of the newest picture of space `space`'s series for
/// `unfold` as a caller that has picture `after` holds them from its whole
/// picture (their places since its own), cheaper than `whole_line`.
pub(crate) fn procs_for(e: &crate::engine::Engine, space: usize, unfold: &[String], after: u64) -> Vec<(String, String)> {
    let w = e.watched(space).unwrap();
    let key = crate::changes::key(unfold);
    let s = w.series.iter().find(|s| s.key == key).expect("a series");
    match serde_json::from_str(&s.procs_line(crate::picture::since(w.seq, Some(after)))) {
        Ok(Value::Array(list)) => procs_of(&list),
        _ => panic!("procs aren't a list"),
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
    let places = |p: &serde_json::Map<String, Value>| -> (Vec<String>, u64) {
        let cat = sent(p, "procs").iter().find(|c| c["name"] == "cat").unwrap();
        (cat["places"].as_array().unwrap().iter().map(|x| x[0].as_str().unwrap().to_string()).collect(), cat["skipped"].as_u64().unwrap())
    };
    // (a.rs's place came in one's picture: none skipped for its caller.)
    assert_eq!(places(&later), (vec!["src/b.rs".to_string()], 0));
    assert_eq!(places(&parse(&s.changes(270, Some(one.seq - 1)))), (vec!["src/a.rs".to_string(), "src/b.rs".to_string()], 0));
    assert_eq!(places(&parse(&s.changes(280, Some(one.seq)))), (vec!["src/b.rs".to_string()], 0));
}

// ---------------------------------------------------------------- E10, item 2

#[test]
fn an_answer_at_an_unchanged_seq_builds_and_keeps_nothing() {
    // (ENG-LAG2) While it's 2 s behind, serve answers a `--changes` caller
    // at its own seq once a second, for the lag alone: each such answer is
    // the series' newest picture again (its `at` the same: not built
    // again), nothing set or gone, and nothing is kept for it (entries,
    // tombstones, pictures, bytes: Series::kept), however many there are.
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    let one = whole(&s.changes(100, None));
    let kept = s.e.watched(0).unwrap().series[0].kept();
    for k in 0..800 {
        // (Within the second: at the next whole second the procs' last30
        // moves, a picture of its own though nothing in it changes.)
        let c = parse(&s.changes(110 + k, Some(one.seq)));
        assert_eq!((c["kind"].as_str(), c["seq"].as_u64(), c["at"].as_i64()), (Some("changes"), Some(one.seq), Some(100)), "{c:?}");
        for key in ["files", "outside", "procs"] {
            assert_eq!((c[key]["set"].as_array().map(Vec::len), c[key]["gone"].as_array().map(Vec::len)), (Some(0), Some(0)), "{key}: {c:?}");
        }
    }
    assert_eq!(s.e.watched(0).unwrap().series.len(), 1);
    assert_eq!(s.e.watched(0).unwrap().series[0].kept(), kept, "kept for answers at an unchanged seq");
}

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

// ---------------------------------------------------------------- E10b, item 1

#[test]
fn e10b_a_quiet_spaces_newest_picture_is_a_base_at_any_age_and_60_s_after_the_next() {
    // A quiet space's newest picture, which its monitors hold while they
    // wait out their 20 s, is a base however old it is. When the next seq
    // comes five quiet minutes on, a caller holding it gets the changes
    // (the one file read), not a whole picture, and it stays a base for
    // 60 s after that: 59 s on the changes, 61 s on a whole picture, while
    // the picture that replaced it still answers with changes.
    let mut s = listed(&["src/a.rs", "src/b.rs", "src/c.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    // (E10d) Held from 30 s after the read on: until then cat's last30
    // moves on each second, a seq each (a quiet space's seqs stop then).
    let h0 = whole(&s.changes(30_100, None));
    let mut t = 30_100;
    for _ in 0..15 {
        t += 20_000;
        let c = parse(&s.changes(t, Some(h0.seq)));
        assert_eq!((c["kind"].as_str(), c["seq"].as_u64(), c["files"]["set"].as_array().map(Vec::len)), (Some("changes"), Some(h0.seq), Some(0)), "quiet at {t} ms");
    }
    let set = |c: &str| -> Vec<String> { parse(c)["files"]["set"].as_array().unwrap().iter().map(|e| e["path"].as_str().unwrap().to_string()).collect() };
    // Five minutes on, cat reads b.rs: its picture replaces h0's.
    s.open(t + 10, &cat, "/w/p/src/b.rs", false);
    let t1 = t + 100;
    let c1 = s.changes(t1, Some(h0.seq));
    assert_eq!(parse(&c1)["kind"], "changes", "after five quiet minutes: {}", &c1[..c1.len().min(200)]);
    assert_eq!(set(&c1), ["src/b.rs"]);
    let h1 = apply(&h0, &c1);
    assert_eq!(h1, s.whole_for(t1, Some(h0.seq)));
    // 59 s after that, c.rs read: h0 still a base.
    s.open(t1 + 58_900, &cat, "/w/p/src/c.rs", false);
    let c2 = s.changes(t1 + 59_000, Some(h0.seq));
    assert_eq!(parse(&c2)["kind"], "changes", "59 s after it was replaced");
    assert_eq!(apply(&h0, &c2), s.whole_for(t1 + 59_000, Some(h0.seq)));
    // 61 s after, a.rs written: h0 is no base now; h1, replaced 2 s ago, is.
    s.open(t1 + 60_900, &cat, "/w/p/src/a.rs", true);
    let t3 = t1 + 61_000;
    assert_eq!(parse(&s.changes(t3, Some(h0.seq)))["kind"], "picture", "61 s after it was replaced");
    let c3 = s.changes(t3, Some(h1.seq));
    assert_eq!(parse(&c3)["kind"], "changes");
    let mut got = set(&c3);
    got.sort();
    assert_eq!(got, ["src/a.rs", "src/c.rs"]);
    assert_eq!(apply(&h1, &c3), s.whole_for(t3, Some(h1.seq)));
}

// ---------------------------------------------------------------- E10b, item 2

#[test]
fn e10b_a_series_nobody_asks_for_is_let_go_and_one_asked_at_its_longest_wait_stays() {
    // An always-on space whose monitor closed keeps its record, not its
    // series: 5,000 files made, a picture asked, then no call. The upkeep
    // (maintain, every 10 s in serve) keeps the series 2 minutes (the
    // window and the longest wait), then lets it go; nothing changed, but
    // the seq moves on, so a caller still holding its picture gets a whole
    // picture (no other series builds that seq again with its own v's). A
    // pane asking all the while (another --unfold list) keeps its own.
    use crate::event::{Node, What};
    use crate::rules_tests::T0;
    assert_eq!(crate::changes::UNASKED_NS, crate::changes::WINDOW_NS + (crate::proto::MAX_WAIT * 1e9) as i64);
    let mut s = listed(&["src/a.rs"]);
    let gen = family(&mut s, "gen");
    for i in 0..5_000 {
        s.at(T0 + i / 10, gen.clone(), What::Create { path: format!("/w/p/gen/f{i:04}.js"), node: Node::File });
    }
    let last = T0 + 1_000;
    let h = whole(&s.changes(last, None));
    // A docked pane with gen unfolded (another series) asks every 20 s.
    let gen_list = vec!["gen".to_string()];
    let pane = |s: &mut S, ms: i64, after: u64| s.e.changes_line(0, ms * NS_PER_MS, &gen_list, Some(after), None).unwrap();
    let mut g = whole(&s.e.changes_line(0, last * NS_PER_MS, &gen_list, None, None).unwrap());
    let bytes = |s: &S| s.e.watched(0).unwrap().series.iter().filter(|x| x.key.is_empty()).map(|x| x.kept().3).collect::<Vec<_>>();
    assert!(bytes(&s).len() == 1 && bytes(&s)[0] > 1 << 20, "{:?} bytes", bytes(&s));
    for k in 1..=12 {
        s.e.maintain((last + k * 10_000) * NS_PER_MS);
        assert_eq!(bytes(&s).len(), 1, "{} s after the last call", k * 10);
        if k % 2 == 0 {
            let c = pane(&mut s, last + k * 10_000, g.seq);
            g = apply(&g, &c);
        }
    }
    assert!(!s.e.watched(0).unwrap().is_dirty(), "nothing changed");
    s.e.maintain((last + 130_000) * NS_PER_MS);
    assert!(bytes(&s).is_empty() && s.e.watched(0).unwrap().is_dirty(), "let go 130 s after the last call, the seq to move on");
    assert_eq!(s.e.watched(0).unwrap().series.len(), 1, "the pane's series stays");
    let a = parse(&s.changes(last + 131_000, Some(h.seq)));
    assert_eq!((a["kind"].as_str(), a["seq"].as_u64()), (Some("picture"), Some(h.seq + 1)));
    let c = pane(&mut s, last + 131_000, g.seq);
    assert_eq!(apply(&g, &c).seq, h.seq + 1, "the pane gets the changes");
    // A caller answered at the end of each 60 s wait (the longest) and
    // asking again 40 ms on, the upkeep every 10 s and just before each
    // answer: its series stays, every answer is changes.
    let mut s = listed(&["src/a.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    // (E10d) From 30 s after the read: cat's last30 moves on until then.
    let h = whole(&s.changes(30_100, None));
    let mut t = 30_100;
    for _ in 0..4 {
        for k in 1..=6 {
            s.e.maintain((t + k * 10_000) * NS_PER_MS);
        }
        s.e.maintain((t + 60_030) * NS_PER_MS);
        t += 60_040;
        let c = parse(&s.changes(t, Some(h.seq)));
        assert_eq!((c["kind"].as_str(), c["seq"].as_u64()), (Some("changes"), Some(h.seq)), "at its longest wait, {t} ms");
    }
    assert_eq!(s.e.watched(0).unwrap().series.len(), 1);
}

// ---------------------------------------------------------------- E10b, item 3

/// A picture line (either kind, `v` or not) with every entry's `v` taken
/// out, the rest in its order.
fn without_v(line: &str) -> String {
    let mut m = parse(line);
    for key in ["files", "outside", "procs"] {
        let entries = match m.get_mut(key) {
            Some(Value::Array(a)) => a.iter_mut().collect::<Vec<_>>(),
            Some(Value::Object(c)) => c.get_mut("set").and_then(Value::as_array_mut).map(|a| a.iter_mut().collect()).unwrap_or_default(),
            _ => Vec::new(),
        };
        for e in entries {
            if let Value::Object(o) = e {
                o.shift_remove("v");
            }
        }
    }
    serde_json::to_string(&Value::Object(m)).unwrap()
}

/// An entry's JSON with its `v` taken out, and that `v`.
fn entry_without_v(json: &str) -> (String, Option<u64>) {
    let mut o: serde_json::Map<String, Value> = serde_json::from_str(json).unwrap();
    let v = o.shift_remove("v").and_then(|v| v.as_u64());
    (serde_json::to_string(&o).unwrap(), v)
}

/// What a caller holds with every entry's `v` taken out.
fn held_without_v(h: &Held) -> Held {
    let lists = [0, 1].map(|l| h.lists[l].iter().map(|(p, j)| (p.clone(), entry_without_v(j).0)).collect());
    let procs = h.procs.iter().map(|(id, j)| (id.clone(), entry_without_v(j).0)).collect();
    Held { seq: h.seq, fields: h.fields.clone(), lists, procs }
}

/// A picture `next` builds without --changes, as a caller would hold it
/// (no `v` in it).
fn held_of_picture(line: &str) -> Held {
    let m = parse(line);
    assert_eq!(m["kind"], "picture");
    let mut lists = [BTreeMap::new(), BTreeMap::new()];
    for (l, key) in LISTS.iter().enumerate() {
        for e in m[*key].as_array().unwrap() {
            assert!(e.get("v").is_none(), "{e}");
            assert!(lists[l].insert(e["path"].as_str().unwrap().to_string(), e.to_string()).is_none());
        }
    }
    let procs = m["procs"].as_array().unwrap();
    assert!(procs.iter().all(|e| e.get("v").is_none()), "a proc with v");
    Held { seq: m["seq"].as_u64().unwrap(), fields: fields_of(&m), lists, procs: procs_of(procs) }
}

#[test]
fn e10b_every_answer_of_the_scene_is_the_picture_built_for_its_caller() {
    // Not the series against itself: at each new seq of the scene at 0.1 s
    // (no --unfold, and target unfolded), the whole answer, `v` taken out,
    // is byte for byte the picture `next` builds without --changes at that
    // moment; each entry's `v` is the seq its sent form last changed,
    // worked out here from those pictures alone; and the callers holding
    // the pictures 1, 2, 5 and 20 back apply the changes and get, `v` taken
    // out, the picture `next --after` builds for each of them (every field,
    // their places since their own picture too), `set` in its order.
    let lists: [Vec<String>; 2] = [Vec::new(), vec!["target".to_string()]];
    let mut held: [Vec<Held>; 2] = [Vec::new(), Vec::new()];
    // Per series, per list, per path: the sent form (no `v`) and its v.
    let mut vs: [[BTreeMap<String, (String, u64)>; 2]; 2] = Default::default();
    let (mut fresh, mut applied, mut changed) = ([0usize; 2], [0usize; 2], [0usize; 2]);
    the_scene(0.1, &mut |e, space, t| {
        for (u, unfold) in lists.iter().enumerate() {
            let w = e.watched(space).unwrap();
            let new = !w.series.iter().any(|s| s.key == crate::changes::key(unfold) && s.seq() == Some(w.seq));
            let line = e.changes_line(space, t, unfold, None, None).unwrap();
            if !new {
                continue;
            }
            fresh[u] += 1;
            let today = crate::serve::picture_line(&e.picture_after(space, t, unfold, None).unwrap());
            assert_eq!(without_v(&line), without_v(&today), "{unfold:?} at {t}: the whole answer, v taken out");
            let cur = whole(&line);
            for (list, before) in cur.lists.iter().zip(vs[u].iter_mut()) {
                let mut next = BTreeMap::new();
                for (p, j) in list {
                    let (bare, v) = entry_without_v(j);
                    let v = v.unwrap();
                    let want = match before.get(p) {
                        Some((was, v)) if *was == bare => *v,
                        _ => cur.seq,
                    };
                    assert_eq!(v, want, "{unfold:?} at seq {}: v of {p}", cur.seq);
                    changed[u] += usize::from(v == cur.seq && before.contains_key(p));
                    next.insert(p.clone(), (bare, v));
                }
                *before = next;
            }
            for back in [1, 2, 5, 20] {
                let Some(h) = held[u].len().checked_sub(back).map(|i| &held[u][i]) else { continue };
                let c = e.changes_line(space, t, unfold, Some(h.seq), None).unwrap();
                let mine = crate::serve::picture_line(&e.picture_after(space, t, unfold, Some(h.seq)).unwrap());
                assert_eq!(held_without_v(&apply(h, &c)), held_of_picture(&mine), "{unfold:?} at seq {} after {}", cur.seq, h.seq);
                in_order(&c, &mine);
                applied[u] += 1;
            }
            held[u].push(cur);
        }
    });
    for u in 0..2 {
        assert!(fresh[u] > 100 && applied[u] > 400 && changed[u] > 1_000, "{:?}: {} pictures, {} applied, {} entries changed", lists[u], fresh[u], applied[u], changed[u]);
    }
    eprintln!("scene: {fresh:?} pictures, {applied:?} answers applied against the pictures built for their callers, {changed:?} entries changed in place");
}

// ---------------------------------------------------------------- E10b, item 4

#[test]
fn e10b_a_picture_at_seq_0_goes_out_whole() {
    // serve ticks every record before it answers, so no picture is built
    // at seq 0 today; one that were (a record's first, before its first
    // tick) goes out with every entry, v 0, as the picture next builds
    // without --changes, and the changes after it give seq 1's picture.
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    // A record asked before its seq moved (a replay ticks at every event,
    // so its seq is set back to 0 here, a.rs read in it).
    s.e.watched_mut(0).unwrap().seq = 0;
    let line = s.e.changes_line(0, 50 * NS_PER_MS, &[], None, None).unwrap();
    let today = crate::serve::picture_line(&s.e.picture_after(0, 50 * NS_PER_MS, &[], None).unwrap());
    assert_eq!(without_v(&line), without_v(&today), "{line}");
    let h0 = whole_from(&line, 0);
    assert!(h0.seq == 0 && h0.lists[0].contains_key("src/a.rs") && h0.lists[0].values().all(|j| j.ends_with(r#","v":0}"#)), "{line}");
    s.open(60, &cat, "/w/p/src/b.rs", false);
    let c = s.changes(100, Some(0));
    let m = parse(&c);
    let set: Vec<&str> = m["files"]["set"].as_array().unwrap().iter().map(|e| e["path"].as_str().unwrap()).collect();
    assert!(set.contains(&"src/b.rs") && !set.contains(&"src/a.rs"), "{set:?}");
    assert_eq!(apply(&h0, &c), whole_from(&whole_line(&s.e, 0, &[], Some(0)), 0));
}

// ---------------------------------------------------------------- E10, item 3

/// A changes answer applied to `held` (as `apply`) is `cur`, checked
/// without copying either: the result's entries, in path order (held's
/// not gone nor set, and set's), against cur's; the counts and the digest
/// against cur's own (worked out apart, `digest_of`); every other field;
/// and the procs against `mine`, the caller's own (`procs_for`: their
/// places since its picture). The size of its sets.
pub(crate) fn applies(held: &Held, line: &str, cur: &Held, cur_digest: &str, mine: &[(String, String)]) -> usize {
    let m = parse(line);
    assert_eq!((m["kind"].as_str(), m["after"].as_u64()), (Some("changes"), Some(held.seq)), "{}", &line[..line.len().min(200)]);
    let mut sets = 0;
    for (l, key) in LISTS.iter().enumerate() {
        let c = m[*key].as_object().unwrap_or_else(|| panic!("{key} isn't set and gone"));
        assert_eq!(c.len(), 2, "{key}");
        let gone: std::collections::HashSet<&str> = c["gone"].as_array().unwrap().iter().map(|p| p.as_str().unwrap()).collect();
        assert_eq!(gone.len(), c["gone"].as_array().unwrap().len(), "{key}: a path twice in gone");
        let mut set: BTreeMap<String, String> = BTreeMap::new();
        for e in c["set"].as_array().unwrap() {
            assert!(e["v"].as_u64().unwrap() > held.seq, "{key}: {e} not newer than {}", held.seq);
            assert!(set.insert(e["path"].as_str().unwrap().to_string(), e.to_string()).is_none(), "{key}: {e} twice");
        }
        sets += set.len();
        let mut a = held.lists[l].iter().filter(|(p, _)| !gone.contains(p.as_str()) && !set.contains_key(*p)).peekable();
        let mut b = set.iter().peekable();
        let mut want = cur.lists[l].iter();
        loop {
            let next = match (a.peek(), b.peek()) {
                (None, None) => break,
                (Some(x), Some(y)) if x.0 < y.0 => a.next(),
                (Some(_), None) => a.next(),
                _ => b.next(),
            };
            let (p, j) = next.unwrap();
            assert_eq!(want.next(), Some((p, j)), "{key}: {p} after {} at {}", held.seq, cur.seq);
        }
        assert_eq!(want.next(), None, "{key}: more in the whole picture than in the result, after {} at {}", held.seq, cur.seq);
    }
    // (SHOW-E2) The procs as the caller makes them, places included (the
    // review of SHOW-E2, its finding 7: since its own picture, not cur's).
    let procs = procs_applied(held, &m);
    sets += m["procs"]["set"].as_array().map_or(0, Vec::len);
    assert_eq!(procs, mine, "procs after {} at {}, their places since the caller's picture", held.seq, cur.seq);
    let n = |key: &str| m[key].as_u64();
    assert_eq!((n("files_n"), n("outside_n"), n("procs_n")), (Some(cur.lists[0].len() as u64), Some(cur.lists[1].len() as u64), Some(cur.procs.len() as u64)), "the counts");
    assert_eq!(m["digest"].as_str(), Some(cur_digest), "the digest");
    assert_eq!(fields_of(&m), cur.fields, "after {} at {}", held.seq, cur.seq);
    sets
}

/// Callers of `next --changes`, one at every picture of a series: each
/// keeps the whole picture it got, and at every moment asks the changes
/// after its own; one in the window (the newest, or replaced by the next
/// one in the last 60 s, among the newest 600) applies them and must get
/// the whole picture of
/// that moment exactly (`applies`; the one just before, and the oldest at
/// every tenth moment, its places since its own picture too: `apply`), one
/// out of it must get a whole picture. `all`: every caller asks at every
/// `all`-th moment; at the others only some (the one just before, 2, 5 and
/// 20 back, the oldest in the window), the cost of the big ones aside.
pub(crate) struct Callers {
    pub unfold: Vec<String>,
    pub run: Option<u64>,
    /// (the picture, when it came, ns), oldest first.
    pub held: Vec<(Held, i64)>,
    pub all: usize,
    pub moments: usize,
    /// Changes answers applied, whole pictures to callers out of the window,
    /// the most entries a `set` had.
    pub applied: usize,
    pub old: usize,
    pub most_set: usize,
    /// Every path that left a picture, and how many came back after.
    pub left: std::collections::HashSet<(usize, String)>,
    pub back: usize,
    /// A caller in the window may get a whole picture too (the series let
    /// its tombstones go: changes::TOMBS); counted in `cut`.
    pub lenient: bool,
    pub cut: usize,
    /// Callers in the window answered whole, their changes no smaller.
    pub bigger: usize,
}

impl Callers {
    pub(crate) fn new(unfold: &[&str], all: usize) -> Callers {
        Callers { unfold: unfold.iter().map(|s| s.to_string()).collect(), run: None, held: Vec::new(), all, moments: 0, applied: 0, old: 0, most_set: 0, left: Default::default(), back: 0, lenient: false, cut: 0, bigger: 0 }
    }

    /// Every caller at `now` (the engine's clock) on space `space`.
    pub(crate) fn step(&mut self, e: &mut crate::engine::Engine, space: usize, now: i64) {
        self.moments += 1;
        let cur = whole(&e.changes_line(space, now, &self.unfold, None, self.run).unwrap());
        let dig = digest_of(&cur);
        let n = self.held.len();
        let everyone = self.moments.is_multiple_of(self.all);
        // When each picture stopped being the newest (the next one came;
        // the last one now, if cur is newer): its 60 s count from there.
        let held = &self.held;
        let replaced = |i: usize| held.get(i + 1).map_or(now, |x| x.1);
        let oldest = (0..n).position(|i| replaced(i) >= now - crate::changes::WINDOW_NS).unwrap_or(n);
        for (i, (h, _)) in held.iter().enumerate() {
            let back = n - i;
            let newest = i + 1 == n && h.seq == cur.seq;
            let inside = newest || (replaced(i) >= now - crate::changes::WINDOW_NS && back + usize::from(h.seq != cur.seq) <= crate::changes::WINDOW_PICTURES);
            if !(everyone || [1, 2, 5, 20].contains(&back) || i == oldest || (!inside && i + 1 == oldest)) {
                continue;
            }
            let c = e.changes_line(space, now, &self.unfold, Some(h.seq), self.run).unwrap();
            if inside && self.lenient && c.starts_with(r#"{"comet":1,"kind":"picture""#) {
                assert_eq!(whole(&c).lists, cur.lists);
                self.cut += 1;
                continue;
            }
            if !inside {
                let w = whole(&c);
                assert_eq!(w.lists, cur.lists, "a caller out of the window gets the whole picture");
                self.old += 1;
                continue;
            }
            // In the window: changes, unless they wouldn't be the smaller
            // answer: as many entries set and paths gone (since its picture,
            // one that came and went since too) as the whole picture has
            // entries (the review of E10b, its finding 1). Then whole.
            let cur_n = cur.lists[0].len() + cur.lists[1].len() + cur.procs.len();
            if c.starts_with(r#"{"comet":1,"kind":"picture""#) {
                let v = |json: &String| serde_json::from_str::<Value>(json).unwrap()["v"].as_u64().unwrap();
                let mut set = cur.lists.iter().flat_map(|l| l.values()).filter(|j| v(j) > h.seq).count();
                // (SHOW-E2) A proc changed since, or with places since.
                let mine = whole(&whole_line(e, space, &self.unfold, Some(h.seq)));
                set += mine.procs.iter().map(|(_, j)| serde_json::from_str::<Value>(j).unwrap()).filter(|p| p["v"].as_u64().unwrap() > h.seq || !p["places"].as_array().unwrap().is_empty() || p["skipped"].as_u64() != Some(0)).count();
                let mut gone = 0;
                for l in 0..2 {
                    let since: std::collections::BTreeSet<&String> = held[i..].iter().flat_map(|(x, _)| x.lists[l].keys()).collect();
                    gone += since.iter().filter(|p| !cur.lists[l].contains_key(**p)).count();
                }
                let ids: std::collections::BTreeSet<&String> = held[i..].iter().flat_map(|(x, _)| x.procs.iter().map(|p| &p.0)).collect();
                gone += ids.iter().filter(|id| !cur.procs.iter().any(|p| &p.0 == **id)).count();
                assert!(set + gone >= cur_n, "in the window, answered whole with {set} set and {gone} gone for {cur_n} entries, after {} at {}", h.seq, cur.seq);
                assert_eq!(whole(&c).lists, cur.lists);
                self.bigger += 1;
                continue;
            }
            let m = parse(&c);
            let n = |key: &str, part: &str| m[key][part].as_array().map_or(0, Vec::len);
            let (set, gone) = (n("files", "set") + n("outside", "set") + n("procs", "set"), n("files", "gone") + n("outside", "gone") + n("procs", "gone"));
            assert!(set + gone < cur_n, "changes with {set} set and {gone} gone for {cur_n} entries, after {} at {}", h.seq, cur.seq);
            let mine = procs_for(e, space, &self.unfold, h.seq);
            self.most_set = self.most_set.max(applies(h, &c, &cur, &dig, &mine));
            if back == 1 || (i == oldest && self.moments.is_multiple_of(10)) {
                let w = whole_line(e, space, &self.unfold, Some(h.seq));
                assert_eq!(apply(h, &c), whole(&w), "at {} after {}, its places too", cur.seq, h.seq);
                in_order(&c, &w);
            }
            self.applied += 1;
        }
        if self.held.last().is_none_or(|(h, _)| h.seq != cur.seq) {
            if let Some((last, _)) = self.held.last() {
                for l in 0..2 {
                    for p in last.lists[l].keys().filter(|p| !cur.lists[l].contains_key(*p)) {
                        self.left.insert((l, p.clone()));
                    }
                    self.back += cur.lists[l].keys().filter(|p| !last.lists[l].contains_key(*p) && self.left.contains(&(l, p.to_string()))).count();
                }
            }
            self.held.push((cur, now));
        }
        // Callers long out of the window ask no more (one stays, to be
        // answered whole).
        let edge = now - crate::changes::WINDOW_NS - 5 * crate::time::NS_PER_S;
        let old = (0..self.held.len()).position(|i| self.held.get(i + 1).map_or(now, |x| x.1) >= edge).unwrap_or(self.held.len());
        let cut = old.saturating_sub(1).max(self.held.len().saturating_sub(crate::changes::WINDOW_PICTURES + 2));
        self.held.drain(..cut);
    }
}

#[test]
fn e10_the_digest_is_fnv1a_over_utf16_as_javascript_has_it() {
    // Worked out apart (Python, over the UTF-16 code units): an ASCII
    // path, one with é (one unit) and 😀 (two), and the XOR of all three.
    use crate::changes::digest_part;
    assert_eq!(format!("{:08x}", digest_part("f", "a", 1)), "fa2ffdab");
    assert_eq!(format!("{:08x}", digest_part("o", "~/é😀.txt", 42)), "2e147d99");
    assert_eq!(format!("{:08x}", digest_part("f", "src/main.rs", 123)), "aba12f78");
    assert_eq!(format!("{:08x}", digest_part("f", "a", 1) ^ digest_part("o", "~/é😀.txt", 42) ^ digest_part("f", "src/main.rs", 123)), "7f9aaf4a");
    let h = Held { seq: 1, fields: Vec::new(), lists: [BTreeMap::from([("a".to_string(), r#"{"path":"a","v":1}"#.to_string())]), BTreeMap::new()], procs: Vec::new() };
    assert_eq!(digest_of(&h), "fa2ffdab");
}

fn fixture(name: &str) -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures").join(name)
}

/// The mac scene (tests/fixtures: rift's cargo build) replayed with a
/// picture every `every` seconds, `at_print` at each.
fn the_scene(every: f64, at_print: &mut dyn FnMut(&mut crate::engine::Engine, usize, i64)) -> crate::replay::Run {
    let o = crate::replay::Options {
        events: vec![fixture("mac-scene.jsonl.gz")],
        herdr: fixture("mac-scene.herdr.json"),
        space: None,
        at: Vec::new(),
        every: Some(every),
        files: Some(fixture("rift-acdc3be.files.json")),
        settings: Some(fixture("mac-scene.settings.json")),
        always: None,
        open: None,
        seen: Vec::new(),
        home: None,
        tmp: None,
        uid: None,
        unfold: vec!["target".into()],
        track: Vec::new(),
    };
    crate::replay::run_with(&o, at_print).unwrap()
}

#[test]
fn e10_every_caller_of_the_scene_at_a_tenth_of_a_second_gets_the_whole_picture() {
    // The scene's cargo build (nvim saves, cat reads the fake key, cargo
    // and its rustcs read and write ~3,500 files) with a picture every
    // 0.1 s: every caller at every picture before, in the window (all of
    // them: the scene is 15 s), applies the changes and gets the whole
    // picture of the moment, with no --unfold and with target unfolded
    // (another series of the same record), at every moment.
    let (mut plain, mut open) = (Callers::new(&[], 1), Callers::new(&["target"], 3));
    let mut sizes = (0usize, 0usize);
    let run = the_scene(0.1, &mut |e, space, t| {
        plain.step(e, space, t);
        open.step(e, space, t);
        let w = e.watched(space).unwrap();
        sizes.0 = sizes.0.max(w.series.len());
        sizes.1 = sizes.1.max(plain.held.last().map_or(0, |h| h.0.lists[0].len() + h.0.lists[1].len()));
    });
    assert!(run.pictures.len() > 140, "{} pictures", run.pictures.len());
    for c in [&plain, &open] {
        assert!(c.held.len() > 100 && c.applied > 1_000 && c.old == 0 && !c.left.is_empty(), "{} pictures, {} applied, {} old, {} left", c.held.len(), c.applied, c.old, c.left.len());
    }
    assert_eq!(sizes.0, 2, "one series a --unfold list");
    assert!(sizes.1 > 3_000, "{} entries", sizes.1);
    // The unfolded series lists target's own entries; the plain one folds it.
    let last = |c: &Callers| c.held.last().unwrap().0.lists[0].get("target").cloned().unwrap();
    assert!(last(&plain).contains(r#""folded":true"#) && !last(&open).contains(r#""folded":true"#));
    eprintln!("scene: {} and {} pictures, {} and {} answers applied, the biggest set {} entries", plain.held.len(), open.held.len(), plain.applied, open.applied, plain.most_set);
}

/// Events in their time order fed to `s` as the clock passes them, and at
/// each moment of `steps` (ms) the record kept bounded as serve does, the
/// seq counted, every one of `callers` asked.
fn drive(s: &mut S, events: Vec<(i64, crate::event::Proc, crate::event::What)>, steps: impl Iterator<Item = i64>, callers: &mut [&mut Callers]) {
    let mut it = events.into_iter().peekable();
    for t in steps {
        while it.peek().is_some_and(|e| e.0 <= t) {
            let (ms, p, w) = it.next().unwrap();
            s.at(ms, p, w);
        }
        s.e.maintain(t * NS_PER_MS);
        s.e.tick(t * NS_PER_MS);
        for c in callers.iter_mut() {
            c.step(&mut s.e, 0, t * NS_PER_MS);
        }
    }
}

/// The review of E9's install: an agent writes src/main.rs and cat reads
/// ~/notes.txt, then npm makes 40,000 files in node_modules (git ignores
/// it) from 2 s to 10 s on.
fn the_install() -> (crate::temp::TempDir, S, Vec<(i64, crate::event::Proc, crate::event::What)>) {
    use crate::event::{Node, What};
    use crate::rules_tests::{npm_file, owners, proc, T0};
    let (d, mut s) = crate::rules_tests::walked(&[".gitignore", "src/main.rs", "src/lib.rs"], "/node_modules/\n");
    let agent = family(&mut s, "agent");
    let (shell, c) = (proc(10, 1, "/bin/zsh"), proc(12, 10, "/bin/zsh"));
    s.fork(4, &shell, &c);
    s.exec(5, &c, "/usr/bin/cat", &["cat"]);
    let cat = proc(12, 10, "/usr/bin/cat");
    let npm = owners(&mut s, "npm");
    let mut ev = vec![
        (T0, agent.clone(), What::Open { path: "/w/p/src/lib.rs".into(), write: false, node: Node::File }),
        (T0 + 10, agent, What::Open { path: "/w/p/src/main.rs".into(), write: true, node: Node::File }),
        (T0 + 1_000, cat, What::Open { path: "/Users/o/notes.txt".into(), write: false, node: Node::File }),
        (T0 + 2_000, npm.clone(), What::Create { path: "/w/p/node_modules".into(), node: Node::Folder }),
    ];
    for i in 0..40_000 {
        ev.push((T0 + 2_000 + i as i64 / 5, npm.clone(), What::Create { path: format!("/w/p/{}", npm_file(i)), node: Node::File }));
    }
    (d, s, ev)
}

#[test]
fn e10_every_caller_of_the_reviews_40000_file_install_gets_the_whole_picture() {
    // npm's 40,000 files pass through the 4,000 the picture sends (the
    // newest kept, each circle's newest whatever the cap): at every 0.1 s
    // the callers before (every one at every 20th moment) apply the
    // changes and get the whole picture; what a series keeps stays bounded.
    use crate::rules_tests::T0;
    let (_d, mut s, ev) = the_install();
    let mut c = Callers::new(&[], 20);
    let mut most = (0, 0, 0, 0);
    let steps: Vec<i64> = (1..=120).map(|k| T0 + k * 100).chain([T0 + 60_000, T0 + 61_000]).collect();
    let mut it = ev.into_iter().peekable();
    for t in steps {
        let mut now: Vec<_> = Vec::new();
        while it.peek().is_some_and(|e| e.0 <= t) {
            now.push(it.next().unwrap());
        }
        drive(&mut s, now, [t].into_iter(), &mut [&mut c]);
        let k = s.e.watched(0).unwrap().series[0].kept();
        if k.3 > most.3 {
            most = k;
        }
    }
    // (E10c: a caller whose changes would be no smaller, most of the 4,000
    // sent new since its picture, gets the whole picture: `bigger`.)
    assert!(c.applied + c.bigger > 500 && c.applied > 200 && c.most_set >= 3_000 && c.left.len() >= 36_000, "{} applied, {} whole, the biggest set {}, {} left", c.applied, c.bigger, c.most_set, c.left.len());
    let p = &c.held.last().unwrap().0;
    assert!(p.lists[0]["src/main.rs"].contains(r#""did":"write""#), "the agent's newest stays");
    eprintln!("install: {} applied, {} whole (no smaller), the biggest set {}; a series kept at most {} entries ({} tombstones), {} pictures, ~{} KB", c.applied, c.bigger, c.most_set, most.0, most.1, most.2, most.3 / 1024);
    assert!(most.0 < 60_000 && most.3 < 32 << 20, "{most:?}");
}

#[test]
fn e10_every_caller_of_a_mass_delete_gets_the_whole_picture() {
    // rm -rf of 5,000 touched files (E9's mass delete), in gen/ folded (41
    // left) and shown open (none left): crossed out their 10 s within the
    // 4,000, then gone; the callers at every 0.1 s get the whole picture.
    use crate::event::{Node, What};
    use crate::rules_tests::T0;
    for keep in [41, 0] {
        let mut s = listed(&["src/a.rs"]);
        let rm = family(&mut s, "rm");
        let mut ev = vec![(T0, rm.clone(), What::Open { path: "/Users/o/.ssh/config".into(), write: false, node: Node::File })];
        for i in 0..5_000 + keep {
            ev.push((T0 + 10 + i as i64 / 10, rm.clone(), What::Create { path: format!("/w/p/gen/f{i:04}.js"), node: Node::File }));
        }
        for i in 0..5_000 {
            ev.push((T0 + 1_000 + i / 10, rm.clone(), What::Unlink { path: format!("/w/p/gen/f{i:04}.js"), node: Node::File }));
        }
        ev.sort_by_key(|e| e.0);
        let mut c = Callers::new(&[], 10);
        drive(&mut s, ev, (1..=135).map(|k| T0 + k * 100), &mut [&mut c]);
        let last = &c.held.last().unwrap().0;
        // (E10c: once the 5,000 left, a caller holding them gets the whole
        // picture of the 41 or none, smaller than their `gone`: `bigger`.)
        assert!(c.applied + c.bigger > 500 && c.bigger > 0 && c.left.len() >= 4_000 && last.lists[0].keys().all(|p| !p.starts_with("gen/f0")), "{keep}: {} applied, {} whole, {} left", c.applied, c.bigger, c.left.len());
    }
}

#[test]
fn e10_every_caller_gets_the_whole_picture_as_the_budget_cuts_and_restores_entries() {
    // 4,500 files made in gen/ (folded): the oldest 500 past the 4,000 cut
    // (not sent: gone from the picture); the newest 1,000 deleted at 3 s,
    // crossed out first in the 4,000 for 10 s; then gone, the room they
    // leave restores the oldest 500. Every caller at every 0.1 s gets the
    // whole picture, through the cut, the deletes and the restoring.
    use crate::event::{Node, What};
    use crate::rules_tests::T0;
    let mut s = listed(&["src/a.rs"]);
    let gen = family(&mut s, "gen");
    let mut ev = Vec::new();
    for i in 0..4_500 {
        ev.push((T0 + 10 + i as i64 / 5, gen.clone(), What::Create { path: format!("/w/p/gen/f{i:04}.js"), node: Node::File }));
    }
    for i in 3_500..4_500 {
        ev.push((T0 + 3_000, gen.clone(), What::Unlink { path: format!("/w/p/gen/f{i:04}.js"), node: Node::File }));
    }
    let mut c = Callers::new(&[], 10);
    let mut cut = None;
    let mut s2 = Vec::new();
    drive(&mut s, ev, (1..=150).map(|k| T0 + k * 100), &mut [&mut c]);
    for (h, _) in &c.held {
        let has = h.lists[0].contains_key("gen/f0000.js");
        s2.push(has);
        if !has && cut.is_none() {
            cut = Some(h.seq);
        }
    }
    assert!(cut.is_some() && s2.last() == Some(&true), "f0000 cut, then restored: {s2:?}");
    assert!(c.back >= 500 && c.applied > 300, "{} came back, {} applied", c.back, c.applied);
}

#[test]
fn e10_a_series_keeps_at_most_its_tombstones_and_answers_whole_before_them() {
    // 90,000 files made in node_modules in 18 s, each through the 4,000
    // the picture sends and out (a tombstone each, for the window): past
    // changes::TOMBS the oldest go with the pictures before them, whose
    // callers get a whole picture; every other caller still applies.
    use crate::event::{Node, What};
    use crate::rules_tests::{npm_file, owners, T0};
    let (_d, mut s) = crate::rules_tests::walked(&[".gitignore", "src/a.rs"], "/node_modules/\n");
    let npm = owners(&mut s, "npm");
    let mut ev = vec![(T0, npm.clone(), What::Create { path: "/w/p/node_modules".into(), node: Node::Folder })];
    for i in 0..90_000 {
        ev.push((T0 + 1_000 + i as i64 / 5, npm.clone(), What::Create { path: format!("/w/p/{}", npm_file(i)), node: Node::File }));
    }
    let mut c = Callers::new(&[], 1_000);
    c.lenient = true;
    let mut most = 0;
    let mut it = ev.into_iter().peekable();
    for k in 1..=200 {
        let t = T0 + k * 100;
        let mut now = Vec::new();
        while it.peek().is_some_and(|e| e.0 <= t) {
            now.push(it.next().unwrap());
        }
        drive(&mut s, now, [t].into_iter(), &mut [&mut c]);
        most = most.max(s.e.watched(0).unwrap().series[0].kept().1);
    }
    assert!(most <= crate::changes::TOMBS && most > crate::changes::TOMBS - 1_000, "{most} tombstones at most");
    assert!(c.cut > 0 && c.applied > 300, "{} answered whole for their tombstones, {} applied", c.cut, c.applied);
}

#[test]
fn e10_every_caller_gets_the_whole_picture_as_the_35_minute_window_passes() {
    // Touches 35 minutes old leave: a.rs (shown open) stays, untouched; the
    // file in target/ (folded) and ~/notes.txt go; README.md, read by the
    // owner's cat every 0.1 s, moves the seq. Every caller of the last
    // pictures before the edge gets the whole picture across it.
    use crate::event::{Node, What};
    use crate::rules_tests::{owners, T0};
    let files = [".gitignore", "src/a.rs", "README.md", "target/x/a.o", "target/x/b.o"];
    let (_d, mut s) = crate::rules_tests::walked(&files, "/target/\n");
    let cat = family(&mut s, "cat");
    let me = owners(&mut s, "less");
    let window = crate::picture::ROW_LIFE_AND_HISTORY_NS / NS_PER_MS;
    let mut ev = vec![
        (T0, cat.clone(), What::Open { path: "/w/p/src/a.rs".into(), write: false, node: Node::File }),
        (T0 + 1, cat.clone(), What::Open { path: "/w/p/target/x/a.o".into(), write: false, node: Node::File }),
        (T0 + 2, cat, What::Open { path: "/Users/o/notes.txt".into(), write: false, node: Node::File }),
    ];
    // (and one 62 s past the edge: see the end)
    let steps: Vec<i64> = (-20..=20).map(|k| T0 + window + k * 100).chain([T0 + window + 62_000]).collect();
    for &t in &steps {
        ev.push((t - 50, me.clone(), What::Open { path: "/w/p/README.md".into(), write: false, node: Node::File }));
    }
    let mut c = Callers::new(&[], 1);
    // Until the edge the caller asks every 20 s, as a monitor waits (one
    // that stops asking has its series let go: E10b). (E10d) Its first
    // picture comes 30 s after the reads: until then cat's last30 moves on
    // each second, a seq each, and the quiet spell starts there.
    let quiet = (1..=103).map(|k| T0 + 30_100 + k * 20_000);
    drive(&mut s, ev, [T0 + 30_100].into_iter().chain(quiet).chain(steps), &mut [&mut c]);
    let first = &c.held.iter().find(|(h, _)| h.lists[0]["README.md"].contains("did")).unwrap().0;
    let last = &c.held.last().unwrap().0;
    assert!(first.lists[0]["src/a.rs"].contains(r#""did":"read""#) && first.lists[0].contains_key("target/x/a.o") && first.lists[1].contains_key("~/notes.txt"));
    assert!(!last.lists[0]["src/a.rs"].contains("did") && !last.lists[0].contains_key("target/x/a.o") && last.lists[1].is_empty(), "{:?}", last.lists);
    // The picture of T0 + 30.1 s was the newest for 35 minutes: a base for
    // 60 s after the edge's first picture replaced it, so its caller applied
    // the changes across the edge with the others (E10b); 62 s on it and the
    // 39 replaced before the last 60 s get a whole picture.
    assert!(c.applied > 500 && c.old == 40, "{} applied, {} whole", c.applied, c.old);
}

#[test]
fn e10_an_old_seq_gets_a_whole_picture_by_time_and_by_count() {
    // A picture every 0.1 s for 75 s: a caller whose picture is over 60 s
    // old gets a whole picture, one under it the changes. Then 20 pictures
    // a second (the seq counted at once, as a close does): past the newest
    // 600 a whole picture though under 60 s.
    use crate::event::{Node, What};
    use crate::rules_tests::T0;
    // (E10c: 900 files no one touches beside them, so the changes, two
    // reads and the files made and deleted since, stay the smaller answer.)
    let mut files: Vec<String> = vec!["src/a.rs".into(), "src/b.rs".into()];
    files.extend((0..900).map(|i| format!("lib/d{:02}/f{:02}.rs", i / 30, i % 30)));
    let mut s = listed(&files.iter().map(String::as_str).collect::<Vec<_>>());
    let cat = family(&mut s, "cat");
    let read = |ms: i64, k: i64| (ms, cat.clone(), What::Open { path: format!("/w/p/src/{}.rs", if k % 2 == 0 { "a" } else { "b" }), write: false, node: Node::File });
    let mut c = Callers::new(&[], 50);
    let steps: Vec<i64> = (1..=750).map(|k| T0 + k * 100).collect();
    let mut ev: Vec<_> = steps.iter().enumerate().map(|(k, &t)| read(t - 10, k as i64)).collect();
    // A file made and deleted every 0.3 s: crossed out its 10 s, then gone
    // (a tombstone), so the window's oldest picture always needs some.
    for (k, &t) in steps.iter().enumerate().filter(|(k, _)| k % 3 == 0) {
        ev.push((t - 30, cat.clone(), What::Create { path: format!("/w/p/tmp{k}.txt"), node: Node::File }));
        ev.push((t - 20, cat.clone(), What::Unlink { path: format!("/w/p/tmp{k}.txt"), node: Node::File }));
    }
    ev.sort_by_key(|e| e.0);
    drive(&mut s, ev, steps.into_iter(), &mut [&mut c]);
    assert!(c.old > 0 && c.applied > 1_000, "{} whole, {} applied", c.old, c.applied);
    let base = c.held.iter().find(|(_, at)| *at >= (T0 + 75_000 - 59_000) * NS_PER_MS).unwrap().0.seq;
    let (first, at) = &c.held[0];
    assert!(*at < (T0 + 75_000 - 60_000) * NS_PER_MS, "the oldest kept is over 60 s old");
    let old = first.seq;
    assert_eq!(parse(&s.changes(T0 + 75_000, Some(base)))["kind"], "changes");
    assert_eq!(parse(&s.changes(T0 + 75_000, Some(old)))["kind"], "picture");
    // By count: 700 pictures 50 ms apart.
    let mut seqs = Vec::new();
    for k in 0..700 {
        let t = T0 + 80_000 + k * 50;
        s.at(t, cat.clone(), What::Open { path: format!("/w/p/src/{}.rs", if k % 2 == 0 { "a" } else { "b" }), write: k % 3 == 0, node: Node::File });
        s.e.count_now(0, t * NS_PER_MS);
        seqs.push(whole(&s.e.changes_line(0, t * NS_PER_MS, &[], None, None).unwrap()).seq);
    }
    let now = (T0 + 80_000 + 699 * 50) * NS_PER_MS;
    let kind = |s: &mut S, b: u64| parse(&s.e.changes_line(0, now, &[], Some(b), None).unwrap())["kind"].as_str().unwrap().to_string();
    assert_eq!((kind(&mut s, seqs[100]), kind(&mut s, seqs[99])), ("changes".to_string(), "picture".to_string()), "the newest 600 only");
    assert_eq!(seqs.windows(2).filter(|w| w[1] == w[0] + 1).count(), 699, "a picture a seq");
}

#[test]
fn e10_a_record_begun_again_answers_its_old_callers_whole() {
    // serve's runs: a record closed and begun again numbers its pictures
    // from 1 under another run. A caller with the old record's picture (its
    // seq one the new record has pictured too) gets a whole picture, by its
    // run; one naming no run gets one too.
    use crate::rules_tests::T0;
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    s.e.run = Some(1_000);
    let l = crate::listing::Listing::walk(std::path::Path::new("/nonexistent-e10")).unwrap_or_else(|_| crate::listing::Listing::empty());
    s.e.unwatch(0);
    s.e.watch(0, l, T0 * NS_PER_MS);
    let cat = family(&mut s, "cat");
    let run1 = s.e.watched(0).unwrap().run;
    s.open(T0 + 10, &cat, "/w/p/src/a.rs", false);
    let ask = |s: &mut S, ms: i64, after: Option<u64>, run: Option<u64>| -> String {
        s.e.maintain(ms * NS_PER_MS);
        s.e.tick(ms * NS_PER_MS);
        s.e.changes_line(0, ms * NS_PER_MS, &[], after, run).unwrap()
    };
    let old = whole(&ask(&mut s, T0 + 100, None, run1));
    assert_eq!(parse(&ask(&mut s, T0 + 150, Some(old.seq), run1))["kind"], "changes");
    // Begun again: another run, numbered from 1.
    s.e.close(0);
    s.e.watch(0, crate::listing::Listing::empty(), (T0 + 200) * NS_PER_MS);
    let run2 = s.e.watched(0).unwrap().run;
    assert_ne!(run1, run2);
    s.open(T0 + 210, &cat, "/w/p/src/b.rs", false);
    let mut fresh = whole(&ask(&mut s, T0 + 300, None, run2));
    for k in 4..40 {
        if fresh.seq >= old.seq {
            break;
        }
        s.open(T0 + k * 100 + 10, &cat, "/w/p/src/a.rs", k % 2 == 0);
        fresh = whole(&ask(&mut s, T0 + k * 100 + 50, None, run2));
    }
    assert_eq!(fresh.seq, old.seq, "the new record pictured the old one's seq too");
    for (run, what) in [(run1, "the old run"), (None, "no run")] {
        let a = ask(&mut s, T0 + 5_000, Some(old.seq), run);
        assert_eq!(parse(&a)["kind"], "picture", "{what}");
    }
    assert_eq!(parse(&ask(&mut s, T0 + 5_000, Some(fresh.seq), run2))["kind"], "changes");
}

#[test]
fn e10_two_callers_at_different_seqs_both_get_the_whole_picture() {
    // The scene with a monitor asking every 0.1 s and a docked pane every
    // 0.7 s, each holding only the picture it last got (as the mod does):
    // every answer, applied to what each holds, is that caller's whole
    // picture of the moment, its places since its own picture included.
    let (mut a, mut b): (Option<Held>, Option<Held>) = (None, None);
    let (mut k, mut n) = (0, [0usize; 2]);
    the_scene(0.1, &mut |e, space, t| {
        k += 1;
        for (i, (h, every)) in [(&mut a, 1), (&mut b, 7)].into_iter().enumerate() {
            if k % every != 0 {
                continue;
            }
            let after = h.as_ref().map(|x| x.seq);
            let line = e.changes_line(space, t, &[], after, None).unwrap();
            let want = whole(&whole_line(e, space, &[], after));
            let got = match h.as_ref() {
                Some(x) if line.starts_with(r#"{"comet":1,"kind":"changes""#) => apply(x, &line),
                _ => whole(&line),
            };
            assert_eq!(got, want, "caller {i} at {t}");
            n[i] += usize::from(after.is_some() && line.contains(r#""kind":"changes""#));
            *h = Some(got);
        }
    });
    assert!(n[0] > 140 && n[1] > 18, "{n:?} changes answers");
}

#[test]
#[ignore]
fn e10_cost_of_an_answer() {
    // Bytes and serve's cost per answer, whole against changes, at the
    // scene's busiest second and at 40,000 files (the review's install, 9.5
    // s in, after its picture of 0.1 s before), best of 3 runs:
    // cargo test --release --lib -- --ignored e10_cost_of_an_answer --nocapture
    let ms = |t: std::time::Instant| t.elapsed().as_secs_f64() * 1000.0;
    // The scene: per moment (ns), the changes answer after the picture
    // before: (bytes changes, bytes whole, first ask ms, again ms, whole ms,
    // today's picture and line ms, today's bytes).
    let mut best: std::collections::BTreeMap<i64, [f64; 7]> = Default::default();
    for _ in 0..3 {
        let mut prev: Option<u64> = None;
        the_scene(0.1, &mut |e, space, t| {
            let t0 = std::time::Instant::now();
            let c = e.changes_line(space, t, &[], prev, None).unwrap();
            let first = ms(t0);
            let t1 = std::time::Instant::now();
            let _ = e.changes_line(space, t, &[], prev, None).unwrap();
            let again = ms(t1);
            let t2 = std::time::Instant::now();
            let w = whole_line(e, space, &[], prev);
            let wms = ms(t2);
            let t3 = std::time::Instant::now();
            let old = crate::serve::picture_line(&e.picture_after(space, t, &[], prev).unwrap());
            let oms = ms(t3);
            let x = best.entry(t).or_insert([f64::MAX; 7]);
            let v = [c.len() as f64, w.len() as f64, first, again, wms, oms, old.len() as f64];
            for i in 0..7 {
                x[i] = if i < 2 || i == 6 { v[i] } else { x[i].min(v[i]) };
            }
            prev = Some(parse(&c)["seq"].as_u64().unwrap());
        });
    }
    // The busiest second: the ten moments whose changes answers are biggest together.
    let all: Vec<(i64, [f64; 7])> = best.into_iter().collect();
    let (at, sum) = (0..all.len().saturating_sub(10)).map(|i| (i, all[i..i + 10].iter().map(|x| x.1[0]).sum::<f64>())).max_by(|a, b| a.1.total_cmp(&b.1)).unwrap();
    let sec = &all[at..at + 10];
    let mean = |i: usize| sec.iter().map(|x| x.1[i]).sum::<f64>() / 10.0;
    let max = |i: usize| sec.iter().map(|x| x.1[i]).fold(0.0, f64::max);
    eprintln!("scene, busiest second ({} KB of changes in it): changes {:.0} KB a picture (most {:.0}), whole {:.0} KB (today's {:.0} KB); serve per answer: first ask at a seq {:.2} ms (most {:.2}: build, register, line), a changes answer again {:.2} ms, a whole one {:.2} ms, today's picture and line {:.2} ms", sum as i64 / 1024, mean(0) / 1024.0, max(0) / 1024.0, mean(1) / 1024.0, mean(6) / 1024.0, mean(2), max(2), mean(3), mean(4), mean(5));
    // 40,000 files.
    use crate::rules_tests::T0;
    let mut out = [f64::MAX; 5];
    let mut bytes = (0, 0, 0);
    for _ in 0..3 {
        let (_d, mut s, ev) = the_install();
        let (before, after): (Vec<_>, Vec<_>) = ev.into_iter().partition(|e| e.0 <= T0 + 9_400);
        drive(&mut s, before, [T0 + 9_400].into_iter(), &mut []);
        let p = whole(&s.e.changes_line(0, (T0 + 9_400) * NS_PER_MS, &[], None, None).unwrap()).seq;
        drive(&mut s, after.into_iter().filter(|e| e.0 <= T0 + 9_500).collect(), [T0 + 9_500].into_iter(), &mut []);
        let now = (T0 + 9_500) * NS_PER_MS;
        let t0 = std::time::Instant::now();
        let c = s.e.changes_line(0, now, &[], Some(p), None).unwrap();
        out[0] = out[0].min(ms(t0));
        let t1 = std::time::Instant::now();
        let _ = s.e.changes_line(0, now, &[], Some(p), None).unwrap();
        out[1] = out[1].min(ms(t1));
        let t2 = std::time::Instant::now();
        let w = whole_line(&s.e, 0, &[], Some(p));
        out[2] = out[2].min(ms(t2));
        let t3 = std::time::Instant::now();
        let old = crate::serve::picture_line(&s.e.picture_after(0, now, &[], Some(p)).unwrap());
        out[3] = out[3].min(ms(t3));
        bytes = (c.len(), w.len(), old.len());
    }
    eprintln!("40,000 files (9.5 s in, after the picture 0.1 s before): changes {} KB, whole {} KB (today's {} KB); serve: first ask at the seq {:.2} ms, a changes answer again {:.2} ms, a whole one {:.2} ms, today's picture and line {:.2} ms", bytes.0 / 1024, bytes.1 / 1024, bytes.2 / 1024, out[0], out[1], out[2], out[3]);
}

#[test]
fn e10_an_unfold_list_is_one_series_in_any_order_and_a_changed_one_gets_a_whole_picture() {
    // `--unfold b --unfold a/` and `--unfold a --unfold b` are one list: one
    // series, one picture a seq. A monitor whose list changed since its
    // picture gets a whole picture (no series built its picture for the new
    // list), even once another caller has that list at a later seq.
    let files = [".gitignore", "src/a.rs", "a/x/1", "a/x/2", "b/y/1"];
    let (_d, mut s) = crate::rules_tests::walked(&files, "/a/\n/b/\n");
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    s.e.tick(100 * NS_PER_MS);
    let sensitive = crate::settings::Places::new(&s.e.settings.sensitive, &s.e.home, &s.e.tmp);
    let both: Vec<String> = vec!["a".into(), "b".into()];
    for w in &mut s.e.watched {
        w.unfold_now(&both, &sensitive, 100 * NS_PER_MS);
    }
    let ask = |s: &mut S, ms: i64, unfold: &[&str], after: Option<u64>| -> String {
        s.e.tick(ms * NS_PER_MS);
        let u: Vec<String> = unfold.iter().map(|x| x.to_string()).collect();
        s.e.changes_line(0, ms * NS_PER_MS, &u, after, None).unwrap()
    };
    let one = whole(&ask(&mut s, 200, &["b", "a/"], None));
    let two = whole(&ask(&mut s, 210, &["a", "b", "a"], None));
    assert_eq!(one, two);
    assert_eq!(s.e.watched(0).unwrap().series.len(), 1);
    assert!(one.lists[0].contains_key("a/x") && one.lists[0].contains_key("b/y"), "{:?}", one.lists[0].keys());
    // A plain caller's picture at that seq; then a caller with "a" asks at
    // the next seq; the plain one turns to "a": a whole picture.
    let plain = whole(&ask(&mut s, 220, &[], None));
    s.open(300, &cat, "/w/p/src/a.rs", true);
    let _ = whole(&ask(&mut s, 400, &["a"], None));
    assert_eq!(parse(&ask(&mut s, 410, &["a"], Some(plain.seq)))["kind"], "picture", "the plain caller's picture wasn't built for [a]");
    assert_eq!(parse(&ask(&mut s, 420, &[], Some(plain.seq)))["kind"], "changes");
}

// ---------------------------------------------------------------- E10c

/// A field of what a caller holds beside its entries.
fn head(h: &Held, key: &str) -> Value {
    field(h, key).unwrap_or_else(|| panic!("no {key}"))
}

/// The circle named `name` in what a caller holds.
fn held_circle(h: &Held, name: &str) -> Value {
    let procs = head(h, "procs");
    procs.as_array().unwrap().iter().find(|c| c["name"] == name).unwrap_or_else(|| panic!("no circle {name} in {procs}")).clone()
}

/// A quiet space's caller: cat read src/a.rs and ~/.ssh/id_ed25519 (an
/// alert), the caller holds the picture of 30 s on (E10d: until then cat's
/// last30 moves on each second, a seq each), and 20 s later nothing changed
/// (the same seq, nothing set). (E10d) So the tests after it run 30 s later
/// than E10c's did.
fn quiet() -> (S, Held, crate::event::Proc) {
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    s.open(11, &cat, "/Users/o/.ssh/id_ed25519", false);
    let h0 = whole(&s.changes(30_100, None));
    let q = parse(&s.changes(50_100, Some(h0.seq)));
    assert_eq!((q["kind"].as_str(), q["seq"].as_u64(), q["files"]["set"].as_array().map(Vec::len)), (Some("changes"), Some(h0.seq), Some(0)), "quiet");
    (s, h0, cat)
}

/// `next --changes` for space `space` at `ms`, as serve asks (its upkeep,
/// then its tick, then the answer).
fn ask_space(s: &mut S, space: usize, ms: i64, after: Option<u64>) -> String {
    s.e.maintain(ms * NS_PER_MS);
    s.e.tick(ms * NS_PER_MS);
    s.e.changes_line(space, ms * NS_PER_MS, &[], after, None).unwrap()
}

/// After a change at `ms` to what space `space`'s pictures carry beside
/// their entries: the next tick (serve's next step, a tenth of a second
/// at most) counts a new seq, so a caller waiting after `h`'s seq is
/// answered at once (serve answers it when the seq moves); its answer is
/// changes with no entry set or gone, and applied gives the whole picture
/// of now; a caller holding `h` that asks 15 s later, at that seq, gets the
/// same answer, byte for byte. The picture held after.
fn head_changed(s: &mut S, space: usize, h: &Held, ms: i64) -> Held {
    s.e.tick(ms * NS_PER_MS);
    assert_eq!(s.e.watched(space).unwrap().seq, h.seq + 1, "a new seq at the tick after the change ({ms} ms)");
    let c = ask_space(s, space, ms, Some(h.seq));
    let m = parse(&c);
    assert_eq!((m["kind"].as_str(), m["seq"].as_u64(), m["after"].as_u64()), (Some("changes"), Some(h.seq + 1), Some(h.seq)), "{}", &c[..c.len().min(300)]);
    for key in LISTS {
        assert_eq!(m[key], serde_json::json!({"set": [], "gone": []}), "{key}: only what's beside the entries changed");
    }
    let held = apply(h, &c);
    let _ = ask_space(s, space, ms, None);
    assert_eq!(held, whole(&whole_line(&s.e, space, &[], Some(h.seq))), "applied: the whole picture");
    assert_eq!(ask_space(s, space, ms + 15_000, Some(h.seq)), c, "a later caller at that seq");
    held
}

#[test]
fn e10c_always_and_open_turned_on_and_off_in_a_quiet_space_count_a_new_seq() {
    // (MD's question 1) A quiet space's monitors hold its newest picture,
    // built once for its seq: always.json naming it, then not, and its
    // monitor opened and closed by `open`/`close`, each count a new seq at
    // the next tick, their answer the new `space` and nothing else. Another
    // space's always or open changes nothing its pictures carry: no seq (it
    // counted one in every record before, always.json read again).
    use crate::settings::Always;
    let (mut s, h0, _) = quiet();
    s.e.set_always(Always { spaces: vec!["sp1".into()] });
    let h1 = head_changed(&mut s, 0, &h0, 51_000);
    assert_eq!(head(&h1, "space")["always"], true);
    s.e.set_always(Always { spaces: vec!["sp1".into(), "sp2".into()] });
    s.e.set_opened("sp2", true);
    s.e.tick(67_000 * NS_PER_MS);
    assert_eq!(s.e.watched(0).unwrap().seq, h1.seq, "another space's always and open: no seq");
    s.e.set_opened("sp1", true);
    let h2 = head_changed(&mut s, 0, &h1, 68_000);
    assert_eq!((head(&h2, "space")["always"].as_bool(), head(&h2, "space")["open"].as_bool()), (Some(true), Some(true)));
    s.e.set_always(Always { spaces: vec!["sp2".into()] });
    let h3 = head_changed(&mut s, 0, &h2, 84_000);
    assert_eq!(head(&h3, "space")["always"], false);
    // Closed, the callers waiting on it answered at once (serve's
    // answer_closed): counted in the same tenth of a second.
    s.e.set_opened("sp1", false);
    s.e.count_now(0, 100_000 * NS_PER_MS);
    assert_eq!(s.e.watched(0).unwrap().seq, h3.seq + 1, "close: a seq at once");
    let c = s.e.changes_line(0, 100_000 * NS_PER_MS, &[], Some(h3.seq), None).unwrap();
    assert_eq!(head(&apply(&h3, &c), "space")["open"], false);
}

#[test]
fn e10c_an_alert_seen_and_alerts_cut_to_their_cap_count_a_new_seq() {
    // The owner looked (`seen`): unseen 0 at once. And 205 alerts more (the
    // owner looking before each read): a picture asked before the upkeep
    // has them all; the upkeep keeps the newest ALERTS_CAP, which its
    // pictures carry: a new seq (before: none until the next event).
    let (mut s, h0, cat) = quiet();
    assert_eq!((head(&h0, "unseen"), head(&h0, "alerts").as_array().map(Vec::len)), (serde_json::json!(1), Some(1)));
    s.e.seen(0, 51_000 * NS_PER_MS);
    let h1 = head_changed(&mut s, 0, &h0, 51_000);
    assert_eq!((head(&h1, "unseen"), head(&h1, "alerts").as_array().map(Vec::len)), (serde_json::json!(0), Some(1)));
    let cap = crate::space::ALERTS_CAP;
    for i in 0..(cap as i64 + 5) {
        s.e.seen(0, (70_000 + i * 10) * NS_PER_MS);
        s.open(70_001 + i * 10, &cat, "/Users/o/.ssh/id_ed25519", false);
    }
    // Asked as serve asks, its tick, then the answer, before an upkeep:
    // (E10d) 30 s after the reads (to 72.04 s), when cat's last30 stopped
    // moving on (with no upkeep since; serve's, every 10 s, would have cut
    // the alerts by then).
    s.e.tick(103_000 * NS_PER_MS);
    let h2 = whole(&s.e.changes_line(0, 103_000 * NS_PER_MS, &[], None, None).unwrap());
    assert_eq!((head(&h2, "alerts").as_array().map(Vec::len), head(&h2, "unseen")), (Some(cap + 6), serde_json::json!(1)));
    s.e.maintain(104_000 * NS_PER_MS);
    let h3 = head_changed(&mut s, 0, &h2, 104_000);
    let alerts = head(&h3, "alerts");
    assert_eq!((alerts.as_array().map(Vec::len), head(&h3, "unseen")), (Some(cap), serde_json::json!(1)));
    assert_eq!(alerts[cap - 1]["at"], 70_001 + (cap as i64 + 4) * 10, "the newest kept");
}

#[test]
fn e10c_a_processs_tab_renamed_counts_a_new_seq_wherever_its_terminal_is() {
    // cat's terminal t1: its tab renamed, then its agent: each counts a new
    // seq (the circle's tab and agent, the space's agents). The owner's t2,
    // none of whose processes touched a file, starts an agent, then closes:
    // the space's agents change both times. t1 moved to another space
    // (sp9): sp1's agents lose it, and its pictures still show cat in it,
    // so a rename there counts in sp1 too (before: only t1's own space
    // counted). The space renamed counts. A terminal of sp9 none of sp1's
    // processes is in, added and renamed: nothing sp1's pictures carry
    // changed, no seq.
    use crate::herdr::{Space, Terminal};
    let (mut s, h0, _) = quiet();
    let mut h = crate::rules_tests::herdr();
    h.terminals[0].tab = Some("work".into());
    s.e.apply_herdr(h.clone());
    let h1 = head_changed(&mut s, 0, &h0, 51_000);
    assert_eq!((held_circle(&h1, "cat")["tab"].as_str(), held_circle(&h1, "cat")["agent"].as_str()), (Some("work"), Some("kiro")));
    h.terminals[0].agent = Some("claude".into());
    s.e.apply_herdr(h.clone());
    let h2 = head_changed(&mut s, 0, &h1, 52_000);
    assert_eq!((held_circle(&h2, "cat")["agent"].as_str(), head(&h2, "space")["agents"].clone()), (Some("claude"), serde_json::json!(["claude"])));
    h.terminals[1].agent = Some("codex".into());
    s.e.apply_herdr(h.clone());
    let h3 = head_changed(&mut s, 0, &h2, 52_500);
    assert_eq!(head(&h3, "space")["agents"], serde_json::json!(["claude", "codex"]), "t2's agent");
    h.terminals.remove(1);
    s.e.apply_herdr(h.clone());
    let h4 = head_changed(&mut s, 0, &h3, 52_700);
    assert_eq!(head(&h4, "space")["agents"], serde_json::json!(["claude"]), "t2 closed");
    h.spaces.push(Space { id: "sp9".into(), name: "q".into(), folder: "/w/q".into(), key: "/w/q".into(), first: None, cwd: None, active: false, local: true, gone: false });
    h.terminals[0].space = Some(1);
    s.e.apply_herdr(h.clone());
    let h5 = head_changed(&mut s, 0, &h4, 53_000);
    assert_eq!(head(&h5, "space")["agents"], serde_json::json!([]), "t1 is sp9's now");
    h.terminals[0].tab = Some("elsewhere".into());
    s.e.apply_herdr(h.clone());
    let h6 = head_changed(&mut s, 0, &h5, 54_000);
    assert_eq!(held_circle(&h6, "cat")["tab"], "elsewhere");
    h.spaces[0].name = "p2".into();
    s.e.apply_herdr(h.clone());
    let h7 = head_changed(&mut s, 0, &h6, 55_000);
    assert_eq!(head(&h7, "space")["name"], "p2");
    h.terminals.push(Terminal { address: "t9".into(), shell: 90, foreground: None, space: Some(1), tab: Some("x".into()), agent: None, program: None, created_ms: 9, gone: false });
    s.e.apply_herdr(h.clone());
    s.e.tick(56_000 * NS_PER_MS);
    h.terminals[1].tab = Some("y".into());
    s.e.apply_herdr(h);
    s.e.tick(57_000 * NS_PER_MS);
    assert_eq!(s.e.watched(0).unwrap().seq, h7.seq, "a terminal none of its processes is in: no seq");
}

#[test]
fn e10c_whole_macs_process_tab_renamed_counts_a_new_seq() {
    // Whole Mac (space 1) shows the processes of the terminals it tracks,
    // which are other spaces' (t1 is sp1's): t1's tab renamed changes Whole
    // Mac's picture (cat's tab) as much as sp1's, a new seq in both
    // (before: in sp1's alone). t1 no longer tracked, Whole Mac keeps cat
    // as it was (its tab then): renamed again, no seq in Whole Mac.
    use crate::engine::{Config, Engine};
    use crate::settings::{Always, Platform, Settings};
    let mut h = crate::rules_tests::herdr();
    h.add_mac();
    let mut e = Engine::new(Config { settings: Settings::defaults(Platform::Mac), always: Always::default(), herdr: h.clone(), platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(crate::rules_tests::UID) });
    let mut l = crate::listing::Listing::empty();
    l.ensure("src/a.rs", false, true);
    e.watch(0, l, 0);
    e.watch(1, crate::listing::Listing::empty(), 0);
    e.set_tracked(vec!["t1".into()]);
    let mut s = S::with(e);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    // (E10d) Asked from 30 s after the read on (cat's last30 moves on until
    // then, a seq each second, in both records), so 30 s later than E10c.
    let m0 = whole(&ask_space(&mut s, 1, 30_100, None));
    assert_eq!(held_circle(&m0, "cat")["tab"], "1");
    let p0 = whole(&ask_space(&mut s, 0, 30_100, None));
    let q = parse(&ask_space(&mut s, 1, 50_100, Some(m0.seq)));
    assert_eq!((q["kind"].as_str(), q["seq"].as_u64()), (Some("changes"), Some(m0.seq)), "quiet");
    h.terminals[0].tab = Some("work".into());
    s.e.apply_herdr(h.clone());
    let m1 = head_changed(&mut s, 1, &m0, 51_000);
    assert_eq!(held_circle(&m1, "cat")["tab"], "work");
    assert_eq!(s.e.watched(0).unwrap().seq, p0.seq + 1, "sp1's too");
    s.e.set_tracked(Vec::new());
    s.e.tick(52_000 * NS_PER_MS);
    let m2 = whole(&ask_space(&mut s, 1, 52_000, None));
    h.terminals[0].tab = Some("later".into());
    s.e.apply_herdr(h);
    s.e.tick(53_000 * NS_PER_MS);
    assert_eq!(s.e.watched(1).unwrap().seq, m2.seq, "kept as it was: no seq");
    assert_eq!(held_circle(&whole(&ask_space(&mut s, 1, 54_000, None)), "cat")["tab"], "work");
}

#[test]
fn e10c_missed_events_count_a_new_seq() {
    // The watcher dropped 3 events (serve and replay add them to the
    // engine's `missed` as the next line comes, which may change nothing
    // else): its pictures' `missed` changed, a new seq at once (before: at
    // the next seq, minutes away in a quiet space). A monitor opened later
    // counts from there.
    let (mut s, h0, _) = quiet();
    assert_eq!(head(&h0, "missed"), 0);
    s.e.missed += 3;
    let h1 = head_changed(&mut s, 0, &h0, 51_000);
    assert_eq!(head(&h1, "missed"), 3);
    s.e.missed += 2;
    let h2 = head_changed(&mut s, 0, &h1, 52_000);
    assert_eq!(head(&h2, "missed"), 5);
    s.e.open(0, 53_000 * NS_PER_MS);
    let h3 = head_changed(&mut s, 0, &h2, 53_000);
    assert_eq!(head(&h3, "missed"), 0);
    s.e.tick(54_000 * NS_PER_MS);
    assert_eq!(s.e.watched(0).unwrap().seq, h3.seq, "nothing new: no seq");
}

// ------------------------------------- E10c: the review of E10b, findings 1-4

/// A picture of seq `seq` sending `files` and `outside` (each a path, or
/// `path:N` for one whose sent form differs by its `last`, N), its other
/// fields a real one's.
fn made(seq: u64, files: &[&str], outside: &[&str]) -> crate::picture::Picture {
    let s = listed(&["x"]);
    let mut p = s.e.picture(0, 100 * NS_PER_MS, &[]).unwrap();
    let entry = |f: &&str| {
        let (path, last) = f.split_once(':').map_or((*f, None), |(p, n)| (p, Some(n.parse::<i64>().unwrap())));
        crate::picture::Entry { path: path.into(), last, ..Default::default() }
    };
    p.seq = seq;
    p.files = files.iter().map(entry).collect();
    p.outside = outside.iter().map(entry).collect();
    p
}

/// A series that registered these pictures (files, outside), seqs 1, 2, ...
fn series_of(pictures: &[(&[&str], &[&str])]) -> crate::changes::Series {
    let mut s = crate::changes::Series::new(Vec::new(), 0);
    for (i, (f, o)) in pictures.iter().enumerate() {
        s.register(made(i as u64 + 1, f, o), Vec::new(), (1_000 + i as i64) * NS_PER_MS);
    }
    s
}

/// A changes answer's `set` paths and `gone` paths, files then outside.
fn set_and_gone(line: &str) -> (Vec<String>, Vec<String>) {
    let m = parse(line);
    let paths = |part: &str| -> Vec<String> {
        LISTS.iter().flat_map(|k| m[*k][part].as_array().unwrap().iter().map(|e| e.as_str().map_or_else(|| e["path"].as_str().unwrap().to_string(), str::to_string))).collect()
    };
    (paths("set"), paths("gone"))
}

#[test]
fn e10c_changes_go_whole_exactly_when_they_would_be_no_smaller() {
    // (The review of E10b, its finding 1.) The caller at picture 1 gets
    // changes only while `set` and `gone` together are fewer than the
    // whole picture's entries, counted in both lists, a path that came and
    // went since in `gone` too: as many, a whole picture; one fewer,
    // changes.
    let now = 2_000 * NS_PER_MS;
    // 2 set (x, y) + 3 gone (d, e, f) = 5 entries: whole.
    let s = series_of(&[(&["a", "b", "c", "d", "e", "f"], &[]), (&["a", "b", "c", "x", "y"], &[])]);
    assert_eq!(s.base(Some(1), now), None, "as many as the whole picture's entries");
    assert_eq!(s.base(Some(2), now), Some(2), "the newest itself: nothing set or gone");
    // 2 set + 2 gone = 4 of 5: changes.
    let s = series_of(&[(&["a", "b", "c", "d", "e"], &[]), (&["a", "b", "c", "x", "y"], &[])]);
    assert_eq!(s.base(Some(1), now), Some(1), "one fewer");
    assert_eq!(set_and_gone(&s.line(Some(1), 1)), (vec!["x".into(), "y".into()], vec!["d".into(), "e".into()]));
    // c changed in place counts in set: 2 set (c, x) + 2 gone (d, e) = 4 of 4.
    let s = series_of(&[(&["a", "b", "c", "d", "e"], &[]), (&["a", "b", "c:1", "x"], &[])]);
    assert_eq!(s.base(Some(1), now), None, "a changed entry is set");
    // Outside counts too: 1 set (o2) + 2 gone (e, o1) = 3 of 4 entries, then of 3.
    let s = series_of(&[(&["a", "b", "e"], &["o1"]), (&["a", "b"], &["o2", "o3:1"])]);
    assert_eq!(s.base(Some(1), now), None, "2 set (o2, o3) and 2 gone (e, o1): 4 of 4");
    let s = series_of(&[(&["a", "b", "e"], &["o1", "o3"]), (&["a", "b"], &["o2", "o3"])]);
    assert_eq!(s.base(Some(1), now), Some(1), "1 set (o2) and 2 gone (e, o1): 3 of 4");
    // z and w came and went since picture 1 (in gone, as the contract
    // allows): 0 set + 2 gone = 2 of 2.
    let s = series_of(&[(&["a", "b"], &[]), (&["a", "b", "z", "w"], &[]), (&["a", "b"], &[])]);
    assert_eq!(s.base(Some(1), now), None, "came and went: in gone");
    assert_eq!(s.base(Some(2), now), None, "2 gone of 2");
    let s = series_of(&[(&["a", "b", "c"], &[]), (&["a", "b", "c", "z", "w"], &[]), (&["a", "b", "c"], &[])]);
    assert_eq!(set_and_gone(&s.line(s.base(Some(1), now), 1)), (vec![], vec!["z".into(), "w".into()]), "2 gone of 3: changes");
    // d left, came back and left again since picture 1 (a lock file made
    // and deleted at every command): once in gone and once in the count:
    // 0 set + 2 gone (d, e) = 2 of 3, changes.
    let s = series_of(&[(&["a", "b", "c", "d", "e"], &[]), (&["a", "b", "c", "e"], &[]), (&["a", "b", "c", "d", "e"], &[]), (&["a", "b", "c"], &[])]);
    assert_eq!(s.base(Some(1), now), Some(1), "d counted once");
    assert_eq!(set_and_gone(&s.line(Some(1), 1)), (vec![], vec!["d".into(), "e".into()]), "d listed once");
}

#[test]
fn e10c_after_a_quiet_spell_past_the_35_minute_window_a_caller_gets_the_whole_picture() {
    // (The review of E10b, its finding 1.) cat read src/a.rs and 100
    // outside files; a caller holds that picture. 61 s on, src/b.rs read:
    // changes (b.rs set). Then 36 quiet minutes, the caller asking every
    // 60 s as a monitor does: the next seq (src/c.rs read) finds the 100
    // aged out of the 35-minute window, so its changes (100 gone, the reads
    // aged out set) would outweigh the whole picture (src and its three
    // files): whole (before: changes, 100 paths in gone). The caller of
    // that picture gets changes again.
    let mut s = listed(&["src/a.rs", "src/b.rs", "src/c.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    for i in 0..100 {
        s.open(11 + i, &cat, &format!("/Users/o/data/f{i:03}"), false);
    }
    let h0 = whole(&s.changes(200, None));
    assert!(h0.lists[1].len() >= 100, "{:?}", h0.lists[1].keys().take(3).collect::<Vec<_>>());
    s.open(61_100, &cat, "/w/p/src/b.rs", false);
    let c1 = s.changes(61_200, Some(h0.seq));
    assert_eq!(set_and_gone(&c1), (vec!["src/b.rs".to_string()], vec![]), "61 s on");
    let h1 = apply(&h0, &c1);
    // (E10d) b.rs's read moves cat's last30 on each second for 30 s, a seq
    // each: the caller holds the picture after them, nothing else in it new.
    let c1q = s.changes(92_200, Some(h1.seq));
    assert_eq!(set_and_gone(&c1q), (Vec::<String>::new(), Vec::<String>::new()), "92 s on");
    let h1 = apply(&h1, &c1q);
    let mut t = 92_200;
    while t < 61_200 + 36 * 60_000 {
        t += 60_000;
        let q = parse(&s.changes(t, Some(h1.seq)));
        assert_eq!((q["kind"].as_str(), q["seq"].as_u64()), (Some("changes"), Some(h1.seq)), "quiet at {t} ms");
    }
    s.open(t + 10, &cat, "/w/p/src/c.rs", false);
    let c2 = s.changes(t + 100, Some(h1.seq));
    assert_eq!(parse(&c2)["kind"], "picture", "36 quiet minutes on: {} bytes", c2.len());
    let h2 = whole(&c2);
    assert!(h2.lists[1].is_empty() && h2.lists[0].len() <= 4, "{:?}", h2.lists);
    assert_eq!(h2, s.whole_for(t + 100, Some(h1.seq)));
    s.open(t + 200, &cat, "/w/p/src/a.rs", true);
    let c3 = s.changes(t + 300, Some(h2.seq));
    assert_eq!(set_and_gone(&c3), (vec!["src/a.rs".to_string()], vec![]));
    assert_eq!(apply(&h2, &c3), s.whole_for(t + 300, Some(h2.seq)));
}

#[test]
fn e10c_a_caller_whose_unfold_list_changed_at_an_unchanged_seq_gets_a_whole_picture() {
    // (The review of E10b, its finding 2.) A plain caller holds the
    // record's newest picture (target folded) and, the seq unchanged, asks
    // with --unfold target: that series builds the seq in this very call, a
    // picture no caller had, so the answer is a whole picture (before:
    // changes against it, the counts and digest the target picture's),
    // its places since the caller's picture as for any caller. Asked again
    // with target, it holds that picture now: changes, nothing set.
    let files = [".gitignore", "src/a.rs", "target/x/a.o", "target/x/b.o"];
    let (_d, mut s) = crate::rules_tests::walked(&files, "/target/\n");
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    s.open(12, &cat, "/w/p/target/x/a.o", false);
    let plain = whole(&s.changes(100, None));
    assert!(plain.lists[0]["target"].contains(r#""folded":true"#), "{}", plain.lists[0]["target"]);
    let target: Vec<String> = vec!["target".into()];
    let sensitive = crate::settings::Places::new(&s.e.settings.sensitive, &s.e.home, &s.e.tmp);
    for w in &mut s.e.watched {
        w.unfold_now(&target, &sensitive, 100 * NS_PER_MS);
    }
    let ask = |s: &mut S, ms: i64, unfold: &[String], after: Option<u64>| -> String {
        s.e.tick(ms * NS_PER_MS);
        s.e.changes_line(0, ms * NS_PER_MS, unfold, after, None).unwrap()
    };
    // (unfold_now listed target's own entries: the record's seq moves on;
    // the plain caller takes that picture first.)
    let plain = whole(&ask(&mut s, 200, &[], None));
    let a = ask(&mut s, 210, &target, Some(plain.seq));
    assert_eq!(parse(&a)["seq"].as_u64(), Some(plain.seq), "the seq unchanged");
    let opened = whole(&a);
    assert!(!opened.lists[0]["target"].contains(r#""folded":true"#) && opened.lists[0].contains_key("target/x"), "{:?}", opened.lists[0].keys().collect::<Vec<_>>());
    assert_eq!(held_circle(&opened, "cat")["places"], serde_json::json!([]), "places since the caller's picture");
    let b = ask(&mut s, 220, &target, Some(plain.seq));
    assert_eq!(set_and_gone(&b), (vec![], vec![]));
    assert_eq!(apply(&opened, &b), whole(&whole_line(&s.e, 0, &target, Some(plain.seq))));
}

#[test]
fn e10c_a_quiet_space_keeps_only_what_its_newest_needs_and_gives_back_a_bursts_room() {
    // (The review of E10b, its finding 3.) 3,000 files made in gen/, then
    // deleted (crossed out their 10 s, then gone: tombstones), a picture
    // every 0.1 s; then quiet, the caller asking every 20 s and serve's
    // upkeep before each answer. Once the pictures before the newest were
    // replaced over 60 s ago, the series keeps the newest alone: one
    // picture, no tombstone (before: the window's pictures and the 3,000
    // tombstones until the next picture), and its maps and deques give
    // back the burst's room (before: kept). The newest stays a base.
    use crate::event::{Node, What};
    use crate::rules_tests::T0;
    let mut s = listed(&["src/a.rs"]);
    let rm = family(&mut s, "rm");
    let mut ev = Vec::new();
    for i in 0..3_000 {
        ev.push((T0 + 10 + i as i64 / 10, rm.clone(), What::Create { path: format!("/w/p/gen/f{i:04}.js"), node: Node::File }));
        ev.push((T0 + 1_000 + i as i64 / 10, rm.clone(), What::Unlink { path: format!("/w/p/gen/f{i:04}.js"), node: Node::File }));
    }
    ev.sort_by_key(|e| e.0);
    let mut c = Callers::new(&[], 10);
    drive(&mut s, ev, (1..=135).map(|k| T0 + k * 100), &mut [&mut c]);
    let series = |s: &S| -> ((usize, usize, usize, usize), usize) {
        let x = &s.e.watched(0).unwrap().series[0];
        (x.kept(), x.slots())
    };
    let (peak, room) = series(&s);
    assert!(peak.1 >= 3_000 && room >= 6_000, "the burst: {peak:?}, {room} slots");
    // (E10d) rm's last30 moves on until 30 s after its last touch: the
    // first ask after the burst gets one more seq (applied: the caller
    // follows), and the quiet spell runs from there, so five asks.
    let mut newest = c.held.last().unwrap().0.clone();
    let mut t = T0 + 13_500;
    for _ in 0..5 {
        t += 20_000;
        let a = s.changes(t, Some(newest.seq));
        assert_eq!(parse(&a)["kind"], "changes", "the newest stays a base");
        newest = apply(&newest, &a);
    }
    let (kept, slots) = series(&s);
    assert_eq!((kept.1, kept.2), (0, 1), "the newest alone 80 s after it came: {kept:?}");
    assert!(kept.0 < 10 && slots < 200, "{kept:?}, {slots} slots (the burst's {room})");
    assert_eq!(parse(&s.changes(t, Some(c.held[0].0.seq)))["kind"], "picture");
}

#[test]
fn e10c_a_picture_with_a_path_twice_starts_its_series_again() {
    // (The review of E10b, its finding 4: register's branch for a path
    // twice in one list, which no picture has today.) Picture 2 sends a
    // twice: no caller could map it, so it's answered whole, every entry
    // with v 2 and its digest over all three; it is no base, nor is any
    // picture before it. The series starts again from picture 3 (every v
    // 3); a caller of picture 3 gets changes from picture 4 on.
    let now = 2_000 * NS_PER_MS;
    let mut s = series_of(&[(&["a", "b"], &["o"]), (&["a", "b", "a:1"], &["o"])]);
    assert_eq!((s.base(Some(1), now), s.base(Some(2), now)), (None, None));
    let w2 = s.line(None, 1);
    let m = parse(&w2);
    let vs: Vec<(String, u64)> = m["files"].as_array().unwrap().iter().chain(m["outside"].as_array().unwrap()).map(|e| (e["path"].as_str().unwrap().to_string(), e["v"].as_u64().unwrap())).collect();
    assert_eq!(vs, [("a".to_string(), 2), ("b".to_string(), 2), ("a".to_string(), 2), ("o".to_string(), 2)]);
    s.register(made(3, &["a", "b"], &["o"]), Vec::new(), now);
    assert_eq!((s.base(Some(1), now), s.base(Some(2), now), s.base(Some(3), now)), (None, None, Some(3)));
    let h3 = whole(&s.line(None, 2));
    assert!(h3.lists.iter().flat_map(|l| l.values()).all(|e| e.ends_with(r#""v":3}"#)), "{:?}", h3.lists);
    s.register(made(4, &["a", "b", "c"], &[]), Vec::new(), now);
    let c4 = s.line(s.base(Some(3), now), 3);
    assert_eq!(set_and_gone(&c4), (vec!["c".to_string()], vec!["o".to_string()]));
    assert_eq!(apply(&h3, &c4), whole(&s.line(None, 3)));
}

#[test]
#[ignore]
fn e10c_cost_of_a_tick() {
    // What a tick costs with nothing new, now that it looks at what each
    // record's pictures carry (Engine::look): at every print of the scene
    // (the most of them), and 9.5 s into the install, 1,000 ticks within
    // one tenth of a second, best of 3:
    // cargo test --release --lib -- --ignored e10c_cost_of_a_tick --nocapture
    let per = |e: &mut crate::engine::Engine, t: i64| -> f64 {
        let t0 = std::time::Instant::now();
        for k in 0..1_000 {
            e.tick(t + k);
        }
        t0.elapsed().as_secs_f64() * 1e6 / 1_000.0
    };
    let (mut scene, mut circles) = (f64::MAX, 0);
    for _ in 0..3 {
        let mut most: f64 = 0.0;
        the_scene(0.5, &mut |e, space, t| {
            most = most.max(per(e, t));
            circles = circles.max(e.watched(space).unwrap().circles.len());
        });
        scene = scene.min(most);
    }
    use crate::rules_tests::T0;
    let mut install = f64::MAX;
    for _ in 0..3 {
        let (_d, mut s, ev) = the_install();
        drive(&mut s, ev.into_iter().filter(|e| e.0 <= T0 + 9_500).collect(), [T0 + 9_500].into_iter(), &mut []);
        install = install.min(per(&mut s.e, (T0 + 9_500) * NS_PER_MS));
    }
    eprintln!("a tick with nothing new: the scene at most {scene:.2} us ({circles} circles at most), the install 9.5 s in {install:.2} us");
}

// ------------------------------------- E10d: the review of E10c, findings 1-3

/// serve's step for a `--changes` caller waiting on space 0 after `h`'s
/// seq, at `ms`: the tick, then, if the seq moved, its answer (serve
/// answers it then), checked as head_changed checks one: changes that,
/// applied, give the whole picture of now. The picture held after and the
/// answer, or None (still waiting).
fn answered(s: &mut S, h: &Held, ms: i64) -> Option<(Held, serde_json::Map<String, Value>)> {
    s.e.tick(ms * NS_PER_MS);
    if s.e.watched(0).unwrap().seq == h.seq {
        return None;
    }
    let c = s.e.changes_line(0, ms * NS_PER_MS, &[], Some(h.seq), None).unwrap();
    let held = apply(h, &c);
    assert_eq!(held, whole(&whole_line(&s.e, 0, &[], Some(h.seq))), "applied at {ms} ms: the whole picture");
    Some((held, parse(&c)))
}

/// A space where cat read src/a.rs at 10 ms, as a caller holds it 40 s on,
/// when nothing it shows moves with time any more (E10d: the read's
/// seconds in `last30` until 30 s on).
fn read_long_ago() -> (S, Held) {
    let mut s = listed(&["src/a.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    let h = whole(&s.changes(40_000, None));
    (s, h)
}

#[test]
fn e10d_missed_growing_at_every_tick_counts_a_seq_at_most_once_a_second() {
    // (The review of E10c, its finding 1) The watcher drops events only
    // while the engine has fallen behind, and then `missed` grows at every
    // tick (every 0.1 s in serve): one more each tick for 5 s here. A
    // change of it alone counts a seq at most once a second: the first at
    // the next tick, then one a second, the newest a second after the one
    // before (the ⚠ chip within 0.1 s, then within 1 s), and nothing after.
    // A waiting --changes caller is answered each time. Before: a seq at
    // every tick (50 in 5 s), each a picture built for each monitor.
    let (mut s, mut h) = read_long_ago();
    assert_eq!(head(&h, "missed"), 0);
    let mut moved = Vec::new();
    for k in 1..=80 {
        let ms = 40_000 + k * 100;
        if k <= 50 {
            s.e.missed += 1;
        }
        if let Some((n, _)) = answered(&mut s, &h, ms) {
            moved.push((ms, head(&n, "missed").as_u64().unwrap()));
            h = n;
        }
    }
    assert_eq!(moved, [(40_100, 1), (41_100, 11), (42_100, 21), (43_100, 31), (44_100, 41), (45_100, 50)]);
    // Once more, after a quiet spell: at once.
    s.e.missed += 4;
    let (h, _) = answered(&mut s, &h, 60_000).expect("missed again: a seq at once");
    assert_eq!(head(&h, "missed"), 54);
    // The monitor opened half a second on: its pictures say 0 from there,
    // and that 0 isn't counted again a second on.
    s.e.open(0, 60_500 * NS_PER_MS);
    let (h, _) = answered(&mut s, &h, 60_500).expect("opened: a seq");
    assert_eq!(head(&h, "missed"), 0);
    assert!(answered(&mut s, &h, 61_600).is_none(), "nothing new a second on");
}

#[test]
fn e10d_closed_terminals_cost_a_tick_no_more() {
    // (The review of E10c, its finding 2) Herdr's terminals never leave its
    // list (a closed one is marked gone; its index stays for its processes'
    // family), and the look hashed every terminal of the space at every
    // tick, closed ones too: 302 us with 5,000 closed in the review's
    // probe. A closed terminal changes no more, so the look skips it: with
    // 5,000 closed, a tick with nothing new costs a few us at most (the
    // quickest of 200). Opening and closing still count a seq (the
    // terminals leave the set), and one coming back is looked at again.
    use crate::herdr::Terminal;
    use std::time::Instant;
    let (mut s, _) = read_long_ago();
    let quickest = |s: &mut S, from: i64| -> f64 {
        let mut best = f64::MAX;
        for k in 0..200 {
            let t0 = Instant::now();
            s.e.tick((from + k * 100) * NS_PER_MS);
            best = best.min(t0.elapsed().as_secs_f64() * 1e6);
        }
        best
    };
    let seq = |s: &S| s.e.watched(0).unwrap().seq;
    // Herdr read again, nothing new: no seq (at a tick in a slot of its
    // own, so a change would count there).
    let s0 = seq(&s);
    s.e.apply_herdr(crate::rules_tests::herdr());
    s.e.tick(40_200 * NS_PER_MS);
    assert_eq!(seq(&s), s0, "Herdr as it was");
    let none = quickest(&mut s, 40_300);
    let mut h = crate::rules_tests::herdr();
    let open = h.terminals.clone();
    let term = |i: i32, agent: Option<&str>| Terminal { address: format!("c{i}"), shell: 1_000 + i, foreground: None, space: Some(0), tab: Some("1".into()), agent: agent.map(str::to_string), program: None, created_ms: 10 + i as i64, gone: false };
    h.terminals.extend((0..5_000).map(|i| term(i, None)));
    s.e.apply_herdr(h.clone());
    let s0 = seq(&s);
    s.e.tick(61_000 * NS_PER_MS);
    assert_eq!(seq(&s), s0 + 1, "5,000 terminals opened in the space");
    h.terminals = open;
    s.e.apply_herdr(h.clone());
    s.e.tick(62_000 * NS_PER_MS);
    assert_eq!(seq(&s), s0 + 2, "and closed: they left the space's terminals");
    let closed = quickest(&mut s, 62_100);
    assert_eq!(seq(&s), s0 + 2, "nothing new");
    assert!(closed < 5.0, "a tick with 5,000 closed terminals: {closed:.2} us (with none: {none:.2} us)");
    h.terminals.push(term(7, Some("codex")));
    s.e.apply_herdr(h);
    s.e.tick(83_000 * NS_PER_MS);
    assert_eq!(seq(&s), s0 + 3, "c7 back, running an agent");
    assert!(s.pic(83_000)["space"]["agents"].as_array().unwrap().iter().any(|a| a == "codex"));
}

#[test]
fn e10d_a_process_that_read_40_files_then_went_quiet_shows_its_last30_empty_31_s_on() {
    // (The review of E10c, its finding 3) cat reads 40 files in 2 s (20 in
    // its second 0, 20 in second 1), then nothing. Its last30, the reads in
    // each of the last 30 seconds, moves on with time alone, so it counts a
    // seq at each second while a touch is in it: the waiting caller is
    // answered each second, its buckets one further on and nothing else new
    // (no entry set or gone), until 31 s on, when they're empty; then
    // nothing more. Before: the caller held the 2 s picture (all 40 reads
    // in its last 2 seconds, "busiest" ranking cat first) until the next
    // change, none here.
    let files: Vec<String> = (0..40).map(|i| format!("src/f{i:02}.rs")).collect();
    let mut s = listed(&files.iter().map(String::as_str).collect::<Vec<_>>());
    let cat = family(&mut s, "cat");
    for (i, f) in files.iter().enumerate() {
        s.open(10 + i as i64 * 50, &cat, &format!("/w/p/{f}"), false);
    }
    let reads = |h: &Held| -> Vec<u64> { held_circle(h, "cat")["last30"]["read"].as_array().unwrap().iter().map(|n| n.as_u64().unwrap()).collect() };
    // At second k the reads of second s sit in bucket 29 - (k - s).
    let want = |k: i64| -> Vec<u64> { (0..30i64).map(|b| 20 * [0i64, 1].iter().filter(|&&s| 29 - (k - s) == b).count() as u64).collect() };
    let mut h = whole(&s.changes(2_000, None));
    assert_eq!(reads(&h), want(2));
    let mut moved = Vec::new();
    for k in 1..=600 {
        let ms = 2_000 + k * 100;
        if let Some((n, m)) = answered(&mut s, &h, ms) {
            assert_eq!(reads(&n), want(ms / 1_000), "at {ms} ms");
            for key in LISTS {
                assert_eq!(m[key], serde_json::json!({"set": [], "gone": []}), "{key} at {ms} ms");
            }
            moved.push(ms);
            h = n;
        }
    }
    assert_eq!(moved, (3..=31).map(|k| k * 1_000).collect::<Vec<i64>>(), "a seq each second, the last at 31 s");
    assert!(reads(&h).iter().all(|&n| n == 0), "{:?}", reads(&h));
}

#[test]
fn e10d_a_circles_count_drops_5_s_after_its_process_ends() {
    // (The review of E10c, its finding 3) A circle's count is its programs
    // running or ended in the last 5 s (KEEP_NS). Two cats of Kiro's share
    // a circle; one ends at 40 s, the other at 42 s. The count drops to 1
    // just past 45 s and to 0 just past 47 s (the circle stays: its boxes
    // name it), each a seq with the waiting caller answered at serve's next
    // tick, 0.1 s on; nothing more after. Before: it stayed 2 until the
    // next change, none here.
    use crate::rules_tests::proc;
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    let cat = family(&mut s, "cat");
    let cat2 = proc(12, 10, "/bin/zsh");
    s.fork(4, &proc(10, 1, "/bin/zsh"), &cat2);
    s.exec(5, &cat2, "/usr/bin/cat", &["cat"]);
    let cat2 = proc(12, 10, "/usr/bin/cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    s.open(11, &cat2, "/w/p/src/b.rs", false);
    let circle = |h: &Held| {
        let c = held_circle(h, "cat");
        (c["count"].as_u64().unwrap(), c["running"].as_bool().unwrap())
    };
    let mut h = whole(&s.changes(39_000, None));
    assert_eq!(circle(&h), (2, true));
    let mut moved = Vec::new();
    for k in 1..=210 {
        let ms = 39_000 + k * 100;
        match ms {
            40_000 => s.exit(ms, &cat2),
            42_000 => s.exit(ms, &cat),
            _ => {}
        }
        if let Some((n, _)) = answered(&mut s, &h, ms) {
            moved.push((ms, circle(&n)));
            h = n;
        }
    }
    assert_eq!(moved, [(40_000, (2, true)), (42_000, (2, false)), (45_100, (1, false)), (47_100, (0, false))]);
}

#[test]
fn e10d_live_time_alone_counts_after_a_close_and_on_a_wall_clock_stepped_back() {
    // Live (serve), the seq counts on the wall clock. cat reads a.rs at 10 h
    // and the monitor closes 50 ms on (serve's answer_closed counts it at
    // once, count_now): cat's last30 moves on a second later all the same.
    // Then the clock steps back an hour (an NTP correction): that next
    // second was worked out on the old clock, an hour on now, so the step
    // counts a seq at once. Nothing comes a second on, on the new clock
    // (E10e; E10d had a seq there): the read at 10 h is an hour ahead of
    // it, so last30 is empty before that second and after it, and the seq
    // would change nothing (the review of E10d, its finding 1: one each
    // second for the hour and 30 s). And the events missed, counted last
    // at 10 h, count at once when they change after the step (else they'd
    // wait the hour).
    let mut e = crate::rules_tests::engine();
    e.live = true;
    let mut s = S::with(e);
    let cat = family(&mut s, "cat");
    let seq = |s: &S| s.e.watched[0].seq;
    let hour = 3_600_000;
    let t = 10 * hour;
    s.e.tick((t - 100) * NS_PER_MS);
    s.open(t, &cat, "/w/p/src/a.rs", false);
    s.e.missed += 1;
    s.e.count_now(0, (t + 50) * NS_PER_MS);
    let a = seq(&s);
    s.e.tick((t + 900) * NS_PER_MS);
    assert_eq!(seq(&s), a, "nothing new within the second");
    s.e.tick((t + 1_000) * NS_PER_MS);
    assert_eq!(seq(&s), a + 1, "last30 a second on, after a close");
    s.e.tick((t - hour) * NS_PER_MS);
    assert_eq!(seq(&s), a + 2, "the clock stepped back: at once");
    s.e.tick((t - hour + 900) * NS_PER_MS);
    assert_eq!(seq(&s), a + 2);
    s.e.tick((t - hour + 1_000) * NS_PER_MS);
    assert_eq!(seq(&s), a + 2, "a second on, on the new clock: nothing new");
    s.e.missed += 1;
    s.e.tick((t - hour + 1_100) * NS_PER_MS);
    assert_eq!(seq(&s), a + 3, "missed after the step: at once");
}

#[test]
#[ignore]
fn e10d_cost_of_a_tick_with_closed_terminals() {
    // A tick with nothing new with N of the space's terminals closed (the
    // review of E10c, its finding 2: 0.31 / 61.6 / 302 us for 0 / 1,000 /
    // 5,000 before), 1,000 ticks within one tenth of a second, best of 3:
    // cargo test --release --lib -- --ignored e10d_cost_of_a_tick --nocapture
    use crate::herdr::Terminal;
    let mut out = Vec::new();
    for n in [0, 1_000, 5_000] {
        let mut best = f64::MAX;
        for _ in 0..3 {
            let (mut s, _) = read_long_ago();
            let mut h = crate::rules_tests::herdr();
            let open = h.terminals.clone();
            h.terminals.extend((0..n).map(|i| Terminal { address: format!("c{i}"), shell: 1_000 + i, foreground: None, space: Some(0), tab: Some("1".into()), agent: None, program: None, created_ms: 10 + i as i64, gone: false }));
            s.e.apply_herdr(h.clone());
            h.terminals = open;
            s.e.apply_herdr(h);
            s.e.tick(41_000 * NS_PER_MS);
            let t0 = std::time::Instant::now();
            for k in 0..1_000 {
                s.e.tick(42_000 * NS_PER_MS + k);
            }
            best = best.min(t0.elapsed().as_secs_f64() * 1e6 / 1_000.0);
        }
        out.push(format!("{n} closed: {best:.2} us"));
    }
    eprintln!("a tick with nothing new: {}", out.join(", "));
}

// -------------------------------------------- E10e: the review of E10d, finding 1

/// What a caller holds but its seq and time: the same after an answer, a
/// seq that changed nothing.
fn shown(h: &Held) -> Held {
    let mut h = h.clone();
    h.seq = 0;
    h.fields.retain(|f| f.0 != "seq" && f.0 != "at");
    h
}

/// An answer to a waiting caller: when (ms), whether it shows anything new
/// (else a seq that changed nothing), cat's last30 reads.
type Answer = (i64, bool, Vec<u64>);

/// cat's last30 reads in a picture held.
fn cat_reads(h: &Held) -> Vec<u64> {
    held_circle(h, "cat")["last30"]["read"].as_array().unwrap().iter().map(|n| n.as_u64().unwrap()).collect()
}

const TEN_H: i64 = 10 * 3_600_000;

/// Live (serve's wall clock), cat reads src/a.rs at 10 h and a caller
/// holds the picture of 10 h + 0.1 s. At 10 h + 0.5 s the wall clock steps
/// back `back` ms (an NTP correction), and serve's step (`answered`: the
/// tick, then the waiting caller's answer) runs every 0.1 s on the new
/// clock for `secs` s from the step's own tick. `late` (ms, on the old
/// clock): a read of src/b.rs stamped before the step that is taken after
/// the step's first tick (the merger holds the newest lines up to 50 ms,
/// merge.rs). The space, the picture held and cat, to go on, and the
/// answers on the new clock.
fn stepped_back(back: i64, secs: i64, late: Option<i64>) -> (S, Held, crate::event::Proc, Vec<Answer>) {
    stepped_back_with(back, secs, None, false, |s, cat, k, _| {
        if let (1, Some(at)) = (k, late) {
            s.open(at, cat, "/w/p/src/b.rs", false);
        }
    })
}

/// `stepped_back`, with cat's read of src/b.rs at `early` (ms, on the old
/// clock, before its read at 10 h), cat ending 50 ms after its read at 10 h
/// if `ends` (its seconds then its circle's past, no running process's
/// part), and `each(s, cat, k, ms)`: what comes before serve's step k on
/// the new clock, at `ms` (taken before that step's tick; E10f).
fn stepped_back_with(back: i64, secs: i64, early: Option<i64>, ends: bool, mut each: impl FnMut(&mut S, &crate::event::Proc, i64, i64)) -> (S, Held, crate::event::Proc, Vec<Answer>) {
    let mut e = crate::rules_tests::engine();
    e.live = true;
    let mut s = S::with(e);
    let cat = family(&mut s, "cat");
    if let Some(at) = early {
        s.open(at, &cat, "/w/p/src/b.rs", false);
    }
    s.e.tick((TEN_H - 100) * NS_PER_MS);
    s.open(TEN_H, &cat, "/w/p/src/a.rs", false);
    if ends {
        s.exit(TEN_H + 50, &cat);
    }
    // (No upkeep: live, it would end the shells that went silent and whose
    // pids aren't running here, a count due 5 s on, as the machine has them.)
    s.e.tick((TEN_H + 100) * NS_PER_MS);
    let mut h = whole(&s.e.changes_line(0, (TEN_H + 100) * NS_PER_MS, &[], None, None).unwrap());
    assert_eq!(cat_reads(&h)[29], 1);
    for ms in [TEN_H + 200, TEN_H + 300, TEN_H + 400] {
        assert!(answered(&mut s, &h, ms).is_none(), "nothing new at {ms} ms");
    }
    let from = TEN_H + 500 - back;
    let mut out = Vec::new();
    for k in 0..=secs * 10 {
        let ms = from + k * 100;
        each(&mut s, &cat, k, ms);
        if let Some((n, _)) = answered(&mut s, &h, ms) {
            out.push((ms, shown(&n) != shown(&h), cat_reads(&n)));
            h = n;
        }
    }
    (s, h, cat, out)
}

/// cat's last30 reads at `ms` for one read in second `read` (as a picture
/// has them: none while it's ahead of the clock or 30 s old).
fn one_read(read: i64, ms: i64) -> Vec<u64> {
    let age = ms.div_euclid(1_000) - read;
    (0..30).map(|b| (b == 29 - age) as u64).collect()
}

#[test]
fn e10e_a_wall_clock_stepped_back_an_hour_counts_no_empty_seqs() {
    // (The review of E10d, its finding 1) cat read a.rs at 10 h, then the
    // wall clock steps back an hour. The read is an hour ahead of the new
    // clock, out of cat's last30 until the clock catches up with it, so
    // nothing a picture shows changes with time alone until then: the step
    // counts a seq (its picture's last30 empty), and none comes in the 2
    // minutes after. Nor after a read stamped before the step but taken
    // after its first tick (b.rs's box: a seq, then nothing). A read after
    // the step counts its seconds as ever: a seq at its tick, then one each
    // second for 30 s, each with its bucket one further on, then nothing.
    // Before: a seq each second, nothing new in it (the review's probe: 119
    // of 121 answers in 2 minutes the same as the one before).
    let (mut s, mut h, cat, out) = stepped_back(3_600_000, 120, Some(TEN_H + 470));
    let from = TEN_H + 500 - 3_600_000;
    assert_eq!(out, [(from, true, vec![0; 30]), (from + 100, true, vec![0; 30])], "the step and the late read, then nothing for 2 minutes");
    assert!(h.lists[0].contains_key("src/b.rs"), "the late read's box");
    let read = from + 120_050;
    s.open(read, &cat, "/w/p/README.md", false);
    let mut moved = Vec::new();
    for k in 1..=400 {
        let ms = from + 120_000 + k * 100;
        if let Some((n, _)) = answered(&mut s, &h, ms) {
            assert!(shown(&n) != shown(&h), "nothing new at {ms} ms");
            assert_eq!(cat_reads(&n), one_read(read.div_euclid(1_000), ms), "at {ms} ms");
            moved.push(ms);
            h = n;
        }
    }
    let want: Vec<i64> = std::iter::once(from + 120_100).chain((0..=29).map(|i| from + 120_500 + i * 1_000)).collect();
    assert_eq!(moved, want, "a read after the step: at its tick, then each second to 30 s on");
}

#[test]
fn e10e_a_wall_clock_stepped_back_30_s_or_less_counts_as_before() {
    // (The review of E10d, its finding 1) A step that leaves the read 30 s
    // ahead of the new clock or less counts as before E10e: the read comes
    // back into last30 within 30 s and moves through it, so a seq comes at
    // the step (its picture's last30 empty), then each second until the
    // read is 30 s old, the seconds before it comes back with nothing new
    // in them (2 s back: one; 30 s back: 29). 31 s ahead or more, the step
    // counts its seq, then none until the read comes back into last30,
    // then one each second until it's 30 s old, each with something new
    // (E10f: the review of E10e, its finding 2; E10e: the step's seq
    // alone, the read never shown).
    let as_before = |from: i64| -> Vec<Answer> {
        let mut v = vec![(from, true, vec![0; 30])];
        let mut ms = (from.div_euclid(1_000) + 1) * 1_000;
        while ms <= TEN_H + 30_000 {
            v.push((ms, ms >= TEN_H, one_read(TEN_H / 1_000, ms)));
            ms += 1_000;
        }
        v
    };
    // 2 s back: from 9:59:58.5, the read 2 s ahead.
    let (.., out) = stepped_back(2_000, 40, None);
    assert_eq!(out, as_before(TEN_H - 1_500), "2 s back");
    assert_eq!(out.len(), 33);
    // 30.5 s back: from 9:59:30.0, the read 30 s ahead.
    let (.., out) = stepped_back(30_500, 70, None);
    assert_eq!(out, as_before(TEN_H - 30_000), "30 s ahead");
    assert_eq!(out.len(), 61);
    // 31.5 s back: from 9:59:29.0, the read 31 s ahead.
    let (.., out) = stepped_back(31_500, 70, None);
    let back: Vec<Answer> = std::iter::once((TEN_H - 31_000, true, vec![0; 30]))
        .chain((0..=30).map(|i| (TEN_H + i * 1_000, true, one_read(TEN_H / 1_000, TEN_H + i * 1_000))))
        .collect();
    assert_eq!(out, back, "31 s ahead: the step's seq, then the read as it comes back");
}

// ------------------------------------- E10f: the review of E10e, findings 1-2

/// cat's last30 reads at `ms` for one read in each second of `reads`.
fn reads_at(reads: &[i64], ms: i64) -> Vec<u64> {
    let mut v = vec![0; 30];
    for &r in reads {
        for (b, n) in one_read(r, ms).into_iter().enumerate() {
            v[b] += n;
        }
    }
    v
}

/// The answers to a waiting caller for one read in second `read`, from a
/// seq at `from` (ms) until the read leaves last30: one each whole second,
/// the read a bucket further on in each, none in the last (30 s old).
fn drains(from: i64, read: i64) -> Vec<Answer> {
    let mut v = vec![(from, true, one_read(read, from))];
    for sec in from.div_euclid(1_000) + 1..=read + 30 {
        v.push((sec * 1_000, true, one_read(read, sec * 1_000)));
    }
    v
}

#[test]
fn e10f_a_read_taken_with_the_steps_first_tick_moves_through_last30() {
    // (The review of E10e, its finding 1) The wall clock steps back an
    // hour, and a read on the new clock is taken with the step's first tick
    // (serve's step takes the merger's lines, then ticks): the step's seq
    // shows it in its newest bucket, a seq each second moves it on, the
    // last at 30 s with last30 empty, then nothing in the 2 minutes (a.rs
    // is an hour ahead). The same with the read taken beside a late line
    // stamped on the old clock before the second tick (b.rs's box, its
    // touch an hour ahead too). E10e: the step's seq (or the late line's)
    // alone, the read left in its newest bucket for good: its clamp of
    // last_sec, set from the clock, forgot the read's seconds.
    let from = TEN_H + 500 - 3_600_000;
    let (.., out) = stepped_back_with(3_600_000, 120, None, false, |s, cat, k, ms| {
        if k == 0 {
            s.open(ms - 30, cat, "/w/p/README.md", false);
        }
    });
    assert_eq!(out, drains(from, from / 1_000), "a read 30 ms before the step's first tick");
    let (.., out) = stepped_back_with(3_600_000, 120, None, false, |s, cat, k, ms| {
        if k == 1 {
            s.open(TEN_H + 470, cat, "/w/p/src/b.rs", false);
            s.open(ms - 30, cat, "/w/p/README.md", false);
        }
    });
    let mut want = vec![(from, true, vec![0; 30])];
    want.extend(drains(from + 100, from / 1_000));
    assert_eq!(out, want, "a read beside a late line, before the second tick");
    // A close counted between the step and its first tick (serve's
    // answer_closed, count_now; the events missed grown here) works its due
    // out on the new clock as a tick does: its seq, then nothing in the 2
    // minutes. E10e: a seq with nothing new a second on (worked out on the
    // newest touch, before the tick's clamp).
    let (.., out) = stepped_back_with(3_600_000, 120, None, false, |s, _, k, ms| {
        if k == 0 {
            s.e.missed += 1;
            s.e.count_now(0, (ms - 50) * NS_PER_MS);
        }
    });
    assert_eq!(out, [(from, true, vec![0; 30])], "a close before the step's first tick");
}

#[test]
fn e10f_35_s_back_a_read_after_the_step_moves_through_last30_then_the_one_before() {
    // (The review of E10e, its finding 1) 35 s back, the read at 10 h is
    // 34.5 s ahead of the new clock, and a read on the new clock is taken
    // with the step's first tick: the step's seq shows it, then a seq each
    // second moves it on until it's 30 s old, then the read at 10 h comes
    // back into last30 and moves through it, the last seq at 10 h + 30 s
    // with last30 empty, then nothing. The 4 seconds between them (the new
    // read gone, the one at 10 h not back) have nothing new: from 30 s
    // ahead or less a touch counts as before E10e (its 30 s case has 29 of
    // them; 6c55ac0 had these 4 too). E10e: the step's seq alone, the new
    // read left in its newest bucket for good.
    let from = TEN_H + 500 - 35_000;
    let (.., out) = stepped_back_with(35_000, 75, None, false, |s, cat, k, ms| {
        if k == 0 {
            s.open(ms - 30, cat, "/w/p/README.md", false);
        }
    });
    let mut want = drains(from, from / 1_000);
    want.extend((1..=4).map(|i| (TEN_H - 5_000 + i * 1_000, false, vec![0; 30])));
    want.extend(drains(TEN_H, TEN_H / 1_000));
    assert_eq!(out, want);
    assert_eq!(out.len(), 66);
}

#[test]
fn e10f_reads_from_before_a_step_back_drain_from_last30() {
    // (The review of E10e, its finding 2) Reads from before the wall clock
    // stepped back an hour, in last30 on the new clock: cat read b.rs 1 h
    // 10 s before 10 h, so 10 s old at the step. The step's seq shows it in
    // bucket 19, a seq each second moves it on, the last when it's 30 s old
    // with last30 empty, then nothing in the 2 minutes (a.rs is an hour
    // ahead). The same with cat ended before the step (its seconds its
    // circle's past). E10e: the step's seq alone, b.rs's read left in
    // bucket 19 for good.
    let from = TEN_H + 500 - 3_600_000;
    let early = TEN_H - 3_610_000;
    for ends in [false, true] {
        let (.., out) = stepped_back_with(3_600_000, 120, Some(early), ends, |_, _, _, _| {});
        assert_eq!(out, drains(from, early / 1_000), "cat ended before the step: {ends}");
    }
    // Reads that come back into last30: cat read b.rs 5 s before 10 h and
    // a.rs at 10 h, and nothing comes after the step but the events missed
    // growing at 10 h + 10.5 s on the new clock. The step's seq (last30
    // empty), nothing for the hour, then a seq at 9:59:55 (b.rs back in the
    // newest bucket) and one each second as both move through last30 (a.rs
    // in from 10 h), the missed one beside them, the last at 10 h + 30 s
    // with last30 empty, then nothing. E10e: the step's seq, then the
    // missed one alone, both reads where they were then for good; E10d:
    // one each second for the whole hour, nothing new in them.
    let (.., out) = stepped_back_with(3_600_000, 3_645, Some(TEN_H - 5_000), false, |s, _, _, ms| {
        if ms == TEN_H + 10_500 {
            s.e.missed += 1;
        }
    });
    let ten = TEN_H / 1_000;
    let mut want = vec![(from, true, vec![0; 30])];
    for sec in ten - 5..=ten + 30 {
        want.push((sec * 1_000, true, reads_at(&[ten - 5, ten], sec * 1_000)));
        if sec == ten + 10 {
            want.push((TEN_H + 10_500, true, reads_at(&[ten - 5, ten], TEN_H + 10_500)));
        }
    }
    assert_eq!(out, want, "reads that come back into last30");
}

// ---------------------------------------------------------------- SHOW-E: the Show switches and the seq

/// Switches Show's `key` on or off now, as serve does on a settings change.
fn show_switch(s: &mut S, key: &str, on: bool) {
    let mut settings = s.e.settings.clone();
    assert!(settings.show.set(key, on));
    s.e.set_settings(settings);
}

#[test]
fn show_a_switch_changed_counts_a_new_seq_carrying_it() {
    // A caller holding the newest picture of a quiet space gets the next at
    // once when a switch changes: its seq is new, its `show` the new one.
    let mut s = listed(&["src/a.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    // 40 s on, last30 has moved out: quiet.
    let h = whole(&s.changes(40_000, None));
    let before = parse(&s.changes(40_100, Some(h.seq)));
    assert_eq!(before["seq"].as_u64(), Some(h.seq), "nothing new while quiet");
    for (key, n) in [("library", 1), ("repeats", 2), ("library", 3)] {
        let on = n != 3;
        show_switch(&mut s, key, on);
        let c = parse(&s.changes(40_000 + 200 * n, Some(h.seq)));
        assert!(c["seq"].as_u64().unwrap() > h.seq, "{key} {on}: a new seq");
        assert_eq!(c["show"][key], on, "{key}: {}", c["show"]);
        // Every field but files and outside comes whole: show and held too.
        assert!(c["held"].is_object());
    }
}

#[test]
fn show_an_entry_whose_library_flag_drops_gets_a_new_v() {
    let mut s = listed(&["src/a.rs"]);
    show_switch(&mut s, "library", true);
    let cc = family(&mut s, "cc");
    s.open(10, &cc, "/usr/lib/libSystem.B.dylib", false);
    let h = whole(&s.changes(100, None));
    let lib = &h.lists[1]["/usr/lib/libSystem.B.dylib"];
    assert!(lib.contains(r#""library":true"#), "{lib}");
    // A write (or any touch that's no library read) ends the flag for good.
    s.open(2_000, &cc, "/usr/lib/libSystem.B.dylib", true);
    let c = s.changes(2_100, Some(h.seq));
    let m = parse(&c);
    let set = m["outside"]["set"].as_array().unwrap();
    let e = set.iter().find(|e| e["path"] == "/usr/lib/libSystem.B.dylib").expect("in set");
    assert!(e.get("library").is_none() && e["v"].as_u64().unwrap() > h.seq, "{e}");
    assert_eq!(apply(&h, &c), s.whole_for(2_100, Some(h.seq)), "the digest still checks");
}

#[test]
fn show_held_changing_alone_counts_a_seq_at_most_once_in_5_s() {
    // Root's indexer reads the project's files ten times a second: held.others
    // grows each time, a seq for it alone once in 5 s at most.
    use crate::event::Proc;
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    let md = Proc { ruid: 0, euid: 0, auid: 4_294_967_295, ..crate::rules_tests::proc(30, 1, "/usr/libexec/mdworker_shared") };
    let h = whole(&s.changes(100, None));
    let mut seqs = vec![h.seq];
    for k in 1..=120 {
        let ms = 100 + 100 * k;
        s.open(ms, &md, if k % 2 == 0 { "/w/p/src/a.rs" } else { "/w/p/src/b.rs" }, false);
        let c = parse(&s.changes(ms, None));
        if *seqs.last().unwrap() != c["seq"].as_u64().unwrap() {
            seqs.push(c["seq"].as_u64().unwrap());
        }
    }
    // 12 s of it: the first change at once, then one each 5 s.
    assert_eq!(seqs.len(), 4, "{seqs:?}");
    // The newest picture is the seq's (built once): what was held back then.
    let last = parse(&s.changes(12_100, None));
    assert_eq!(last["held"]["others"], 101, "as of 10.2 s: {}", last["held"]);
    // A change of the record meanwhile carries held along at once.
    let cat = family(&mut s, "cat");
    s.open(12_200, &cat, "/w/p/src/a.rs", false);
    s.open(12_250, &md, "/w/p/src/a.rs", false);
    let c = parse(&s.changes(12_400, None));
    assert_eq!(c["held"]["others"], 121, "{}", c["held"]);
}

#[test]
#[ignore]
fn show_cost_of_each_switch() {
    // (SHOW-E) The scene with each Show switch on alone and all on, against
    // every switch off: a picture every 0.1 s, each asked with --changes
    // after the one before, then (SHOW-E3, the review of SHOW-E2, its
    // finding 2) its quiet tail to +25 s, where the build's runs join their
    // names 5 s after their end. Best of 3:
    // cargo test --release --lib -- --ignored show_cost_of_each_switch --nocapture
    let ms = |t: std::time::Instant| t.elapsed().as_secs_f64() * 1000.0;
    let d = crate::temp::TempDir::new("show-cost");
    let base: Value = serde_json::from_str(&std::fs::read_to_string(fixture("mac-scene.settings.json")).unwrap()).unwrap();
    let configs: Vec<(&str, Vec<&str>)> = vec![
        ("off", vec![]),
        ("library", vec!["library"]),
        ("repeats", vec!["repeats"]),
        ("backups", vec!["backups"]),
        ("shells", vec!["shells"]),
        ("others", vec!["others"]),
        ("devices", vec!["devices"]),
        ("all", crate::settings::SHOW_KEYS.to_vec()),
    ];
    for (name, keys) in configs {
        let mut s = base.clone();
        if !keys.is_empty() {
            s["show"] = Value::Object(keys.iter().map(|k| (k.to_string(), Value::Bool(true))).collect());
        }
        let path = d.path().join(format!("{name}.json"));
        std::fs::write(&path, s.to_string()).unwrap();
        let (mut whole_max, mut changes_max, mut first_max, mut first_sum, mut n, mut engine) = (0usize, 0usize, 0f64, 0f64, 0usize, f64::MAX);
        let mut firsts: Vec<f64> = Vec::new();
        // (SHOW-E2) The procs' part of each: the whole picture's most, the
        // busiest changes answer's, the most any changes answer had, and
        // the changes answers' mean size.
        let procs_of = |line: &str| parse(line)["procs"].to_string().len();
        let mut parts = (0usize, 0usize, 0usize, 0usize, 0usize);
        // (SHOW-E4, the review of SHOW-E3, its finding 8) The mean of the
        // scene's answers alone, beside the mean with its tail.
        let mut scene_mean = (0usize, 0usize);
        // (SHOW-E3) The busiest answer before the scene's last event and in
        // its tail: (size, kind, seconds in, its procs part).
        let mut busiest = [(0usize, String::new(), 0f64, 0usize), (0usize, String::new(), 0f64, 0usize)];
        let mut first_at: Option<i64> = None;
        for round in 0..3 {
            let mut prev: Option<u64> = None;
            let (mut wm, mut cm, mut fm, mut fs, mut k) = (0usize, 0usize, 0f64, 0f64, 0usize);
            let (mut wp, mut cp, mut pm, mut sum, mut answers) = (0usize, 0usize, 0usize, 0usize, 0usize);
            let (mut scene_sum, mut scene_answers) = (0usize, 0usize);
            let mut fl: Vec<f64> = Vec::new();
            scene_with(&path, Some(0.1), &mut |e, space, t| {
                let t0 = std::time::Instant::now();
                let c = e.changes_line(space, t, &[], prev, None).unwrap();
                let first = ms(t0);
                let w = whole_line(e, space, &[], prev);
                if round == 0 {
                    wp = wp.max(procs_of(&w));
                }
                wm = wm.max(w.len());
                let start = *first_at.get_or_insert(t - crate::time::NS_PER_S / 10);
                let secs = (t - start) as f64 / 1e9;
                if prev.is_some() {
                    if round == 0 {
                        let p = procs_of(&c);
                        if c.len() > cm {
                            cp = p;
                        }
                        pm = pm.max(p);
                        (sum, answers) = (sum + c.len(), answers + 1);
                        if secs <= TAIL_FROM {
                            (scene_sum, scene_answers) = (scene_sum + c.len(), scene_answers + 1);
                        }
                        let b = &mut busiest[usize::from(secs > TAIL_FROM)];
                        if c.len() > b.0 {
                            *b = (c.len(), parse(&c)["kind"].as_str().unwrap_or_default().to_string(), secs, p);
                        }
                    }
                    cm = cm.max(c.len());
                }
                fm = fm.max(first);
                fs += first;
                fl.push(first);
                k += 1;
                prev = Some(parse(&c)["seq"].as_u64().unwrap());
            });
            if round == 0 {
                parts = (wp, cp, pm, sum / answers.max(1), answers);
                scene_mean = (scene_sum / scene_answers.max(1), scene_answers);
            }
            // The engine alone: every event taken, one picture at the end.
            let run = scene_with(&path, None, &mut |_, _, _| {});
            engine = engine.min(run.stats.engine);
            if round == 0 || fs / (k as f64) < first_sum / (n.max(1) as f64) {
                (whole_max, changes_max, first_max, first_sum, n) = (wm, cm, fm, fs, k);
                firsts = fl;
            }
        }
        firsts.sort_by(|a, b| a.total_cmp(b));
        let median = firsts[firsts.len() / 2];
        eprintln!(
            "{name:8} whole picture at most {:>5} KB (procs {:>4} KB), busiest changes answer {:>4} KB (procs {:>4} KB; procs at most {:>4} KB; mean answer {:>3} KB of {}, the scene's alone {:>3} KB of {}), first ask at a seq {:.2} ms median, {:.2} ms most ({} pictures); engine {:.0} ms for the scene's events",
            whole_max / 1024,
            parts.0 / 1024,
            changes_max / 1024,
            parts.1 / 1024,
            parts.2 / 1024,
            parts.3 / 1024,
            parts.4,
            scene_mean.0 / 1024,
            scene_mean.1,
            median,
            first_max,
            n,
            engine * 1000.0
        );
        for (part, b) in ["the scene", "its tail"].iter().zip(&busiest) {
            eprintln!("{name:8}   busiest in {part}: {} KB, {} at +{:.1} s (procs {} KB)", b.0 / 1024, b.1, b.2, b.3 / 1024);
        }
    }
}

/// The scene's last event is at +14.7 s; its quiet tail (`scene_with`)
/// comes after +14.75 s.
const TAIL_FROM: f64 = 14.75;

#[test]
#[ignore]
fn kinds_answer_sizes() {
    // (SHOW-E6) The answers' sizes on the recorded scenes, a picture every
    // 0.1 s, each asked with --changes after the one before: the biggest
    // and the mean whole picture, the busiest changes answer and the mean
    // one, with every Show switch off and all on. The same test on the
    // tree before (5b56f19) gives the sizes without the per-kind times:
    // cargo test --release --lib -- --ignored kinds_answer_sizes --nocapture
    let d = crate::temp::TempDir::new("kinds-sizes");
    let base: Value = serde_json::from_str(&std::fs::read_to_string(fixture("mac-scene.settings.json")).unwrap()).unwrap();
    for (name, all) in [("off", false), ("all", true)] {
        let mut s = base.clone();
        if all {
            s["show"] = Value::Object(crate::settings::SHOW_KEYS.iter().map(|k| (k.to_string(), Value::Bool(true))).collect());
        }
        let path = d.path().join(format!("{name}.json"));
        std::fs::write(&path, s.to_string()).unwrap();
        for scene in ["mac-scene", "mac-cargo-test"] {
            let (mut prev, mut first_at): (Option<u64>, Option<i64>) = (None, None);
            let (mut whole_max, mut whole_sum, mut wholes) = (0usize, 0usize, 0usize);
            let (mut busiest, mut changes_sum, mut answers) = ((0usize, String::new(), 0f64), 0usize, 0usize);
            let mut at_print = |e: &mut crate::engine::Engine, space: usize, t: i64| {
                let c = e.changes_line(space, t, &[], prev, None).unwrap();
                let w = whole_line(e, space, &[], prev);
                (whole_max, whole_sum, wholes) = (whole_max.max(w.len()), whole_sum + w.len(), wholes + 1);
                let start = *first_at.get_or_insert(t - crate::time::NS_PER_S / 10);
                if prev.is_some() {
                    (changes_sum, answers) = (changes_sum + c.len(), answers + 1);
                    if c.len() > busiest.0 {
                        busiest = (c.len(), parse(&c)["kind"].as_str().unwrap_or_default().to_string(), (t - start) as f64 / 1e9);
                    }
                }
                prev = Some(parse(&c)["seq"].as_u64().unwrap());
            };
            match scene {
                "mac-scene" => {
                    scene_with(&path, Some(0.1), &mut at_print);
                }
                _ => {
                    // The cargo test's recording, as the saved answer's replay
                    // has it, then 10 s of quiet (the runs' joins).
                    let tail = (34..=134).map(|k| crate::replay::When::parse(&format!("+{}.{}", k / 10, k % 10)).unwrap()).collect();
                    let o = crate::replay::Options {
                        events: vec![fixture("mac-cargo-test.jsonl.gz")],
                        herdr: fixture("mac-cargo-test.herdr.json"),
                        space: None,
                        at: tail,
                        every: Some(0.1),
                        files: Some(fixture("rift-acdc3be.files.json")),
                        settings: Some(path.clone()),
                        always: None,
                        open: None,
                        seen: Vec::new(),
                        home: None,
                        tmp: None,
                        uid: None,
                        unfold: Vec::new(),
                        track: Vec::new(),
                    };
                    crate::replay::run_with(&o, &mut at_print).unwrap();
                }
            }
            eprintln!(
                "SIZES {scene} switches {name}: whole picture at most {} B (mean {} B of {wholes}); busiest changes answer {} B, {} at +{:.1} s (mean {} B of {answers})",
                whole_max,
                whole_sum / wholes.max(1),
                busiest.0,
                busiest.1,
                busiest.2,
                changes_sum / answers.max(1)
            );
        }
    }
}

/// The scene's replay with settings file `settings` and a picture every
/// `every` seconds (None: one at its end), as `the_scene`, then (SHOW-E3)
/// a picture every 0.1 s of its quiet tail, +14.8 s to +25 s: the build's
/// runs join their names at the first whole second 5 s after their end
/// (with Every run its own comet on, the cargo run's join at +20.0 s
/// renames every file's rustc row).
fn scene_with(settings: &std::path::Path, every: Option<f64>, at_print: &mut dyn FnMut(&mut crate::engine::Engine, usize, i64)) -> crate::replay::Run {
    let tail = (148..=250).map(|k| crate::replay::When::parse(&format!("+{}.{}", k / 10, k % 10)).unwrap()).collect();
    let o = crate::replay::Options {
        events: vec![fixture("mac-scene.jsonl.gz")],
        herdr: fixture("mac-scene.herdr.json"),
        space: None,
        at: if every.is_none() { vec![crate::replay::When::parse("2026-12-08T12:09:08.707Z").unwrap()] } else { tail },
        every,
        files: Some(fixture("rift-acdc3be.files.json")),
        settings: Some(settings.to_path_buf()),
        always: None,
        open: None,
        seen: Vec::new(),
        home: None,
        tmp: None,
        uid: None,
        unfold: Vec::new(),
        track: Vec::new(),
    };
    crate::replay::run_with(&o, at_print).unwrap()
}

#[test]
fn kinds_alone_changing_give_an_entry_a_new_v() {
    // (SHOW-E6) A row's per-kind times are part of the entry's sent form:
    // kiro writes src/a.rs at 1 s, and its read at 0.9 s comes late (the
    // same second's touch: no count, no new `last`, `did` still written):
    // the entry gets a new `v` and comes in `set`, its row's read added,
    // nothing else changed.
    let mut s = crate::rules_tests::listed(&["src/a.rs"]);
    let kiro = crate::rules_tests::family(&mut s, "kiro");
    s.open(1_000, &kiro, "/w/p/src/a.rs", true);
    let h = whole(&s.changes(1_050, None));
    let before = h.lists[0]["src/a.rs"].clone();
    // (SHOW-E7) One kind, its `did` at its `last`: no object (then its
    // run, part ENG-2C8).
    assert!(before.contains(r#""write",1,1000,"11@11"]"#), "{before}");
    s.open(900, &kiro, "/w/p/src/a.rs", false);
    let c = s.changes(1_200, Some(h.seq));
    let m = parse(&c);
    let e = m["files"]["set"].as_array().unwrap().iter().find(|e| e["path"] == "src/a.rs").unwrap_or_else(|| panic!("in set: {}", m["files"]));
    assert!(e["v"].as_u64().unwrap() > h.seq, "{e}");
    let now = entry_without_v(&e.to_string()).0;
    assert!(now.contains(r#""write",1,1000,{"read":900,"write":1000},"11@11"]"#), "{now}");
    assert_eq!(entry_without_v(&before).0.replace(r#""write",1,1000,"#, r#""write",1,1000,{"read":900,"write":1000},"#), now, "nothing else changed");
    assert_eq!(apply(&h, &c), s.whole_for(1_200, Some(h.seq)));
}

#[test]
fn show_a_library_flag_dropping_alone_gets_a_new_v() {
    // The flag is part of the entry's sent form: when it's all that changed
    // (a program read its own file, a library read, then opened it to write
    // in the same second, with exact changes on: no new touch, no new `who`,
    // the same `last`), the entry still gets a new `v` and comes in `set`.
    let mut s = listed(&["src/a.rs"]);
    show_switch(&mut s, "library", true);
    let mut settings = s.e.settings.clone();
    settings.kinds = vec!["close".into()];
    s.e.set_settings(settings);
    let shell = crate::rules_tests::proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), crate::event::What::Other("lookup".into()));
    let app = crate::rules_tests::proc(12, 10, "/bin/zsh");
    s.fork(2, &shell, &app);
    s.exec(3, &app, "/w/p/target/app", &["app"]);
    let app = crate::rules_tests::proc(12, 10, "/w/p/target/app");
    s.open(1_000, &app, "/w/p/target/app", false);
    let h = whole(&s.changes(1_050, None));
    let before = &h.lists[0]["target/app"];
    assert!(before.contains(r#""library":true"#), "{before}");
    s.open(1_000, &app, "/w/p/target/app", true);
    let c = s.changes(1_200, Some(h.seq));
    let m = parse(&c);
    let e = m["files"]["set"].as_array().unwrap().iter().find(|e| e["path"] == "target/app").unwrap_or_else(|| panic!("in set: {}", m["files"]));
    assert!(e.get("library").is_none() && e["v"].as_u64().unwrap() > h.seq, "{e}");
    let (was, now) = (entry_without_v(before).0.replace(r#","library":true"#, ""), entry_without_v(&e.to_string()).0);
    assert_eq!(was, now, "nothing else changed");
    assert_eq!(apply(&h, &c), s.whole_for(1_200, Some(h.seq)));
}

// ------------------------------------------- SHOW-E2: procs as changes

/// The ids of a changes answer's procs `set` (or `gone`).
fn proc_ids(m: &serde_json::Map<String, Value>, part: &str) -> Vec<String> {
    m["procs"][part].as_array().unwrap_or_else(|| panic!("procs isn't set and gone: {}", m["procs"])).iter().map(|e| e.as_str().map_or_else(|| e["id"].as_str().unwrap().to_string(), str::to_string)).collect()
}

#[test]
fn procs_come_as_changes_and_a_last30_moved_on_with_time_alone_is_none() {
    // cat read src/a.rs: the next second a seq comes (its last30 moves on)
    // with no proc in `set` and the digest as it was, and the caller moves
    // cat's last30 itself; cat reading src/b.rs puts it in `set` with its
    // place; 31 s on its last30 has moved out a second at a time, every
    // answer applied giving the whole picture of its moment.
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    let h = whole(&s.changes(100, None));
    let id = held_circle(&h, "cat")["id"].as_str().unwrap().to_string();
    assert!(h.procs.iter().all(|(_, j)| j.contains(r#""v":"#)), "every proc of a whole picture asked with --changes has its v");
    let c = s.changes(1_100, Some(h.seq));
    let m = parse(&c);
    assert!(m["seq"].as_u64() > Some(h.seq), "a seq: cat's last30 moved on");
    assert_eq!(m["procs"], serde_json::json!({"set": [], "gone": []}), "moved on with time alone: no proc sent");
    assert_eq!((m["digest"].as_str(), m["procs_n"].as_u64()), (Some(digest_of(&h).as_str()), Some(h.procs.len() as u64)), "no v changed");
    let h1 = apply(&h, &c);
    assert_eq!(h1, s.whole_for(1_100, Some(h.seq)), "moved by the caller: the whole picture");
    assert_eq!((cat_reads(&h)[29], cat_reads(&h1)[28], cat_reads(&h1)[29]), (1, 1, 0));
    s.open(1_500, &cat, "/w/p/src/b.rs", false);
    let c2 = s.changes(1_600, Some(h1.seq));
    let m2 = parse(&c2);
    let set = m2["procs"]["set"].as_array().unwrap();
    let e = set.iter().find(|e| e["id"] == id.as_str()).unwrap_or_else(|| panic!("cat in set: {}", m2["procs"]));
    assert!(e["v"].as_u64() > Some(h1.seq) && e["places"] == serde_json::json!([["src/b.rs", "read", 1_500]]), "{e}");
    assert!(set.len() < h1.procs.len() || h1.procs.len() == 1, "only what changed: {}", m2["procs"]);
    let mut held = apply(&h1, &c2);
    assert_eq!(held, s.whole_for(1_600, Some(h1.seq)));
    let (mut answers, mut empty) = (0, 0);
    for t in (2_600..33_000).step_by(1_000) {
        let after = held.seq;
        let c = s.changes(t, Some(after));
        let m = parse(&c);
        if m["seq"].as_u64() == Some(after) {
            continue;
        }
        answers += 1;
        empty += usize::from(m["procs"]["set"].as_array().unwrap().is_empty());
        held = apply(&held, &c);
        assert_eq!(held, s.whole_for(t, Some(after)), "at {t} ms");
    }
    assert!(answers >= 29 && empty == answers, "{answers} answers, {empty} with no proc sent");
    assert!(cat_reads(&held).iter().all(|&n| n == 0), "moved out");
}

#[test]
fn procs_a_run_joined_into_its_name_goes_by_id_and_its_name_comes() {
    // Every run its own comet: rustc's run is its own circle while it runs
    // and 5 s after its end; then it joins its name's circle: the run's id
    // in `gone`, the name's circle in `set`.
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    show_switch(&mut s, "repeats", true);
    let cargo = family(&mut s, "cargo");
    let rustc = crate::rules_tests::proc(150, 11, "/usr/bin/cargo");
    s.fork(100, &cargo, &rustc);
    s.exec(151, &rustc, "/usr/bin/rustc", &["rustc"]);
    let rustc = crate::rules_tests::proc(150, 11, "/usr/bin/rustc");
    s.open(200, &rustc, "/w/p/src/a.rs", false);
    s.exit(300, &rustc);
    let h = whole(&s.changes(400, None));
    let run = h.procs.iter().map(|(id, _)| id.clone()).find(|id| id.contains("/rustc@")).unwrap_or_else(|| panic!("a run: {:?}", h.procs.iter().map(|p| &p.0).collect::<Vec<_>>()));
    let mut held = h;
    let mut joined = None;
    for t in (1_400..8_000).step_by(500) {
        let after = held.seq;
        let c = s.changes(t, Some(after));
        let m = parse(&c);
        if m["seq"].as_u64() == Some(after) {
            continue;
        }
        if proc_ids(&m, "gone").contains(&run) {
            joined = Some(m.clone());
        }
        held = apply(&held, &c);
        assert_eq!(held, s.whole_for(t, Some(after)), "at {t} ms");
    }
    let m = joined.expect("the run's id gone");
    let name = run.split_once("/rustc@").map(|(up, _)| format!("{up}/rustc")).unwrap();
    assert!(proc_ids(&m, "set").contains(&name), "{name} in set: {:?}", proc_ids(&m, "set"));
    assert!(!held.procs.iter().any(|p| p.0 == run) && held.procs.iter().any(|p| p.0 == name));
}

#[test]
fn procs_with_places_since_the_callers_picture_come_in_set_whatever_their_v() {
    // A proc whose sent form is as it was but that has places since a
    // caller's picture comes in that caller's `set`, with them (v as it
    // was); a caller after them gets nothing.
    use crate::space::What;
    let mut s = listed(&["src/a.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    let pic = |seq: u64, s: &mut S| {
        let mut p = s.e.picture(0, 40_000 * NS_PER_MS, &[]).unwrap();
        p.seq = seq;
        p
    };
    let p1 = pic(1, &mut s);
    let n = p1.procs.len();
    let cat_at = p1.procs.iter().position(|p| p.name == "cat").unwrap();
    let srcs = |places: bool| -> Vec<crate::picture::PlaceSrc> {
        (0..n).map(|i| match places && i == cat_at {
            true => crate::picture::PlaceSrc::of(vec![(2, Some("src/a.rs".into()), What::Read, 39_000)], vec![(2, 1)]),
            false => crate::picture::PlaceSrc::of(Vec::new(), Vec::new()),
        }).collect()
    };
    let mut series = crate::changes::Series::new(Vec::new(), 0);
    series.register(p1, srcs(false), 40_000 * NS_PER_MS);
    series.register(pic(2, &mut s), srcs(true), 40_000 * NS_PER_MS);
    assert_eq!(series.base(Some(1), 40_000 * NS_PER_MS), Some(1));
    let m = parse(&series.line(Some(1), 1));
    let set = m["procs"]["set"].as_array().unwrap();
    assert_eq!(set.len(), 1, "{}", m["procs"]);
    assert_eq!((set[0]["name"].as_str(), set[0]["v"].as_u64(), &set[0]["places"]), (Some("cat"), Some(1), &serde_json::json!([["src/a.rs", "read", 39_000]])));
    let m2 = parse(&series.line(Some(2), 2));
    assert_eq!(m2["procs"], serde_json::json!({"set": [], "gone": []}));
    // Its whole picture: every proc, cat with its places since 1.
    let w = parse(&series.line(None, 1));
    assert_eq!(w["procs"].as_array().unwrap().len(), n);
}

#[test]
fn procs_go_oldest_first_then_by_id_as_javascript_compares_strings() {
    // Two programs started in the same ms: ～ (U+FF5E) and 😀 (U+1F600, two
    // UTF-16 units from D83D). JavaScript's `<` puts 😀 first (D83D <
    // FF5E), UTF-8's bytes ～ first (EF < F0): pictures use JavaScript's.
    let mut s = listed(&["src/a.rs"]);
    let shell = crate::rules_tests::proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), crate::event::What::Other("lookup".into()));
    let at = |pid: i32, exe: &str| crate::event::Proc { start: 50 * NS_PER_MS, ..crate::rules_tests::proc(pid, 10, exe) };
    for (pid, name) in [(12, "～"), (13, "😀")] {
        s.fork(50, &shell, &at(pid, "/bin/zsh"));
        s.exec(51, &at(pid, "/bin/zsh"), &format!("/usr/bin/{name}"), &[name]);
        s.open(60, &at(pid, &format!("/usr/bin/{name}")), "/w/p/src/a.rs", false);
    }
    let h = whole(&s.changes(100, None));
    let names: Vec<String> = h.procs.iter().map(|(_, j)| serde_json::from_str::<Value>(j).unwrap()["name"].as_str().unwrap().to_string()).filter(|n| n != "zsh").collect();
    assert_eq!(names, ["😀", "～"]);
    let plain = s.pic(100);
    let plain: Vec<&str> = plain["procs"].as_array().unwrap().iter().map(|p| p["name"].as_str().unwrap()).filter(|n| *n != "zsh").collect();
    assert_eq!(plain, ["😀", "～"], "a picture without --changes too");
}

#[test]
fn procs_a_wall_clock_gone_back_gives_every_proc_a_new_v() {
    // Live, cat read src/a.rs at 10 h; the wall clock goes back 2 s: the
    // first answer after it sends every proc (none of a held one's last30
    // moves back), and applied gives the whole picture.
    let mut e = crate::rules_tests::engine();
    e.live = true;
    let mut s = S::with(e);
    let cat = family(&mut s, "cat");
    s.e.tick((TEN_H - 100) * NS_PER_MS);
    s.open(TEN_H, &cat, "/w/p/src/a.rs", false);
    s.e.tick((TEN_H + 100) * NS_PER_MS);
    let h = whole(&s.e.changes_line(0, (TEN_H + 100) * NS_PER_MS, &[], None, None).unwrap());
    let mut got = None;
    for k in 0..30 {
        if let Some(a) = answered(&mut s, &h, TEN_H - 1_500 + k * 100) {
            got = Some(a);
            break;
        }
    }
    let (n, m) = got.expect("an answer after the step");
    let mut set = proc_ids(&m, "set");
    set.sort();
    let mut all: Vec<String> = h.procs.iter().map(|p| p.0.clone()).collect();
    all.sort();
    assert_eq!(set, all, "every proc sent");
    assert!(n.procs.iter().all(|(_, j)| serde_json::from_str::<Value>(j).unwrap()["v"].as_u64() > Some(h.seq)));
}

#[test]
fn procs_the_same_form_a_second_on_with_counts_in_last30_is_a_change() {
    // A proc whose form is the same a second later while its last30 has
    // counts didn't move as a caller moves it: a new v (a caller holding
    // the picture before gets it in set). With an empty last30 the same
    // form a second on is no change.
    let mut s = listed(&["src/a.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    let at = |seq: u64, ms: i64, s: &mut S| {
        let mut p = s.e.picture(0, 100 * NS_PER_MS, &[]).unwrap();
        (p.seq, p.at) = (seq, ms);
        p
    };
    let p1 = at(1, 100, &mut s);
    let n = p1.procs.len();
    let none = || (0..n).map(|_| crate::picture::PlaceSrc::of(Vec::new(), Vec::new())).collect::<Vec<_>>();
    let mut series = crate::changes::Series::new(Vec::new(), 0);
    series.register(p1, none(), 100 * NS_PER_MS);
    series.register(at(2, 1_100, &mut s), none(), 1_100 * NS_PER_MS);
    let m = parse(&series.line(Some(1), 1));
    let set: Vec<&str> = m["procs"]["set"].as_array().unwrap().iter().map(|e| e["name"].as_str().unwrap()).collect();
    assert!(set.contains(&"cat"), "cat's last30 has its read and didn't move: {set:?}");
    // 40 s on (its last30 empty), the same form a second later is none.
    let late = |seq: u64, ms: i64, s: &mut S| {
        let mut p = s.e.picture(0, 40_000 * NS_PER_MS, &[]).unwrap();
        (p.seq, p.at) = (seq, ms);
        p
    };
    series.register(late(3, 40_000, &mut s), none(), 40_000 * NS_PER_MS);
    series.register(late(4, 41_000, &mut s), none(), 41_000 * NS_PER_MS);
    let m = parse(&series.line(Some(3), 3));
    assert_eq!(m["procs"], serde_json::json!({"set": [], "gone": []}));
}

#[test]
fn show_held_carried_by_another_seq_counts_none_of_its_own_after() {
    // (SHOW-E2, the review of SHOW-E, its finding 5) root's indexer reads
    // the project (held 1: a seq at once), again 0.9 s later (held 2: none
    // yet, within 5 s), then a switch changes: that seq carries held 2, so
    // nothing more comes for held alone 5 s on.
    use crate::event::Proc;
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    let md = Proc { ruid: 0, euid: 0, auid: 4_294_967_295, ..crate::rules_tests::proc(30, 1, "/usr/libexec/mdworker_shared") };
    let h = whole(&s.changes(50, None));
    s.open(100, &md, "/w/p/src/a.rs", false);
    let one = parse(&s.changes(150, Some(h.seq)));
    assert_eq!((one["seq"].as_u64(), &one["held"]["others"]), (Some(h.seq + 1), &serde_json::json!(1)));
    s.open(1_000, &md, "/w/p/src/b.rs", false);
    assert_eq!(parse(&s.changes(1_050, None))["seq"].as_u64(), Some(h.seq + 1), "within 5 s: none for held alone");
    show_switch(&mut s, "repeats", true);
    let two = parse(&s.changes(1_150, None));
    assert_eq!((two["seq"].as_u64(), &two["held"]["others"]), (Some(h.seq + 2), &serde_json::json!(2)), "carried by the switch's seq");
    for t in [5_200, 6_200, 10_000] {
        assert_eq!(parse(&s.changes(t, None))["seq"].as_u64(), Some(h.seq + 2), "at {t} ms: held hasn't changed since");
    }
}

#[test]
fn show_a_processs_account_changing_counts_a_seq() {
    // (SHOW-E2, the review of SHOW-E, its finding 5) cat read src/a.rs;
    // 40 s on (its last30 quiet) it becomes root's (its effective uid): the
    // next tick counts a seq carrying `account`.
    use crate::event::Proc;
    let mut s = listed(&["src/a.rs"]);
    s.e.account_name = |u| (u == 0).then(|| "root".into());
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    let h = whole(&s.changes(40_000, None));
    assert_eq!(parse(&s.changes(40_100, None))["seq"].as_u64(), Some(h.seq), "quiet");
    s.at(40_200, Proc { euid: 0, ..cat.clone() }, crate::event::What::Other("lookup".into()));
    let c = parse(&s.changes(40_300, Some(h.seq)));
    assert_eq!(c["seq"].as_u64(), Some(h.seq + 1), "a seq for the account");
    let e = c["procs"]["set"].as_array().unwrap().iter().find(|e| e["name"] == "cat").unwrap_or_else(|| panic!("{}", c["procs"]));
    assert_eq!(e["account"], "root");
}

#[test]
fn show_an_idle_terminals_shell_running_another_program_counts_a_seq() {
    // (SHOW-E2, the review of SHOW-E, its finding 7) Shells and idle
    // terminals on: t2's shell is known (zsh), its entry idle; `exec fish`
    // there renames the entry: a quiet space counts a seq for it.
    let mut s = listed(&["src/a.rs"]);
    show_switch(&mut s, "shells", true);
    let zsh = crate::rules_tests::proc(20, 1, "/bin/zsh");
    s.at(5, zsh.clone(), crate::event::What::Other("lookup".into()));
    let h = whole(&s.changes(100, None));
    let t2 = |h: &Held| h.procs.iter().map(|(_, j)| serde_json::from_str::<Value>(j).unwrap()).find(|e| e["terminal"] == "t2").unwrap();
    assert_eq!((t2(&h)["name"].as_str(), t2(&h)["idle"].as_bool()), (Some("zsh"), Some(true)));
    assert_eq!(parse(&s.changes(200, Some(h.seq)))["seq"].as_u64(), Some(h.seq), "quiet");
    s.exec(300, &zsh, "/usr/local/bin/fish", &["fish"]);
    let c = s.changes(400, Some(h.seq));
    assert_eq!(parse(&c)["seq"].as_u64(), Some(h.seq + 1), "a seq for the entry's new name");
    let h1 = apply(&h, &c);
    assert_eq!(t2(&h1)["name"], "fish");
}

#[test]
fn show_whole_macs_idle_tracked_terminals_tab_renamed_counts_a_new_seq() {
    // (SHOW-E2, the review of SHOW-E, its finding 7) Whole Mac tracks t1,
    // idle (nothing in it touched a file): with Shells and idle terminals
    // on its entry is in Whole Mac's pictures, so t1's tab renamed counts a
    // seq there.
    use crate::engine::{Config, Engine};
    use crate::settings::{Always, Platform, Settings};
    let mut h = crate::rules_tests::herdr();
    h.add_mac();
    let mut settings = Settings::defaults(Platform::Mac);
    assert!(settings.show.set("shells", true));
    let mut e = Engine::new(Config { settings, always: Always::default(), herdr: h.clone(), platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(crate::rules_tests::UID) });
    e.watch(0, crate::listing::Listing::empty(), 0);
    // (Some boxes, so a change of one entry is the smaller answer.)
    let mut l = crate::listing::Listing::empty();
    for f in ["etc/a", "etc/b", "etc/c"] {
        l.ensure(f, false, true);
    }
    e.watch(1, l, 0);
    e.set_tracked(vec!["t1".into()]);
    let mut s = S::with(e);
    let m0 = whole(&ask_space(&mut s, 1, 100, None));
    assert!(m0.lists[0].len() >= 2, "{:?}", m0.lists[0].keys());
    let idle = |h: &Held| h.procs.iter().map(|(_, j)| serde_json::from_str::<Value>(j).unwrap()).find(|e| e["terminal"] == "t1").unwrap_or_else(|| panic!("t1's entry"));
    assert_eq!(idle(&m0)["tab"], "1");
    assert_eq!(parse(&ask_space(&mut s, 1, 1_100, Some(m0.seq)))["seq"].as_u64(), Some(m0.seq), "quiet");
    h.terminals[0].tab = Some("work".into());
    s.e.apply_herdr(h);
    let m1 = head_changed(&mut s, 1, &m0, 2_000);
    assert_eq!(idle(&m1)["tab"], "work");
}

#[test]
fn eng2c3_a_kept_answer_is_never_older_than_the_callers_picture() {
    // (ENG-2C3, the review of ENG-2C2, its finding 4) While the busy
    // engine's hold is on, serve answers a caller for the lag alone from its
    // series' kept picture (Engine::changes_kept). The monitor unfolded src
    // (series [src] at seq A), folded it (series [] went on to B), and
    // unfolded it again: the kept answer for [src] was a whole picture of A,
    // older than the B it drew. Now there's none: it waits for the hold.
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    s.e.tick(100 * NS_PER_MS);
    let src = ["src".to_string()];
    let a = whole(&s.e.changes_line(0, 100 * NS_PER_MS, &src, None, None).unwrap());
    s.open(200, &cat, "/w/p/src/b.rs", false);
    let b = whole(&s.changes(300, None));
    assert!(b.seq > a.seq, "{} {}", b.seq, a.seq);
    assert_eq!(s.e.changes_kept(0, 300 * NS_PER_MS, &src, Some(b.seq), None), None, "nothing older than B");
    // Its own picture A still answers (nothing set or gone). (The review of
    // ENG-2C3: the comment said an older one does too; nothing asserted it,
    // and it isn't this test's case.)
    let own = parse(&s.e.changes_kept(0, 300 * NS_PER_MS, &src, Some(a.seq), None).unwrap());
    assert_eq!((own["kind"].as_str(), own["seq"].as_u64()), (Some("changes"), Some(a.seq)), "{own:?}");
    assert_eq!(own["files"]["set"].as_array().map(Vec::len), Some(0));
}
