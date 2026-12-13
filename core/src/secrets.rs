//! Secrets in command lines, masked (part ENG-HIST3, the review's finding
//! 15): before a command line reaches History's files or any answer, the
//! values of well-known secret shapes read `***` (core/HISTORY.md §1 lists
//! them). What a shape names stays (the header's name, the flag, the URL's
//! user and host, an AWS key id's kind), so the reader sees that something
//! was there and what. Settings › Show › Values in commands shows pictures'
//! and execs' command lines whole; History always keeps them masked (a run
//! can go to disk). Each word is looked at once, left to right.

/// What a masked value reads.
pub const MASK: &str = "***";

/// Programs that mean a password by an attached `-pVALUE` (mysql's family);
/// sshpass means one by `-p VALUE` too.
const ATTACHED_P: [&str; 12] =
    ["mysql", "mysqldump", "mysqladmin", "mysqlimport", "mysqlcheck", "mysqlshow", "mysqlpump", "mysqlbinlog", "mariadb", "mariadb-dump", "mariadb-admin", "sshpass"];

/// Authorization schemes kept in front of their masked value.
const SCHEMES: [&str; 7] = ["bearer", "basic", "token", "digest", "negotiate", "aws4-hmac-sha256", "bot"];

/// A name (a flag's, a query's or a form's key, a header's) is a secret's
/// when its last part, cut at `-`, `_` and `.`, is one of these (`--api-key`,
/// `access_token`, `X-Amz-Signature`, `client_secret`; not `--token-file`,
/// `keyboard`, `token_type`).
const SECRET_PARTS: [&str; 12] = ["password", "passwd", "pass", "token", "secret", "key", "apikey", "signature", "credential", "credentials", "auth", "pwd"];

fn secret_name(name: &str) -> bool {
    let n = name.trim_start_matches('-').to_ascii_lowercase();
    if n.is_empty() || n.starts_with("no-") || n.starts_with("no_") {
        return false;
    }
    let last = n.rsplit(['-', '_', '.']).next().unwrap_or("");
    SECRET_PARTS.contains(&last) || n == "authorization" || n == "proxy-authorization"
}

/// A command line with its secrets' values masked: each word on its own,
/// and a flag's or a header's value in the word after it.
pub fn mask(argv: &[String]) -> Vec<String> {
    let prog = argv.first().map(|a| a.rsplit('/').next().unwrap_or(a).to_string()).unwrap_or_default();
    let attached_p = ATTACHED_P.contains(&prog.as_str());
    let mut out = Vec::with_capacity(argv.len());
    // The word before asks for this one's value: a flag (`--password`), a
    // header's name alone (`Authorization:`), a scheme after one (`Bearer`).
    let mut next_is_value = false;
    let mut next_after_scheme = false;
    for (i, w) in argv.iter().enumerate() {
        if next_is_value && !w.starts_with('-') {
            next_is_value = false;
            if !next_after_scheme && SCHEMES.contains(&w.to_ascii_lowercase().as_str()) {
                // `Authorization: Bearer TOKEN` as three words.
                out.push(w.clone());
                next_is_value = true;
                next_after_scheme = true;
                continue;
            }
            next_after_scheme = false;
            out.push(MASK.to_string());
            continue;
        }
        next_is_value = false;
        next_after_scheme = false;
        if i == 0 {
            out.push(mask_word(w));
            continue;
        }
        // mysql's -pVALUE (and sshpass's -pVALUE and -p VALUE).
        if attached_p && w.starts_with("-p") && !w.starts_with("--") {
            match w.len() > 2 {
                true => out.push(format!("-p{MASK}")),
                false => {
                    out.push(w.clone());
                    next_is_value = prog == "sshpass";
                }
            }
            continue;
        }
        // A flag: `--password=VALUE`, `-token=VALUE`; `--password VALUE`.
        if w.starts_with('-') && w.len() > 2 {
            let (name, value) = match w.split_once('=') {
                Some((n, v)) => (n, Some(v)),
                None => (w.as_str(), None),
            };
            if name.len() > 2 && secret_name(name) && name[1..].bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.') {
                match value {
                    Some(v) if !v.is_empty() => out.push(format!("{name}={MASK}")),
                    Some(_) => out.push(w.clone()),
                    None => {
                        out.push(w.clone());
                        next_is_value = true;
                    }
                }
                continue;
            }
        }
        // A header's name alone (`-H 'Authorization:' 'Bearer x'` split by
        // a shell): its value is the next word(s).
        if let Some(name) = w.strip_suffix(':') {
            if is_header_name(name) && secret_name(name) {
                out.push(w.clone());
                next_is_value = true;
                continue;
            }
        }
        out.push(mask_word(w));
    }
    out
}

fn is_header_name(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

/// One word's secrets masked where they sit in it (a shell's script holds
/// many): headers, Bearer values, URLs' passwords and query values, a form's
/// values, flags' values, AWS key ids and secret keys.
pub fn mask_word(w: &str) -> String {
    let b = w.as_bytes();
    // Ranges of `w` to mask (start, end), found in one pass each, then
    // joined; each range is masked once.
    let mut cut: Vec<(usize, usize)> = Vec::new();
    headers(w, &mut cut);
    bearers(w, &mut cut);
    urls(w, &mut cut);
    form(w, &mut cut);
    flags(w, &mut cut);
    aws(b, &mut cut);
    if cut.is_empty() {
        return w.to_string();
    }
    cut.sort_unstable();
    let mut out = String::with_capacity(w.len());
    let mut at = 0;
    for (s, e) in cut {
        if e <= at || s >= e {
            continue;
        }
        let s = s.max(at);
        out.push_str(&w[at..s]);
        out.push_str(MASK);
        at = e;
    }
    out.push_str(&w[at..]);
    out
}

/// Where a value starting at `i` ends: a blank, a quote, or the word's end.
fn value_end(b: &[u8], i: usize, stop: &[u8]) -> usize {
    b[i..].iter().position(|c| c.is_ascii_whitespace() || matches!(c, b'"' | b'\'' | b'`') || stop.contains(c)).map_or(b.len(), |k| i + k)
}

/// `Name: value` in a word, Name a secret's header (Authorization,
/// Proxy-Authorization, X-Api-Key, X-Amz-Security-Token, Private-Token):
/// the value up to the word's end or a quote; an Authorization's scheme
/// stays in front of it.
fn headers(w: &str, cut: &mut Vec<(usize, usize)>) {
    let b = w.as_bytes();
    let mut i = 0;
    while let Some(k) = w[i..].find(':') {
        let colon = i + k;
        let start = b[..colon].iter().rposition(|c| !(c.is_ascii_alphanumeric() || *c == b'-')).map_or(0, |p| p + 1);
        let name = &w[start..colon];
        i = colon + 1;
        if name.is_empty() || !secret_name(name) || b.get(colon + 1) == Some(&b'/') {
            continue;
        }
        let mut v = colon + 1;
        while v < b.len() && b[v] == b' ' {
            v += 1;
        }
        // A scheme kept: `Bearer `, `Basic `.
        let word_end = value_end(b, v, b"");
        if b.get(word_end) == Some(&b' ') && SCHEMES.contains(&w[v..word_end].to_ascii_lowercase().as_str()) {
            v = word_end + 1;
        }
        let end = b[v..].iter().position(|c| matches!(c, b'"' | b'\'' | b'`')).map_or(b.len(), |p| v + p);
        if end > v {
            cut.push((v, end));
        }
        i = end.max(i);
    }
}

/// `Bearer TOKEN` at a word's start or a value's (after a `:` or a quote,
/// as a header's value starts; case aside): the token. Prose's "the bearer
/// of" isn't one.
fn bearers(w: &str, cut: &mut Vec<(usize, usize)>) {
    let low = w.to_ascii_lowercase();
    let b = w.as_bytes();
    let mut i = 0;
    while let Some(k) = low[i..].find("bearer ") {
        let at = i + k;
        let v = at + 7;
        i = v;
        let before = b[..at].iter().rposition(|&c| c != b' ').map(|p| b[p]);
        if !matches!(before, None | Some(b':' | b'"' | b'\'' | b'=')) {
            continue;
        }
        let end = value_end(b, v, b"");
        if end > v {
            cut.push((v, end));
        }
    }
}

/// URLs in a word: `scheme://user:PASSWORD@host`, and `?name=VALUE` query
/// values whose names are secrets' (`token`, `X-Amz-Signature`,
/// `X-Amz-Credential`, `api_key`).
fn urls(w: &str, cut: &mut Vec<(usize, usize)>) {
    let b = w.as_bytes();
    let mut i = 0;
    while let Some(k) = w[i..].find("://") {
        let host = i + k + 3;
        let end = value_end(b, host, b"");
        i = end.max(host);
        let auth_end = b[host..end].iter().position(|c| matches!(c, b'/' | b'?' | b'#')).map_or(end, |p| host + p);
        if let Some(at) = b[host..auth_end].iter().rposition(|&c| c == b'@').map(|p| host + p) {
            if let Some(colon) = b[host..at].iter().position(|&c| c == b':').map(|p| host + p) {
                if at > colon + 1 {
                    cut.push((colon + 1, at));
                }
            }
        }
        if let Some(q) = b[host..end].iter().position(|&c| c == b'?').map(|p| host + p) {
            pairs(w, q + 1, end, cut);
        }
    }
}

/// `name=value` pairs from `from` to `to`, split at `&` and `;`: a secret's
/// name's value masked.
fn pairs(w: &str, from: usize, to: usize, cut: &mut Vec<(usize, usize)>) {
    let mut at = from;
    for part in w[from..to].split(['&', ';']) {
        if let Some((name, value)) = part.split_once('=') {
            if !value.is_empty() && secret_name(&percent_decoded(name)) {
                let v = at + name.len() + 1;
                let e = (v + value.find('#').unwrap_or(value.len())).min(to);
                cut.push((v, e));
            }
        }
        at += part.len() + 1;
    }
}

/// A query's name with its %-escapes read (`X%2DAmz%2DSignature`).
fn percent_decoded(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// A whole word that's a form or a query of its own (`password=x&user=y`,
/// curl's `-d`): its secrets' values. Not a flag, an assignment the
/// NAME=value rule hides, or a URL (its query is `urls`').
fn form(w: &str, cut: &mut Vec<(usize, usize)>) {
    if w.starts_with('-') || w.contains("://") || w.bytes().any(|c| c.is_ascii_whitespace()) || !w.contains('=') {
        return;
    }
    let first = w.split(['&', ';']).next().unwrap_or("");
    let name = first.split('=').next().unwrap_or("");
    if !name.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-' | b'.' | b'%' | b'[' | b']')) {
        return;
    }
    // An environment-style NAME=value is picture.rs `hide_values`' (NAME=•••).
    if name.bytes().next().is_some_and(|c| c.is_ascii_uppercase() || c == b'_') && name.bytes().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == b'_') {
        return;
    }
    pairs(w, 0, w.len(), cut);
}

/// Flags inside a word (a shell's script: `… --password=x …`, `--token x`).
fn flags(w: &str, cut: &mut Vec<(usize, usize)>) {
    if !w.bytes().any(|c| c.is_ascii_whitespace()) {
        return;
    }
    let b = w.as_bytes();
    let mut i = 0;
    let mut want_next = false;
    while i < b.len() {
        if b[i].is_ascii_whitespace() {
            i += 1;
            continue;
        }
        let end = b[i..].iter().position(|c| c.is_ascii_whitespace()).map_or(b.len(), |k| i + k);
        let tok = &w[i..end];
        let quoted = matches!(b[i], b'"' | b'\'');
        if want_next && !tok.starts_with('-') {
            let (s, e) = if quoted { (i + 1, value_end(b, i + 1, b"")) } else { (i, value_end(b, i, b";|&)")) };
            if e > s {
                cut.push((s, e));
            }
            want_next = false;
            i = end;
            continue;
        }
        want_next = false;
        if tok.starts_with('-') && tok.len() > 2 {
            let (name, has_value) = match tok.split_once('=') {
                Some((n, _)) => (n, true),
                None => (tok, false),
            };
            if name.len() > 2 && secret_name(name) && name[1..].bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_' | b'.')) {
                if has_value {
                    let v = i + name.len() + 1;
                    let v = if matches!(b.get(v), Some(b'"' | b'\'')) { v + 1 } else { v };
                    let e = value_end(b, v, b";|&)");
                    if e > v {
                        cut.push((v, e));
                    }
                } else {
                    want_next = true;
                }
            }
        }
        i = end;
    }
}

/// AWS access key ids (`AKIA` and its kin, 16 more letters and digits: the
/// kind stays) and secret access keys (40 of A-Z, a-z, 0-9, `/` and `+`,
/// with a capital, a small letter and a digit, at most two `/`: never a
/// git hash, which is small hex, nor a path).
fn aws(b: &[u8], cut: &mut Vec<(usize, usize)>) {
    const IDS: [&[u8]; 8] = [b"AKIA", b"ASIA", b"AGPA", b"AIDA", b"AROA", b"ANPA", b"ANVA", b"AIPA"];
    let alnum = |c: u8| c.is_ascii_alphanumeric();
    let mut i = 0;
    while i + 20 <= b.len() {
        if (i == 0 || !alnum(b[i - 1])) && IDS.iter().any(|p| b[i..].starts_with(p)) && b[i + 4..i + 20].iter().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit()) && b.get(i + 20).is_none_or(|&c| !alnum(c)) {
            cut.push((i + 4, i + 20));
            i += 20;
            continue;
        }
        i += 1;
    }
    let key = |c: u8| alnum(c) || c == b'/' || c == b'+';
    let mut i = 0;
    while i < b.len() {
        if !key(b[i]) {
            i += 1;
            continue;
        }
        let end = b[i..].iter().position(|&c| !key(c)).map_or(b.len(), |k| i + k);
        let run = &b[i..end];
        if run.len() == 40
            && run.iter().any(u8::is_ascii_uppercase)
            && run.iter().any(u8::is_ascii_lowercase)
            && run.iter().any(u8::is_ascii_digit)
            && run.iter().filter(|&&c| c == b'/').count() <= 2
            && run[0] != b'/'
        {
            cut.push((i, end));
        }
        i = end;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn m(words: &[&str]) -> Vec<String> {
        mask(&words.iter().map(|w| w.to_string()).collect::<Vec<_>>())
    }

    #[test]
    fn each_shape_is_masked_and_says_what_was_there() {
        // Authorization and Proxy-Authorization headers, their scheme kept.
        assert_eq!(m(&["curl", "-H", "Authorization: Bearer abc.def-123", "https://x.io"]), ["curl", "-H", "Authorization: Bearer ***", "https://x.io"]);
        assert_eq!(m(&["curl", "-H", "authorization:Basic dXNlcjpwYXNz"]), ["curl", "-H", "authorization:Basic ***"]);
        assert_eq!(m(&["curl", "-H", "Proxy-Authorization: Negotiate YIIGhg"]), ["curl", "-H", "Proxy-Authorization: Negotiate ***"]);
        assert_eq!(m(&["curl", "-H", "Authorization: s3cr3t"]), ["curl", "-H", "Authorization: ***"]);
        // Split by a shell into words.
        assert_eq!(m(&["curl", "-H", "Authorization:", "Bearer", "abc"]), ["curl", "-H", "Authorization:", "Bearer", "***"]);
        // A Bearer value anywhere, and other secrets' headers.
        assert_eq!(m(&["http", "x.io", "Bearer abc"]), ["http", "x.io", "Bearer ***"]);
        assert_eq!(m(&["curl", "-H", "X-Api-Key: k123"]), ["curl", "-H", "X-Api-Key: ***"]);
        assert_eq!(m(&["curl", "-H", "X-Amz-Security-Token: FwoGZX"]), ["curl", "-H", "X-Amz-Security-Token: ***"]);
        // A URL's password, the user and host kept.
        assert_eq!(m(&["git", "clone", "https://me:ghp_TOKEN1@github.com/o/r.git"]), ["git", "clone", "https://me:***@github.com/o/r.git"]);
        assert_eq!(m(&["psql", "postgres://app:p%40ss@db:5432/x"]), ["psql", "postgres://app:***@db:5432/x"]);
        // Query values named like a token, key, secret, password, signature
        // or credential; X-Amz-* signing values.
        assert_eq!(m(&["curl", "https://x.io/a?user=me&access_token=t0k&page=2"]), ["curl", "https://x.io/a?user=me&access_token=***&page=2"]);
        assert_eq!(
            m(&["curl", "https://bucket.s3.example.net/k?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIDEXAMPLE%2F2026&X-Amz-Signature=fe5f80f77d5f"]),
            ["curl", "https://bucket.s3.example.net/k?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=***&X-Amz-Signature=***"]
        );
        assert_eq!(m(&["curl", "https://x.io/?api_key=1&client_secret=2&password=3"]), ["curl", "https://x.io/?api_key=***&client_secret=***&password=***"]);
        // A form's values (curl -d).
        assert_eq!(m(&["curl", "-d", "user=me&password=hunter2", "https://x.io"]), ["curl", "-d", "user=me&password=***", "https://x.io"]);
        // AWS key ids (the kind kept) and secret keys.
        assert_eq!(m(&["aws", "configure", "set", "aws_access_key_id", "AKIAIOSFODNN7EXAMPLE"]), ["aws", "configure", "set", "aws_access_key_id", "AKIA***"]);
        assert_eq!(m(&["aws", "configure", "set", "aws_secret_access_key", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"]), ["aws", "configure", "set", "aws_secret_access_key", "***"]);
        // Flags: --password, --token, --secret, --api-key, =VALUE or VALUE.
        assert_eq!(m(&["tool", "--password", "hunter2", "--user", "me"]), ["tool", "--password", "***", "--user", "me"]);
        assert_eq!(m(&["tool", "--token=abc", "--secret", "s", "--api-key=k", "--db-password", "p"]), ["tool", "--token=***", "--secret", "***", "--api-key=***", "--db-password", "***"]);
        assert_eq!(m(&["gh", "auth", "login", "--with-token", "ghp_x"]), ["gh", "auth", "login", "--with-token", "***"]);
        // mysql's -pVALUE, its family's, sshpass's -p VALUE.
        assert_eq!(m(&["mysql", "-uroot", "-pS3cret", "db"]), ["mysql", "-uroot", "-p***", "db"]);
        assert_eq!(m(&["/usr/bin/mysqldump", "-pS3cret", "db"]), ["/usr/bin/mysqldump", "-p***", "db"]);
        assert_eq!(m(&["sshpass", "-p", "pw", "ssh", "host"]), ["sshpass", "-p", "***", "ssh", "host"]);
        // In a shell's script, each where it sits.
        assert_eq!(
            m(&["bash", "-c", "curl -H \"Authorization: Bearer abc\" https://u:pw@x.io/?token=t && deploy --password=pw2 --token t2"]),
            ["bash", "-c", "curl -H \"Authorization: Bearer ***\" https://u:***@x.io/?token=*** && deploy --password=*** --token ***"]
        );
    }

    #[test]
    fn near_misses_stay() {
        // ssh's, rsync's and mkdir's -p; mysql's -p alone (it asks).
        assert_eq!(m(&["ssh", "-p", "22", "host"]), ["ssh", "-p", "22", "host"]);
        assert_eq!(m(&["mkdir", "-p", "a/b"]), ["mkdir", "-p", "a/b"]);
        assert_eq!(m(&["rsync", "-pav", "a", "b"]), ["rsync", "-pav", "a", "b"]);
        assert_eq!(m(&["mysql", "-p", "db"]), ["mysql", "-p", "db"]);
        // Names whose last part isn't a secret's; a flag with no value.
        assert_eq!(m(&["tool", "--token-file", "t.txt", "--keyboard", "us", "--no-password", "x"]), ["tool", "--token-file", "t.txt", "--keyboard", "us", "--no-password", "x"]);
        assert_eq!(m(&["curl", "https://x.io/?token_type=bearer&monkey=1&sort=key"]), ["curl", "https://x.io/?token_type=bearer&monkey=1&sort=key"]);
        // Headers that aren't secrets'; a URL with no password; scp-like.
        assert_eq!(m(&["curl", "-H", "Content-Type: application/json", "https://me@x.io/a"]), ["curl", "-H", "Content-Type: application/json", "https://me@x.io/a"]);
        assert_eq!(m(&["git", "push", "git@github.com:o/r.git"]), ["git", "push", "git@github.com:o/r.git"]);
        // A git hash (small hex, 40), a path of 40 letters, a word that
        // starts like a key id but is longer.
        assert_eq!(m(&["git", "show", "0123456789abcdef0123456789abcdef01234567"]), ["git", "show", "0123456789abcdef0123456789abcdef01234567"]);
        assert_eq!(m(&["cat", "src/app/Main2Window/Controllers/Settings1"]), ["cat", "src/app/Main2Window/Controllers/Settings1"]);
        assert_eq!(m(&["echo", "AKIAIOSFODNN7EXAMPLEXX"]), ["echo", "AKIAIOSFODNN7EXAMPLEXX"]);
        // Bearer as a word of prose (in a script too), a time, a port.
        assert_eq!(m(&["echo", "the", "bearer", "of", "news", "at", "10:30"]), ["echo", "the", "bearer", "of", "news", "at", "10:30"]);
        assert_eq!(m(&["sh", "-c", "echo the bearer of news; curl http://localhost:8080/x"]), ["sh", "-c", "echo the bearer of news; curl http://localhost:8080/x"]);
        // NAME=value words are the other rule's (exec_args hides their values as •••).
        assert_eq!(m(&["env", "TOKEN=abc", "gh"]), ["env", "TOKEN=abc", "gh"]);
    }
}
