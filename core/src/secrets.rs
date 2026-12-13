//! Secrets in command lines, masked (part ENG-HIST3, the review's finding
//! 15; part ENG-HIST4, the second review's findings 13 and 14): before a
//! command line reaches History's files or any answer, the values of
//! well-known secret shapes read `***` (core/HISTORY.md §1 lists them, with
//! the near misses that stay). What a shape names stays (the header's name,
//! the flag, the URL's user and host, a token's or an AWS key id's kind), so
//! the reader sees that something was there and what. Where a value can't
//! be told apart from a secret, it's masked: a `***` costs little, a leaked
//! secret a lot. Settings › Show › Values in commands shows pictures' and
//! execs' command lines whole; History always keeps them masked (a run can
//! go to disk). Each word is looked at once, left to right.

/// What a masked value reads.
pub const MASK: &str = "***";

/// Programs that mean a password by an attached `-pVALUE` (mysql's family,
/// 7-Zip's); sshpass means one by `-p VALUE` too.
const ATTACHED_P: [&str; 15] = [
    "mysql", "mysqldump", "mysqladmin", "mysqlimport", "mysqlcheck", "mysqlshow", "mysqlpump", "mysqlbinlog", "mariadb", "mariadb-dump", "mariadb-admin", "sshpass", "7z", "7za", "7zz",
];

/// Programs whose `login` takes a password as `-p VALUE` (or `-pVALUE`).
const LOGIN_P: [&str; 8] = ["docker", "podman", "nerdctl", "buildah", "skopeo", "oras", "helm", "finch"];

/// A program's own short flag that takes a password as the next word (or
/// attached): twine's `-p`, redis-cli's `-a`, zip's and unzip's `-P`.
const PASSWORD_FLAG: [(&str, &str); 5] = [("twine", "-p"), ("redis-cli", "-a"), ("zip", "-P"), ("unzip", "-P"), ("zipcloak", "-P")];

/// Authorization schemes kept in front of their masked value.
const SCHEMES: [&str; 7] = ["bearer", "basic", "token", "digest", "negotiate", "aws4-hmac-sha256", "bot"];

/// A name's last part that makes it a secret's (`--api-token`,
/// `access_token`, `X-Amz-Signature`, `clientSecret`, `keyStorePassword`,
/// Azure's `sig`, a `Cookie`).
const SECRET_PARTS: [&str; 15] = ["password", "passwd", "passphrase", "pass", "token", "secret", "apikey", "signature", "sig", "credential", "credentials", "auth", "pwd", "cookie", "authorization"];

/// The parts before a last `key` that make it a secret's whatever its
/// value (`api_key`, `aws_secret_access_key`, `X-Api-Key`, `privateKey`).
const KEY_KINDS: [&str; 12] = ["api", "secret", "access", "private", "client", "auth", "signing", "encryption", "session", "master", "account", "app"];

/// How a name names its value.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Secret {
    /// Not a secret's name.
    No,
    /// A secret's (`--password`, `api_key`).
    Yes,
    /// `pass` alone: a secret unless its value is a small number
    /// (ffmpeg's `-pass 1`).
    Pass,
    /// `key` alone, or a key of an ordinary kind (`--key`, `--sort-key`):
    /// a secret unless its value is a path, a number or JSON (an S3
    /// object's key, `curl --key client.pem`, `sort --key=2`).
    Key,
    /// A key of a secret's kind (`--api-key`, `--private-key`,
    /// `aws_secret_access_key`): a secret unless its value is plainly a
    /// file (`~/.ssh/id_ed25519`, `k.pem`); an AWS secret key's shape
    /// always is one, whatever its `/`.
    NamedKey,
}

/// A name's parts: cut at `-`, `_`, `.`, `:`, `/` and where a small letter
/// meets a capital (`keyStorePassword`: key, store, password), each small.
fn parts(name: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut cur = String::new();
    let mut prev_lower = false;
    for c in name.chars() {
        if matches!(c, '-' | '_' | '.' | ':' | '/') {
            if !cur.is_empty() {
                out.push(std::mem::take(&mut cur));
            }
            prev_lower = false;
            continue;
        }
        if c.is_ascii_uppercase() && prev_lower && !cur.is_empty() {
            out.push(std::mem::take(&mut cur));
        }
        prev_lower = c.is_ascii_lowercase() || c.is_ascii_digit();
        cur.push(c.to_ascii_lowercase());
    }
    if !cur.is_empty() {
        out.push(cur);
    }
    out
}

fn secret_of(name: &str) -> Secret {
    let n = name.trim_start_matches('-');
    let low = n.to_ascii_lowercase();
    if low.is_empty() || low.starts_with("no-") || low.starts_with("no_") {
        return Secret::No;
    }
    let p = parts(n);
    let Some(last) = p.last().map(String::as_str) else { return Secret::No };
    match last {
        "pass" if p.len() == 1 => Secret::Pass,
        "key" if p[..p.len() - 1].iter().any(|k| KEY_KINDS.contains(&k.as_str())) => Secret::NamedKey,
        "key" => Secret::Key,
        _ if SECRET_PARTS.contains(&last) => Secret::Yes,
        _ if low == "proxy-authorization" => Secret::Yes,
        _ => Secret::No,
    }
}

/// Whether a name is a secret's at all (whatever its value).
fn secret_name(name: &str) -> bool {
    secret_of(name) != Secret::No
}

/// Whether `value` is a secret for a name of kind `s`: a yes or no never is
/// (git's `log.showSignature=false`).
fn secret_value(s: Secret, value: &str) -> bool {
    if ["true", "false", "yes", "no", "on", "off"].iter().any(|b| value.eq_ignore_ascii_case(b)) {
        return false;
    }
    match s {
        Secret::No => false,
        Secret::Yes => true,
        Secret::Pass => !(value.len() <= 2 && !value.is_empty() && value.bytes().all(|b| b.is_ascii_digit())),
        Secret::Key => aws_secret_shape(value.as_bytes(), 0) || !(looks_like_path(value) || looks_like_number(value) || value.starts_with('{') || value.starts_with('[')),
        Secret::NamedKey => aws_secret_shape(value.as_bytes(), 0) || !looks_like_file(value),
    }
}

/// Key files' extensions: a key of a secret's kind given as one of these is
/// a file's name.
const KEY_FILES: [&str; 11] = [".pem", ".key", ".p12", ".pfx", ".crt", ".cer", ".der", ".pub", ".jks", ".keystore", ".json"];

/// Plainly a file: from `/`, `~`, `./` or `../`, or a key file's name.
fn looks_like_file(v: &str) -> bool {
    v.starts_with(['/', '~']) || v.starts_with("./") || v.starts_with("../") || KEY_FILES.iter().any(|e| v.len() > e.len() && v.to_ascii_lowercase().ends_with(e))
}

/// A number, a range or a list of them (`2`, `2,3`, `1.5`, `-1`).
fn looks_like_number(v: &str) -> bool {
    !v.is_empty() && v.bytes().any(|b| b.is_ascii_digit()) && v.bytes().all(|b| b.is_ascii_digit() || matches!(b, b',' | b'.' | b'-' | b'+'))
}

/// A file's path or an object's key: from `/`, `~`, `.` or `-` (stdin), a
/// file's extension, or `/` in it, unless it's an AWS secret key's shape
/// (40 of A-Z a-z 0-9 `/` `+`, mixed).
fn looks_like_path(v: &str) -> bool {
    if v.is_empty() {
        return false;
    }
    if looks_like_file(v) || v.starts_with('.') || v == "-" {
        return true;
    }
    let ext = v.rsplit_once('.').is_some_and(|(a, e)| !a.is_empty() && (1..=8).contains(&e.len()) && e.bytes().all(|b| b.is_ascii_alphanumeric()) && e.bytes().any(|b| b.is_ascii_alphabetic()));
    // (An object's key has `/` between words; base64 has `+` or ends in `=`.)
    ext || (v.contains('/') && !v.contains('+') && !v.ends_with('='))
}

/// A command line with its secrets' values masked: each word on its own,
/// and a flag's or a header's value in the word after it.
pub fn mask(argv: &[String]) -> Vec<String> {
    let prog = argv.first().map(|a| a.rsplit('/').next().unwrap_or(a).to_string()).unwrap_or_default();
    let attached_p = ATTACHED_P.contains(&prog.as_str());
    let login = LOGIN_P.contains(&prog.as_str()) && argv.iter().skip(1).any(|w| w == "login");
    let own_flag = PASSWORD_FLAG.iter().find(|(p, _)| *p == prog).map(|(_, f)| *f);
    let curl = prog == "curl";
    let aws_set = prog == "aws" && argv.get(1).is_some_and(|w| w == "configure") && argv.get(2).is_some_and(|w| w == "set");
    let mut out = Vec::with_capacity(argv.len());
    // What the word before asks of this one: a flag's value (and what kind
    // of name it was), a header's (after `Authorization:`, or a scheme).
    let mut want: Option<Want> = None;
    for (i, w) in argv.iter().enumerate() {
        if let Some(how) = want.take() {
            if !w.starts_with('-') || how == Want::Always {
                match how {
                    Want::Header if SCHEMES.contains(&w.to_ascii_lowercase().as_str()) => {
                        // `Authorization: Bearer TOKEN` as three words.
                        out.push(w.clone());
                        want = Some(Want::AfterScheme);
                    }
                    Want::Flag(s) if !secret_value(s, w) => out.push(mask_word(w)),
                    Want::User => out.push(user_masked(w)),
                    Want::Cookie if !w.contains('=') => out.push(mask_word(w)),
                    Want::Literal => out.push(literal_masked(w)),
                    _ => out.push(MASK.to_string()),
                }
                continue;
            }
        }
        if i == 0 {
            out.push(mask_word(w));
            continue;
        }
        // mysql's -pVALUE (and sshpass's -pVALUE and -p VALUE, 7-Zip's).
        if attached_p && w.starts_with("-p") && !w.starts_with("--") {
            match w.len() > 2 {
                true => out.push(format!("-p{MASK}")),
                false => {
                    out.push(w.clone());
                    if prog == "sshpass" {
                        want = Some(Want::Always);
                    }
                }
            }
            continue;
        }
        // docker login's -p VALUE (podman's, helm registry's, ...), twine's
        // -p, redis-cli's -a, zip's -P: the next word, or attached.
        if let Some(f) = own_flag.or(if login { Some("-p") } else { None }) {
            if w == f {
                out.push(w.clone());
                want = Some(Want::Always);
                continue;
            }
            if w.len() > f.len() && w.starts_with(f) && !w.starts_with("--") {
                out.push(format!("{f}{MASK}"));
                continue;
            }
        }
        // curl's user and password (`-u alice:s3cret`, `--user=…`,
        // `--proxy-user`, `-U`; attached `-ualice:x`): after the first `:`.
        if curl {
            if matches!(w.as_str(), "-u" | "-U" | "--user" | "--proxy-user") {
                out.push(w.clone());
                want = Some(Want::User);
                continue;
            }
            if let Some(v) = w.strip_prefix("--user=").or_else(|| w.strip_prefix("--proxy-user=")) {
                let name = &w[..w.len() - v.len()];
                out.push(format!("{name}{}", user_masked(v)));
                continue;
            }
            if (w.starts_with("-u") || w.starts_with("-U")) && w.len() > 2 && !w.starts_with("--") {
                out.push(format!("{}{}", &w[..2], user_masked(&w[2..])));
                continue;
            }
            // `-b name=value` sends cookies (without `=`: a file of them).
            if w == "-b" {
                out.push(w.clone());
                want = Some(Want::Cookie);
                continue;
            }
        }
        // `aws configure set aws_secret_access_key VALUE`: the key's value,
        // whatever its shape.
        if aws_set && i == 4 && argv.get(3).is_some_and(|k| secret_of(k) != Secret::No) {
            out.push(if secret_value(secret_of(&argv[3]), w) { MASK.to_string() } else { w.clone() });
            continue;
        }
        // kubectl's --from-literal=KEY=VALUE: the value, always.
        if let Some(v) = w.strip_prefix("--from-literal=") {
            out.push(format!("--from-literal={}", literal_masked(v)));
            continue;
        }
        if w == "--from-literal" {
            out.push(w.clone());
            want = Some(Want::Literal);
            continue;
        }
        // A flag: `--password=VALUE`, `-token=VALUE`, `-Dpassword=VALUE`
        // (Java's properties); `--password VALUE`.
        if w.starts_with('-') && w.len() > 2 {
            let (name, value) = match w.split_once('=') {
                Some((n, v)) => (n, Some(v)),
                None => (w.as_str(), None),
            };
            let prop = name.strip_prefix("-D").filter(|_| !name.starts_with("--") && value.is_some());
            let s = secret_of(prop.unwrap_or(name));
            let plain = name[1..].bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.');
            if name.len() > 2 && s != Secret::No && plain {
                match value {
                    Some(v) if !v.is_empty() && secret_value(s, v) => out.push(format!("{name}={MASK}")),
                    Some(_) => out.push(mask_word(w)),
                    None => {
                        out.push(w.clone());
                        want = Some(match name {
                            "--cookie" | "-b" if curl => Want::Cookie,
                            _ => Want::Flag(s),
                        });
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
                want = Some(Want::Header);
                continue;
            }
        }
        out.push(mask_word(w));
    }
    out
}

/// What the word after a flag or a header is to the one before it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Want {
    /// A flag's value, by its name's kind.
    Flag(Secret),
    /// A program's own password flag's: always masked, `-`-led too.
    Always,
    /// A header's value (a scheme may come first).
    Header,
    AfterScheme,
    /// curl's `-u`: after the first `:`.
    User,
    /// curl's `-b`: cookies (with `=`), else a file.
    Cookie,
    /// kubectl's `--from-literal KEY=VALUE`.
    Literal,
}

/// curl's `user:password`: the password masked; `user:` alone (an API key
/// as the user, Stripe's `sk_live_…:`) the user masked; `user` alone (curl
/// asks) as it is.
fn user_masked(v: &str) -> String {
    match v.split_once(':') {
        Some((u, p)) if !p.is_empty() => format!("{u}:{MASK}"),
        Some(_) => format!("{MASK}:"),
        None => mask_word(v),
    }
}

/// `KEY=VALUE` with VALUE masked (kubectl's literals), or the word masked.
fn literal_masked(v: &str) -> String {
    match v.split_once('=') {
        Some((k, _)) => format!("{k}={MASK}"),
        None => MASK.to_string(),
    }
}

fn is_header_name(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

/// One word's secrets masked where they sit in it (a shell's script holds
/// many): headers, Bearer values, URLs' passwords, token users and query
/// values, JSON's and assignments' values, flags' values, known tokens, AWS
/// key ids and secret keys.
pub fn mask_word(w: &str) -> String {
    let b = w.as_bytes();
    // Ranges of `w` to mask (start, end), found in one pass each, then
    // joined; each range is masked once.
    let mut cut: Vec<(usize, usize)> = Vec::new();
    headers(w, &mut cut);
    bearers(w, &mut cut);
    urls(w, &mut cut);
    json(w, &mut cut);
    form(w, &mut cut);
    assignments(w, &mut cut);
    flags(w, &mut cut);
    tokens(b, &mut cut);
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
/// Proxy-Authorization, Cookie, X-Api-Key, X-Amz-Security-Token,
/// Private-Token) at the word's start or after a blank, a quote or `=`
/// (`cache:key:42` holds none): the value up to the word's end or a quote
/// (in a shell's script, a header not in quotes up to the next blank); an
/// Authorization's scheme stays in front of it.
fn headers(w: &str, cut: &mut Vec<(usize, usize)>) {
    let b = w.as_bytes();
    let spaced = b.iter().any(|c| c.is_ascii_whitespace());
    let mut i = 0;
    while let Some(k) = w[i..].find(':') {
        let colon = i + k;
        let start = b[..colon].iter().rposition(|c| !(c.is_ascii_alphanumeric() || *c == b'-')).map_or(0, |p| p + 1);
        let name = &w[start..colon];
        i = colon + 1;
        let before = start.checked_sub(1).map(|p| b[p]);
        let at_start = matches!(before, None | Some(b' ' | b'\t' | b'\n' | b'"' | b'\'' | b'='));
        if name.is_empty() || !at_start || !secret_name(name) || b.get(colon + 1) == Some(&b'/') {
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
        // A word that's a header (or one in quotes, or a flag's value): to
        // its end; one after a blank in a script: to the next blank.
        let whole = !spaced || matches!(before, None | Some(b'"' | b'\'' | b'='));
        let end = match whole {
            false => value_end(b, v, b";|&)"),
            true => b[v..].iter().position(|c| matches!(c, b'"' | b'\'' | b'`')).map_or(b.len(), |p| v + p),
        };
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

/// URLs in a word: `scheme://user:PASSWORD@host`, a token as the user
/// (`https://ghp_…@github.com`: a known token's prefix, or 20 letters or
/// more), and `?name=VALUE` query values whose names are secrets'
/// (`token`, `X-Amz-Signature`, `X-Amz-Credential`, `api_key`, Azure's
/// `sig`).
fn urls(w: &str, cut: &mut Vec<(usize, usize)>) {
    let b = w.as_bytes();
    let mut i = 0;
    while let Some(k) = w[i..].find("://") {
        let host = i + k + 3;
        let end = value_end(b, host, b"");
        i = end.max(host);
        let auth_end = b[host..end].iter().position(|c| matches!(c, b'/' | b'?' | b'#')).map_or(end, |p| host + p);
        if let Some(at) = b[host..auth_end].iter().rposition(|&c| c == b'@').map(|p| host + p) {
            match b[host..at].iter().position(|&c| c == b':').map(|p| host + p) {
                Some(colon) if at > colon + 1 => cut.push((colon + 1, at)),
                Some(colon) if token_like(&b[host..colon]) => cut.push((host, colon)),
                None if token_like(&b[host..at]) => cut.push((host, at)),
                _ => {}
            }
        }
        if let Some(q) = b[host..end].iter().position(|&c| c == b'?').map(|p| host + p) {
            pairs(w, q + 1, end, cut);
        }
    }
}

/// A URL's user that's a token: a known token's prefix, or 20 or more
/// letters (a name that long can't be told apart from one).
fn token_like(u: &[u8]) -> bool {
    u.len() >= 20 || TOKEN_PREFIXES.iter().any(|p| u.starts_with(p.as_bytes()))
}

/// `name=value` pairs from `from` to `to`, split at `&` and `;`: a secret's
/// name's value masked.
fn pairs(w: &str, from: usize, to: usize, cut: &mut Vec<(usize, usize)>) {
    let mut at = from;
    for part in w[from..to].split(['&', ';']) {
        if let Some((name, value)) = part.split_once('=') {
            if !value.is_empty() && secret_value(secret_of(&percent_decoded(name)), &percent_decoded(value)) {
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
    if env_style(name) {
        return;
    }
    pairs(w, 0, w.len(), cut);
}

/// An environment-style NAME (capitals, digits, `_`): picture.rs
/// `hide_values`' (NAME=•••), not this rule's.
fn env_style(name: &str) -> bool {
    name.bytes().next().is_some_and(|c| c.is_ascii_uppercase() || c == b'_') && name.bytes().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == b'_')
}

/// JSON's `"name": "value"` (or `'name': 'value'`, or a bare value up to `,`
/// `}` `]`), a secret's name: its value (curl's `-d '{"password":"x"}'`).
/// Each `:` looks back for a quoted name, so a value's own quotes never
/// shift what's read as a name.
fn json(w: &str, cut: &mut Vec<(usize, usize)>) {
    let b = w.as_bytes();
    for (colon, _) in w.match_indices(':') {
        let mut j = colon;
        while j > 0 && b[j - 1] == b' ' {
            j -= 1;
        }
        let Some(close) = j.checked_sub(1) else { continue };
        let q = b[close];
        if q != b'"' && q != b'\'' {
            continue;
        }
        let Some(open) = b[..close].iter().rposition(|&c| c == q) else { continue };
        let name = &w[open + 1..close];
        if name.is_empty() || !name.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-' | b'.')) {
            continue;
        }
        let s = secret_of(name);
        if s == Secret::No {
            continue;
        }
        let mut v = colon + 1;
        while v < b.len() && b[v] == b' ' {
            v += 1;
        }
        let (vs, ve) = match b.get(v) {
            Some(&c) if c == b'"' || c == b'\'' => {
                // To its closing quote, past escaped ones.
                let mut e = v + 1;
                while e < b.len() && b[e] != c {
                    e += if b[e] == b'\\' { 2 } else { 1 };
                }
                (v + 1, e.min(b.len()))
            }
            Some(_) => (v, b[v..].iter().position(|c| matches!(c, b',' | b'}' | b']') || c.is_ascii_whitespace()).map_or(b.len(), |p| v + p)),
            None => (v, v),
        };
        if ve > vs && secret_value(s, &w[vs..ve]) {
            cut.push((vs, ve));
        }
    }
}

/// `name=value` anywhere in a word: in a word with blanks (libpq's conninfo
/// `"host=db password=x"`, a script), or after a `:` or `/` (npm's
/// `//registry.npmjs.org/:_authToken=x`), a secret's name's value up to a
/// blank, a quote, `&`, `;` or `,`. Environment-style NAMEs are the `•••`
/// rule's.
fn assignments(w: &str, cut: &mut Vec<(usize, usize)>) {
    let b = w.as_bytes();
    let spaced = b.iter().any(|c| c.is_ascii_whitespace());
    let name_char = |c: u8| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'.' | b'-');
    let mut i = 0;
    while let Some(k) = w[i..].find('=') {
        let eq = i + k;
        i = eq + 1;
        let start = b[..eq].iter().rposition(|&c| !name_char(c)).map_or(0, |p| p + 1);
        let name = &w[start..eq];
        let before = start.checked_sub(1).map(|p| b[p]);
        let placed = match before {
            None => spaced,
            Some(c) => (spaced && (c.is_ascii_whitespace() || matches!(c, b'"' | b'\''))) || matches!(c, b':' | b'/'),
        };
        if name.is_empty() || name.starts_with('-') || !placed || env_style(name) {
            continue;
        }
        let s = secret_of(name);
        let e = value_end(b, eq + 1, b"&;,");
        if e > eq + 1 && secret_value(s, &w[eq + 1..e]) {
            cut.push((eq + 1, e));
        }
    }
}

/// Flags inside a word (a shell's script: `… --password=x …`, `--token x`).
fn flags(w: &str, cut: &mut Vec<(usize, usize)>) {
    if !w.bytes().any(|c| c.is_ascii_whitespace()) {
        return;
    }
    let b = w.as_bytes();
    let mut i = 0;
    let mut want: Option<Secret> = None;
    while i < b.len() {
        if b[i].is_ascii_whitespace() {
            i += 1;
            continue;
        }
        let end = b[i..].iter().position(|c| c.is_ascii_whitespace()).map_or(b.len(), |k| i + k);
        let tok = &w[i..end];
        let quoted = matches!(b[i], b'"' | b'\'');
        if let Some(s) = want.take() {
            if !tok.starts_with('-') {
                let (vs, ve) = if quoted { (i + 1, value_end(b, i + 1, b"")) } else { (i, value_end(b, i, b";|&)")) };
                if ve > vs && secret_value(s, &w[vs..ve]) {
                    cut.push((vs, ve));
                }
                i = end;
                continue;
            }
        }
        if tok.starts_with('-') && tok.len() > 2 {
            let (name, has_value) = match tok.split_once('=') {
                Some((n, _)) => (n, true),
                None => (tok, false),
            };
            let prop = name.strip_prefix("-D").filter(|_| !name.starts_with("--") && has_value);
            let s = secret_of(prop.unwrap_or(name));
            if name.len() > 2 && s != Secret::No && name[1..].bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_' | b'.')) {
                if has_value {
                    let v = i + name.len() + 1;
                    let v = if matches!(b.get(v), Some(b'"' | b'\'')) { v + 1 } else { v };
                    let e = value_end(b, v, b";|&)");
                    if e > v && secret_value(s, &w[v..e]) {
                        cut.push((v, e));
                    }
                } else {
                    want = Some(s);
                }
            }
        }
        i = end;
    }
}

/// Known tokens' prefixes (GitHub's, GitLab's, Slack's, Stripe's secret and
/// restricted keys, Google's API keys, npm's): what follows is masked
/// anywhere, the prefix kept (its kind).
const TOKEN_PREFIXES: [&str; 18] =
    ["ghp_", "gho_", "ghu_", "ghs_", "ghr_", "github_pat_", "glpat-", "xoxa-", "xoxb-", "xoxp-", "xoxr-", "xoxs-", "sk_live_", "sk_test_", "rk_live_", "rk_test_", "AIza", "npm_"];

/// Known tokens (TOKEN_PREFIXES, then 16 or more of A-Z a-z 0-9 `_` `-`),
/// at a word's start or after a character that isn't a letter or a digit.
fn tokens(b: &[u8], cut: &mut Vec<(usize, usize)>) {
    let tok = |c: u8| c.is_ascii_alphanumeric() || c == b'_' || c == b'-';
    let mut i = 0;
    while i < b.len() {
        // (Every prefix starts with one of these: most places are passed at once.)
        if !matches!(b[i], b'g' | b'x' | b's' | b'r' | b'A' | b'n') || (i > 0 && b[i - 1].is_ascii_alphanumeric()) {
            i += 1;
            continue;
        }
        let Some(p) = TOKEN_PREFIXES.iter().find(|p| b[i..].starts_with(p.as_bytes())) else {
            i += 1;
            continue;
        };
        let v = i + p.len();
        let e = b[v..].iter().position(|&c| !tok(c)).map_or(b.len(), |k| v + k);
        if e - v >= 16 {
            cut.push((v, e));
            i = e;
        } else {
            i += 1;
        }
    }
}

/// 40 of A-Z, a-z, 0-9, `/` and `+` from `i` with a capital, a small letter
/// and a digit: an AWS secret access key's shape.
fn aws_secret_shape(b: &[u8], i: usize) -> bool {
    let run = &b[i..];
    run.len() == 40
        && run.iter().all(|&c| c.is_ascii_alphanumeric() || c == b'/' || c == b'+')
        && run.iter().any(u8::is_ascii_uppercase)
        && run.iter().any(u8::is_ascii_lowercase)
        && run.iter().any(u8::is_ascii_digit)
}

/// AWS access key ids (`AKIA` and its kin, 16 more letters and digits: the
/// kind stays) and secret access keys (40 of A-Z, a-z, 0-9, `/` and `+`,
/// with a capital, a small letter and a digit, at most two `/` and not
/// from one: never a git hash, which is small hex, nor a path; after
/// `aws_secret_access_key` or `--secret-access-key` any `/` at all, the
/// flag's and the assignment's rules).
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
        if aws_secret_shape(run, 0) && run.iter().filter(|&&c| c == b'/').count() <= 2 && run[0] != b'/' {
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
        // One with no name before it (the shape alone).
        assert_eq!(m(&["echo", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", "x"]), ["echo", "***", "x"]);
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

    /// Part ENG-HIST4, the second review's finding 13: the shapes that went
    /// through whole, a line each (and the near miss beside it in
    /// `the_second_reviews_near_misses_stay`).
    #[test]
    fn the_second_reviews_shapes_are_masked() {
        // curl's user and password: after the first `:`; an API key as the
        // user (Stripe's `sk_live_…:`) masked whole.
        assert_eq!(m(&["curl", "-u", "alice:s3cret", "https://api.x"]), ["curl", "-u", "alice:***", "https://api.x"]);
        assert_eq!(m(&["curl", "--user", "alice:s3cret", "https://api.x"]), ["curl", "--user", "alice:***", "https://api.x"]);
        assert_eq!(m(&["curl", "--user=alice:s3cret", "https://api.x"]), ["curl", "--user=alice:***", "https://api.x"]);
        assert_eq!(m(&["curl", "-ualice:s3cret", "https://api.x"]), ["curl", "-ualice:***", "https://api.x"]);
        assert_eq!(m(&["curl", "-U", "proxyme:pw", "--proxy-user", "p2:pw2", "https://api.x"]), ["curl", "-U", "proxyme:***", "--proxy-user", "p2:***", "https://api.x"]);
        assert_eq!(m(&["curl", "-u", "sk_live_4eC39HqLyjWDarjtT1zdp7dc:", "https://api.stripe.com"]), ["curl", "-u", "***:", "https://api.stripe.com"]);
        // A registry's login -p (docker, podman, helm registry), twine's -p,
        // redis-cli's -a, zip's -P, 7-Zip's -pVALUE.
        assert_eq!(m(&["docker", "login", "-u", "me", "-p", "s3cret", "ghcr.io"]), ["docker", "login", "-u", "me", "-p", "***", "ghcr.io"]);
        assert_eq!(m(&["podman", "login", "-ps3cret", "quay.io"]), ["podman", "login", "-p***", "quay.io"]);
        assert_eq!(m(&["helm", "registry", "login", "-u", "me", "-p", "s3cret", "r.io"]), ["helm", "registry", "login", "-u", "me", "-p", "***", "r.io"]);
        assert_eq!(m(&["twine", "upload", "-u", "me", "-p", "pypi-AgEIcHlwaS5vcmc", "dist/*"]), ["twine", "upload", "-u", "me", "-p", "***", "dist/*"]);
        assert_eq!(m(&["redis-cli", "-h", "db", "-a", "s3cret", "PING"]), ["redis-cli", "-h", "db", "-a", "***", "PING"]);
        assert_eq!(m(&["zip", "-P", "s3cret", "out.zip", "a.txt"]), ["zip", "-P", "***", "out.zip", "a.txt"]);
        assert_eq!(m(&["7z", "a", "-ps3cret", "out.7z", "a.txt"]), ["7z", "a", "-p***", "out.7z", "a.txt"]);
        // A token as a URL's user (a known prefix, or 20 letters or more).
        assert_eq!(m(&["git", "clone", "https://ghp_abcdefghijklmnopqrstuvwxyz0123456789@github.com/o/r.git"]), ["git", "clone", "https://***@github.com/o/r.git"]);
        assert_eq!(m(&["git", "clone", "https://x0Ab9Cd8Ef7Gh6Ij5Kl4Mn3@git.example.net/o/r.git"]), ["git", "clone", "https://***@git.example.net/o/r.git"]);
        // JSON bodies.
        assert_eq!(m(&["curl", "-d", "{\"username\":\"me\",\"password\":\"hunter2\"}", "https://x.io"]), ["curl", "-d", "{\"username\":\"me\",\"password\":\"***\"}", "https://x.io"]);
        assert_eq!(m(&["curl", "-d", "{\"client_secret\": \"a\\\"b\", \"pin\": 1234, \"apiKey\":987}"]), ["curl", "-d", "{\"client_secret\": \"***\", \"pin\": 1234, \"apiKey\":***}"]);
        // libpq's conninfo, name=value in a spaced word.
        assert_eq!(m(&["psql", "host=db user=app password=s3cret dbname=x"]), ["psql", "host=db user=app password=*** dbname=x"]);
        // --passphrase, camelCase names, Java's -D properties.
        assert_eq!(m(&["gpg", "--batch", "--passphrase", "s3cret", "-d", "f.gpg"]), ["gpg", "--batch", "--passphrase", "***", "-d", "f.gpg"]);
        assert_eq!(m(&["tool", "--accessToken", "t", "--clientSecret=s", "--keyStorePassword", "p"]), ["tool", "--accessToken", "***", "--clientSecret=***", "--keyStorePassword", "***"]);
        assert_eq!(m(&["java", "-Dpassword=x", "-Djavax.net.ssl.keyStorePassword=y", "-jar", "a.jar"]), ["java", "-Dpassword=***", "-Djavax.net.ssl.keyStorePassword=***", "-jar", "a.jar"]);
        // Cookies: a header, curl's -b and --cookie with name=value.
        assert_eq!(m(&["curl", "-H", "Cookie: session=abc; theme=dark", "https://x.io"]), ["curl", "-H", "Cookie: ***", "https://x.io"]);
        assert_eq!(m(&["curl", "-b", "sid=abc", "--cookie", "a=b", "https://x.io"]), ["curl", "-b", "***", "--cookie", "***", "https://x.io"]);
        // kubectl's literals, npm's auth token, Azure's SAS signature.
        assert_eq!(m(&["kubectl", "create", "secret", "generic", "db", "--from-literal=password=s3cret", "--from-literal", "user=app"]), ["kubectl", "create", "secret", "generic", "db", "--from-literal=password=***", "--from-literal", "user=***"]);
        assert_eq!(m(&["npm", "config", "set", "//registry.npmjs.org/:_authToken=npm_abc123"]), ["npm", "config", "set", "//registry.npmjs.org/:_authToken=***"]);
        assert_eq!(m(&["curl", "https://acct.blob.core.windows.net/c/b?sv=2022-11-02&se=2026&sig=Zm9vYmFy%3D"]), ["curl", "https://acct.blob.core.windows.net/c/b?sv=2022-11-02&se=2026&sig=***"]);
        // Known tokens anywhere, their kind kept.
        assert_eq!(m(&["echo", "ghp_abcdefghijklmnopqrstuvwxyz0123456789"]), ["echo", "ghp_***"]);
        assert_eq!(m(&["sh", "-c", "export GH=github_pat_11ABCDEFG0123456789_abcdef; slack xoxb-1234567890-abcdefghij"]), ["sh", "-c", "export GH=github_pat_***; slack xoxb-***"]);
        assert_eq!(m(&["tool", "glpat-abcdefghij0123456789", "AIzaSyA1234567890abcdefghijklmnopqrstu"]), ["tool", "glpat-***", "AIza***"]);
        // AWS secret keys with three or more `/`, or a leading one, after
        // their names.
        assert_eq!(m(&["aws", "configure", "set", "aws_secret_access_key", "/Jalr/XUtn/FEMI/K7MDENG/bPxRfiCYEXAMPLE1"]), ["aws", "configure", "set", "aws_secret_access_key", "***"]);
        assert_eq!(m(&["tool", "--secret-access-key", "wJal/rXUt/nFEM/I/K7MDENGbPxRfiCYEXAMPLE1"]), ["tool", "--secret-access-key", "***"]);
        assert_eq!(m(&["sh", "-c", "printf '%s' aws_secret_access_key=wJal/rXUt/nFEM/I/K7MDENGbPxRfiCYEXAMPLE1 > c"]), ["sh", "-c", "printf '%s' aws_secret_access_key=*** > c"]);
        // A key whose value can't be told from a secret: masked.
        assert_eq!(m(&["tool", "--key", "Zm9vYmFyYmF6"]), ["tool", "--key", "***"]);
        assert_eq!(m(&["tool", "--pass", "hunter2"]), ["tool", "--pass", "***"]);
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

    /// Part ENG-HIST4, the second review's findings 13 and 14: what stays
    /// beside each new shape, and the review's false positives.
    #[test]
    fn the_second_reviews_near_misses_stay() {
        // A key that's a path, an S3 object's key, a file, a number.
        assert_eq!(m(&["aws", "s3api", "get-object", "--bucket", "b", "--key", "reports/2026/q4.csv", "out.csv"]), ["aws", "s3api", "get-object", "--bucket", "b", "--key", "reports/2026/q4.csv", "out.csv"]);
        assert_eq!(m(&["curl", "--key", "client.pem", "--cert", "c.pem", "https://x.io"]), ["curl", "--key", "client.pem", "--cert", "c.pem", "https://x.io"]);
        assert_eq!(m(&["openssl", "req", "-key", "private.pem", "-new"]), ["openssl", "req", "-key", "private.pem", "-new"]);
        assert_eq!(m(&["sort", "--key=2", "-k", "3,4", "f.txt"]), ["sort", "--key=2", "-k", "3,4", "f.txt"]);
        assert_eq!(m(&["tool", "--sort-key", "2", "--ssh-key", "~/.ssh/id_ed25519", "--key", "-"]), ["tool", "--sort-key", "2", "--ssh-key", "~/.ssh/id_ed25519", "--key", "-"]);
        // ffmpeg's -pass 1 (a small number), and its -passlogfile.
        assert_eq!(m(&["ffmpeg", "-i", "in.mp4", "-pass", "1", "-passlogfile", "log", "out.mp4"]), ["ffmpeg", "-i", "in.mp4", "-pass", "1", "-passlogfile", "log", "out.mp4"]);
        // `name:` inside a word (a redis key), in a script up to a blank.
        assert_eq!(m(&["redis-cli", "GET", "cache:key:42"]), ["redis-cli", "GET", "cache:key:42"]);
        assert_eq!(m(&["redis-cli", "GET", "user:token:7"]), ["redis-cli", "GET", "user:token:7"]);
        assert_eq!(m(&["sh", "-c", "echo token: abc; ls -la"]), ["sh", "-c", "echo token: ***; ls -la"]);
        // curl -u with a user alone (curl asks), -b a cookie file; -u and
        // -p of other programs (a user, a port).
        assert_eq!(m(&["curl", "-u", "alice", "-b", "cookies.txt", "https://x.io"]), ["curl", "-u", "alice", "-b", "cookies.txt", "https://x.io"]);
        assert_eq!(m(&["docker", "run", "-u", "1000", "-p", "8080:80", "nginx"]), ["docker", "run", "-u", "1000", "-p", "8080:80", "nginx"]);
        assert_eq!(m(&["mysql", "-u", "root", "--port=3306", "db"]), ["mysql", "-u", "root", "--port=3306", "db"]);
        // A URL's short user; JSON with no secret's name; a plain assignment.
        assert_eq!(m(&["git", "clone", "https://bob@git.example.net/o/r.git"]), ["git", "clone", "https://bob@git.example.net/o/r.git"]);
        assert_eq!(m(&["curl", "-d", "{\"username\":\"me\",\"keyboard\":\"us\",\"sort_key\":3}"]), ["curl", "-d", "{\"username\":\"me\",\"keyboard\":\"us\",\"sort_key\":3}"]);
        assert_eq!(m(&["psql", "host=db user=app dbname=x port=5432"]), ["psql", "host=db user=app dbname=x port=5432"]);
        // Words that start like a token but are short; a camelCase name
        // that isn't a secret's.
        assert_eq!(m(&["cat", "ghp_notes.txt", "sk_live_x"]), ["cat", "ghp_notes.txt", "sk_live_x"]);
        assert_eq!(m(&["tool", "--hotkey", "F5", "--monkeyBusiness", "1"]), ["tool", "--hotkey", "F5", "--monkeyBusiness", "1"]);
        // Java's -D property that isn't a secret's.
        assert_eq!(m(&["java", "-Dfile.encoding=UTF-8", "-Xmx2g"]), ["java", "-Dfile.encoding=UTF-8", "-Xmx2g"]);
        // An AWS-key-shaped path with slashes (no secret's name before it).
        assert_eq!(m(&["cat", "aaaa/bbbb/cccc/dddd/Eeee1/ffff/gggg/hhh1"]), ["cat", "aaaa/bbbb/cccc/dddd/Eeee1/ffff/gggg/hhh1"]);
        // kubectl's --from-file stays (a file).
        assert_eq!(m(&["kubectl", "create", "secret", "generic", "db", "--from-file=key=./k.pem"]), ["kubectl", "create", "secret", "generic", "db", "--from-file=key=./k.pem"]);
        // A yes or no is no secret (git's own config words, a flag's switch).
        assert_eq!(m(&["git", "-c", "log.showSignature=false", "log", "--use-token=true"]), ["git", "-c", "log.showSignature=false", "log", "--use-token=true"]);
    }
}
