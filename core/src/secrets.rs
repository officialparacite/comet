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

#[cfg(test)]
thread_local! {
    /// (Tests) Makes masking panic where it says (1: in `mask`'s words, 2:
    /// in picture.rs `hide_values`), as a bug would.
    pub(crate) static FAIL: std::cell::Cell<u8> = const { std::cell::Cell::new(0) };
}

/// What a command line of `n` words reads when masking it failed: every
/// word masked (nothing of it can be trusted to be no secret).
pub fn masked_whole(n: usize) -> Vec<String> {
    vec![MASK.to_string(); n]
}

/// `f` run as masking runs (part ENG-HIST5, the third review's finding 1: a
/// `%` before a character of several bytes panicked serve's thread, and
/// serve with it): a panic in it, whatever its cause, is caught here and
/// never reaches the thread that asked (serve's), and its message, which
/// could quote the words, is never printed. None then: the caller masks the
/// whole command line. Each one is counted since serve started with its
/// place in the source (part ENG-HIST6, the fourth review's findings 1 and
/// 2: caught.rs, serve's status and `doctor`), and serve's log says so once
/// a minute at most.
pub fn caught<T>(f: impl FnOnce() -> T + std::panic::UnwindSafe) -> Option<T> {
    crate::caught::guarded(crate::caught::Where::Masking, f)
}

/// Programs that mean a password by an attached `-pVALUE` (mysql's family,
/// 7-Zip's, RAR's); sshpass means one by `-p VALUE` too.
const ATTACHED_P: [&str; 17] = [
    "mysql", "mysqldump", "mysqladmin", "mysqlimport", "mysqlcheck", "mysqlshow", "mysqlpump", "mysqlbinlog", "mariadb", "mariadb-dump", "mariadb-admin", "sshpass", "7z", "7za", "7zz", "unrar", "rar",
];

/// Programs whose `login` takes a password as `-p VALUE` (or `-pVALUE`).
const LOGIN_P: [&str; 8] = ["docker", "podman", "nerdctl", "buildah", "skopeo", "oras", "helm", "finch"];

/// A program's own flags that take a password as the next word (a short
/// one attached too): twine's `-p`, redis-cli's `-a`, zip's and unzip's
/// `-P`, ssh-keygen's new and old passphrases `-N` and `-P`; keytool's and
/// jarsigner's store and key passwords, mongosh's `-p`, doctl's `-t` (its
/// token), openssl's `-k` and its `-pass`, `-passin` and `-passout` (part
/// ENG-HIST6, the fourth review's finding 5).
const PASSWORD_FLAGS: [(&str, &[&str]); 13] = [
    ("twine", &["-p"]),
    ("redis-cli", &["-a"]),
    ("zip", &["-P"]),
    ("unzip", &["-P"]),
    ("zipcloak", &["-P"]),
    ("ssh-keygen", &["-N", "-P"]),
    ("keytool", &["-storepass", "-keypass", "-srcstorepass", "-deststorepass", "-srckeypass", "-destkeypass", "-new"]),
    ("jarsigner", &["-storepass", "-keypass"]),
    ("mongosh", &["-p"]),
    ("mongo", &["-p"]),
    ("doctl", &["-t"]),
    ("openssl", &["-k", "-pass", "-passin", "-passout", "-hmac", "-K", "-macopt"]),
    // (curl's TLS-SRP passwords, openssl's HMAC key, raw key and a MAC's
    // key: the fifth review's finding 6.)
    ("curl", &["--tlspassword", "--proxy-tlspassword"]),
];

/// A program's password flags that depend on its subcommand: macOS's
/// `security` (`-w` adding a password; `-p` unlocking, making a keychain or
/// setting its password, with `-o` the old one; `-P` an import's or export's
/// passphrase; `-k` the keychain's password setting a partition list; its
/// other subcommands' `-w`, `-p` and `-k` are a switch, a policy and a
/// keychain), poetry's `publish -p`, az's `login -p` (part ENG-HIST6, the
/// fourth review's finding 5).
fn sub_flags(prog: &str, argv: &[String]) -> &'static [&'static str] {
    let has = |w: &str| argv.iter().skip(1).any(|a| a == w);
    match prog {
        "security" => match argv.iter().skip(1).find(|a| !a.starts_with('-')).map(String::as_str) {
            // (`-X`: the password in hex, the fifth review's finding 6.)
            Some("add-generic-password" | "add-internet-password") => &["-w", "-X"],
            Some("unlock-keychain" | "create-keychain") => &["-p"],
            Some("set-keychain-password") => &["-o", "-p"],
            Some("import" | "export") => &["-P"],
            Some("set-key-partition-list" | "set-generic-password-partition-list" | "set-internet-password-partition-list") => &["-k"],
            _ => &[],
        },
        // (Its subcommand: `poetry run publish -p 8080` is no publish, the
        // fifth review's finding 4.)
        "poetry" if argv.iter().skip(1).find(|a| !a.starts_with('-')).is_some_and(|a| a == "publish") => &["-p"],
        "az" if has("login") => &["-p"],
        _ => &[],
    }
}

/// vault's flags that take a value, written `-flag value` too (Go's flags):
/// after `login`, the word after one is its value, not a token (the fifth
/// review's finding 4: a server's URL and an auth method were masked).
/// `-mfa`'s (a passcode) stays masked.
const VAULT_FLAGS: [&str; 16] = ["address", "agent-address", "method", "path", "namespace", "ns", "format", "field", "ca-cert", "ca-path", "client-cert", "client-key", "tls-server-name", "wrap-ttl", "header", "policy-override"];

/// curl's short switches, which take no value: in a cluster (`-ksSL`) they
/// come before the one that does, whose value is the rest of the word or
/// the next one (part ENG-HIST6, the fourth review's finding 3: `-omenu`'s
/// `u` was read as `-u`).
const CURL_SWITCHES: &[u8] = b"#0123456aBfgGIijJklLMnNOpqRsSvVZ:";

/// Flags whose name ends like a secret's but that take no value (wget's
/// `--keep-session-cookies` and `--ask-password`, curl's
/// `--junk-session-cookies`, npm's `--always-auth`): the word after them is
/// their command's own (the fourth review's finding 4); ansible's prompts
/// and mysql's `--skip-password` (the fifth review's finding 5). In a
/// script's words too (`flags`).
const SWITCHES: [&str; 11] = [
    "--keep-session-cookies", "--junk-session-cookies", "--ask-password", "--always-auth", "--ask-pass", "--ask-become-pass", "--ask-vault-pass", "--ask-vault-password", "--ask-sudo-pass", "--ask-su-pass", "--skip-password",
];

/// Authorization schemes kept in front of their masked value.
const SCHEMES: [&str; 7] = ["bearer", "basic", "token", "digest", "negotiate", "aws4-hmac-sha256", "bot"];

/// A name's last part that makes it a secret's (`--api-token`,
/// `access_token`, `X-Amz-Signature`, `clientSecret`, `keyStorePassword`,
/// Azure's `sig`, a `Cookie`, ffmpeg's `-cookies`, curl's
/// `--oauth2-bearer`).
const SECRET_PARTS: [&str; 17] = ["password", "passwd", "passphrase", "pass", "token", "secret", "apikey", "signature", "sig", "credential", "credentials", "auth", "pwd", "cookie", "cookies", "authorization", "bearer"];

/// Whole names that are secrets' though their last part isn't (AWS Secrets
/// Manager's `--secret-string` and `--secret-binary`).
const SECRET_NAMES: [&str; 2] = ["secret-string", "secret-binary"];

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
    if SECRET_NAMES.contains(&low.as_str()) {
        return Secret::Yes;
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
/// and a flag's or a header's value in the word after it; every word masked
/// if masking it failed (`caught`).
pub fn mask(argv: &[String]) -> Vec<String> {
    caught(|| masked(argv)).unwrap_or_else(|| masked_whole(argv.len()))
}

/// One word's secrets masked where they sit in it (`word_masked`); the word
/// masked whole if that failed (`caught`).
pub fn mask_word(w: &str) -> String {
    caught(|| word_masked(w)).unwrap_or_else(|| MASK.to_string())
}

/// `mask`'s work (a panic in it is `mask`'s to catch).
fn masked(argv: &[String]) -> Vec<String> {
    masked_at(argv, 0)
}

/// Scripts in scripts deeper than this (`bash -c "zsh -c '…'"`, …) are
/// masked whole.
const MAX_SCRIPTS: usize = 8;

/// A command line masked, inside `depth` shells' scripts: the program's
/// rules from its own name on, past the programs that run it (`sudo -u me
/// mysql -pX`, `env A=1 nice -n 5 curl -u a:b …`: shell.rs
/// `command_start`), whose own words get the rules every word gets; and in
/// each shell's script (`bash -c S`, wherever the shell is: shell.rs
/// `scripts`), each command's own (part ENG-HIST7, the fifth review's
/// finding 1: `zsh -c 'cd /w/p && security unlock-keychain -p s3cret k'`
/// stayed whole, and agents run every command so).
fn masked_at(argv: &[String], depth: usize) -> Vec<String> {
    let k = crate::shell::command_start(argv);
    let mut out: Vec<String> = argv[..k].iter().map(|w| word_masked(w)).collect();
    out.extend(rules(&argv[k..]));
    for s in crate::shell::scripts(argv) {
        // (A rule's own masking of the word, which a script's reading
        // can't place: the word whole.)
        out[s] = match depth < MAX_SCRIPTS && out[s] == word_masked(&argv[s]) {
            true => script_masked(&argv[s], depth + 1),
            false => MASK.to_string(),
        };
    }
    out
}

/// A shell's script with each of its commands masked by its program's rules
/// where its words sit (inside their quotes: shell.rs reads it as sh does),
/// and what lies between them (a redirection's target, a here-string, a
/// here-document's body, a comment) by every word's rules, as the whole
/// script was before; masked whole if it can't be read (a quote or a `$(`
/// left open: fail closed).
fn script_masked(script: &str, depth: usize) -> String {
    let Some(cmds) = crate::shell::commands(script) else { return MASK.to_string() };
    let mut edits: Vec<(usize, usize, String)> = Vec::new();
    let mut taken: Vec<(usize, usize)> = Vec::new();
    for c in &cmds {
        let words: Vec<String> = c.words.iter().map(|w| w.value.clone()).collect();
        for (w, o) in c.words.iter().zip(masked_at(&words, depth)) {
            taken.push((w.at.0 as usize, w.at.1 as usize));
            if o != w.value {
                edits.extend(self::edits(w, &o));
            }
        }
    }
    for (s, e) in outside(&joined(cuts(script)), &joined(taken)) {
        edits.push((s, e, MASK.to_string()));
    }
    edited(script, edits).unwrap_or_else(|| MASK.to_string())
}

/// Ranges sorted, those that overlap or touch made one.
fn joined(mut r: Vec<(usize, usize)>) -> Vec<(usize, usize)> {
    r.sort_unstable();
    let mut out: Vec<(usize, usize)> = Vec::with_capacity(r.len());
    for (s, e) in r {
        match out.last_mut() {
            Some(l) if s <= l.1 => l.1 = l.1.max(e),
            _ => out.push((s, e)),
        }
    }
    out
}

/// The parts of `a`'s ranges outside every range of `b` (both `joined`).
fn outside(a: &[(usize, usize)], b: &[(usize, usize)]) -> Vec<(usize, usize)> {
    let mut out = Vec::new();
    let mut j = 0;
    for &(s, e) in a {
        while b.get(j).is_some_and(|r| r.1 <= s) {
            j += 1;
        }
        let mut at = s;
        for &(bs, be) in b[j..].iter().take_while(|r| r.0 < e) {
            if bs > at {
                out.push((at, bs));
            }
            at = at.max(be);
        }
        if at < e {
            out.push((at, e));
        }
    }
    out
}

/// Where a word of a script changed, masked: the script's bytes of each
/// range of its value a MASK stands for in `o` (its kept text between them
/// stays as the script has it, its quotes with it), each to read MASK; the
/// whole word if `o` can't be laid over its value so.
fn edits(w: &crate::shell::Word, o: &str) -> Vec<(usize, usize, String)> {
    match cut_ranges(&w.value, o) {
        Some(r) => r.into_iter().map(|(a, b)| (w.src[a].0 as usize, w.src[b - 1].1 as usize, MASK.to_string())).collect(),
        None => vec![(w.at.0 as usize, w.at.1 as usize, MASK.to_string())],
    }
}

/// The ranges of `v` that read MASK in `o` (`v` masked: each MASK stands
/// for a range of one byte or more, what's between them kept), the earliest
/// that fit: a kept part is the text after a MASK, which a secret's value
/// doesn't hold (a quote, `&`, a blank, `@`). None if `o` isn't so.
fn cut_ranges(v: &str, o: &str) -> Option<Vec<(usize, usize)>> {
    let kept: Vec<&str> = o.split(MASK).collect();
    let (first, last) = (kept[0], kept[kept.len() - 1]);
    if kept.len() < 2 || !v.starts_with(first) || !v.ends_with(last) || v.len() < first.len() + last.len() {
        return None;
    }
    let end = v.len() - last.len();
    let mut at = first.len();
    let mut out = Vec::with_capacity(kept.len() - 1);
    for part in &kept[1..kept.len() - 1] {
        let mut from = at + 1;
        while from < end && !v.is_char_boundary(from) {
            from += 1;
        }
        let p = from + v.get(from..end)?.find(part)?;
        out.push((at, p));
        at = p + part.len();
    }
    if at >= end {
        return None;
    }
    out.push((at, end));
    Some(out)
}

/// `script` with each edit made; edits that overlap (a word and a command
/// inside it, `"$(…)"`) masked together. None if one doesn't fall where a
/// character starts (it can't: masked whole all the same).
fn edited(script: &str, mut edits: Vec<(usize, usize, String)>) -> Option<String> {
    edits.sort_by_key(|e| (e.0, e.1));
    let mut joined: Vec<(usize, usize, String)> = Vec::with_capacity(edits.len());
    for e in edits {
        match joined.last_mut() {
            Some(j) if e.0 < j.1 => {
                j.1 = j.1.max(e.1);
                j.2 = MASK.to_string();
            }
            _ => joined.push(e),
        }
    }
    let mut out = String::with_capacity(script.len());
    let mut at = 0;
    for (s, e, r) in joined {
        out.push_str(script.get(at..s)?);
        out.push_str(&r);
        at = e;
    }
    out.push_str(script.get(at..)?);
    Some(out)
}

/// A command's own masking, its program `argv[0]` (`masked_at`'s, past what
/// runs it).
fn rules(argv: &[String]) -> Vec<String> {
    let prog = argv.first().map(|a| a.rsplit('/').next().unwrap_or(a).to_string()).unwrap_or_default();
    let attached_p = ATTACHED_P.contains(&prog.as_str());
    let login = LOGIN_P.contains(&prog.as_str()) && argv.iter().skip(1).any(|w| w == "login");
    let own_flags: &[&str] = PASSWORD_FLAGS.iter().find(|(p, _)| *p == prog).map_or(&[], |(_, f)| *f);
    let login_flags: &[&str] = if login { &["-p"] } else { &[] };
    let sub = sub_flags(&prog, argv);
    // (openssl's flags are words: `-kfile` is a flag of its own, not `-k`'s value.)
    let attaches = !matches!(prog.as_str(), "openssl" | "keytool" | "jarsigner");
    let curl = prog == "curl";
    // HTTPie's and xh's `-a user:password` (curl's `-u` by another name).
    let httpie = matches!(prog.as_str(), "http" | "https" | "xh" | "xhs");
    // `vault login TOKEN`: as cargo login's.
    let vault_login = (prog == "vault").then(|| argv.iter().skip(1).position(|w| !w.starts_with('-')).map(|k| k + 1)).flatten().filter(|&k| argv[k] == "login");
    // `htpasswd -b FILE USER PASSWORD` (`-nb USER PASSWORD`): its last word.
    let htpasswd_b = (prog == "htpasswd" && argv.iter().skip(1).any(|w| w.starts_with('-') && !w.starts_with("--") && w.contains('b'))).then(|| argv.iter().rposition(|w| !w.starts_with('-'))).flatten().filter(|&k| k > 0);
    let aws_set = prog == "aws" && argv.get(1).is_some_and(|w| w == "configure") && argv.get(2).is_some_and(|w| w == "set");
    // `cargo login TOKEN` (`cargo +nightly login`): every word after `login`
    // that isn't a flag (the third review's finding 12).
    let cargo_login = (prog == "cargo").then(|| argv.iter().skip(1).position(|w| !w.starts_with('+') && !w.starts_with('-')).map(|k| k + 1)).flatten().filter(|&k| argv[k] == "login");
    // `gh secret set NAME --body VALUE` (or `-b VALUE`).
    let gh_secret = prog == "gh" && argv.get(1).is_some_and(|w| w == "secret") && argv.get(2).is_some_and(|w| w == "set");
    // A config's value under a secret's key: `npm|pnpm|yarn config set KEY
    // VALUE`, `npm set KEY VALUE`, `poetry config KEY VALUE` (and
    // `http-basic.NAME USER PASSWORD`'s password): the key's place, and
    // whether its second value is the secret one.
    let config = config_key(&prog, argv);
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
                    Want::Flag(s) if !secret_value(s, w) => out.push(word_masked(w)),
                    Want::User => out.push(user_masked(w)),
                    Want::Cert => out.push(cert_masked(w)),
                    Want::Cookie if !w.contains('=') => out.push(word_masked(w)),
                    Want::Literal => out.push(literal_masked(w)),
                    Want::HttpAuth => out.push(httpie_auth(w)),
                    Want::OpensslPass => out.push(openssl_pass(w)),
                    Want::MacOpt => out.push(macopt_masked(w)),
                    _ => out.push(MASK.to_string()),
                }
                continue;
            }
        }
        if i == 0 {
            out.push(word_masked(w));
            continue;
        }
        // RAR's `-hpVALUE` (names encrypted too: the fifth review's finding 6).
        if matches!(prog.as_str(), "rar" | "unrar") && w.starts_with("-hp") && w.len() > 3 {
            out.push(format!("-hp{MASK}"));
            continue;
        }
        // mysql's -pVALUE (and sshpass's -pVALUE and -p VALUE, 7-Zip's).
        if attached_p && w.starts_with("-p") && !w.starts_with("--") {
            match w.len() > 2 {
                // RAR's `-p-`: never ask for a password (the fifth review's finding 4).
                true if w == "-p-" && matches!(prog.as_str(), "unrar" | "rar") => out.push(w.clone()),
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
        // -p, redis-cli's -a, zip's -P, ssh-keygen's -N and -P, keytool's
        // -storepass, security's by its subcommand: the next word, or a short
        // one's attached (`-pVALUE`; a long one never: keytool's
        // `-storepasswd` is a command).
        if let Some(f) = own_flags.iter().chain(login_flags).chain(sub).find(|f| w == **f || (attaches && f.len() == 2 && w.len() > 2 && w.starts_with(**f) && !w.starts_with("--"))) {
            let openssl = prog == "openssl" && f.starts_with("-pass");
            let macopt = prog == "openssl" && *f == "-macopt";
            // az's `-p`: a password, or a service principal's certificate,
            // a file that's plainly one kept (the fifth review's finding 4).
            let az = prog == "az";
            match w == f {
                true => {
                    out.push(w.clone());
                    want = Some(if openssl {
                        Want::OpensslPass
                    } else if macopt {
                        Want::MacOpt
                    } else if az {
                        Want::Flag(Secret::NamedKey)
                    } else {
                        Want::Always
                    });
                }
                false if az && !secret_value(Secret::NamedKey, &w[f.len()..]) => out.push(word_masked(w)),
                false => out.push(format!("{f}{MASK}")),
            }
            continue;
        }
        // vault login's token (not a flag's value: `-address URL`),
        // htpasswd -b's password (its last word).
        if vault_login.is_some_and(|k| i > k) && !w.starts_with('-') && !w.contains('=') {
            let before = &argv[i - 1];
            let valued = before.starts_with('-') && !before.contains('=') && VAULT_FLAGS.contains(&before.trim_start_matches('-'));
            out.push(if valued { word_masked(w) } else { MASK.to_string() });
            continue;
        }
        if htpasswd_b == Some(i) {
            out.push(MASK.to_string());
            continue;
        }
        // HTTPie's `-a user:password`, `--auth`, attached; a value with no
        // `:` is a token (`-A bearer -a TOKEN`) or a user it asks for: masked.
        if httpie {
            if w == "-a" || w == "--auth" {
                out.push(w.clone());
                want = Some(Want::HttpAuth);
                continue;
            }
            if let Some(v) = w.strip_prefix("--auth=").or_else(|| w.strip_prefix("-a").filter(|v| !v.is_empty() && !w.starts_with("--"))) {
                let name = &w[..w.len() - v.len()];
                out.push(format!("{name}{}", httpie_auth(v)));
                continue;
            }
            if let Some(p) = httpie_cluster(w) {
                match p + 1 == w.len() {
                    true => {
                        out.push(w.clone());
                        want = Some(Want::HttpAuth);
                    }
                    false => out.push(format!("{}{}", &w[..=p], httpie_auth(&w[p + 1..]))),
                }
                continue;
            }
        }
        // cargo login's token.
        if cargo_login.is_some_and(|k| i > k) && !w.starts_with('-') {
            out.push(MASK.to_string());
            continue;
        }
        // gh secret set's value.
        if gh_secret {
            if w == "--body" || w == "-b" {
                out.push(w.clone());
                want = Some(Want::Always);
                continue;
            }
            if let Some(f) = ["--body=", "-b"].iter().find(|f| w.len() > f.len() && w.starts_with(**f) && (f.starts_with("--") || !w.starts_with("--"))) {
                out.push(format!("{f}{MASK}"));
                continue;
            }
        }
        // A config's secret value (a yes or no isn't one: `npm config set
        // always-auth true`, the fourth review's finding 4).
        if let Some((k, basic, kind)) = config {
            if i > k && !w.starts_with('-') && argv[k + 1..i].iter().filter(|v| !v.starts_with('-')).count() == basic as usize {
                out.push(if basic || secret_value(kind, w) { MASK.to_string() } else { w.clone() });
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
            // `-u` in a cluster of short switches too (`-ku`, `-sSu`,
            // `-fsSLu`, `-kuadmin:x`: the third review's finding 12), `-E` a
            // certificate's (`-kE c.pem:pw`) and `-b` cookies (`-kb a=b`: the
            // fourth review's finding 5): what follows it, in the word or the
            // next one. Only curl's switches come before it (`-omenu` is
            // `-o menu`: the fourth review's finding 3).
            if let Some((p, c)) = cluster(w) {
                let (rest, whole) = (&w[p + 1..], p + 1 == w.len());
                match (c, whole) {
                    (b'u' | b'U', true) => want = Some(Want::User),
                    (b'E', true) => want = Some(Want::Cert),
                    (_, true) => want = Some(Want::Cookie),
                    _ => {}
                }
                match (c, whole) {
                    (_, true) => out.push(w.clone()),
                    (b'u' | b'U', false) => out.push(format!("{}{}", &w[..p + 1], user_masked(rest))),
                    (b'E', false) => out.push(format!("{}{}", &w[..p + 1], cert_masked(rest))),
                    (_, false) => out.push(format!("{}{}", &w[..p + 1], if rest.contains('=') { MASK.to_string() } else { word_masked(rest) })),
                }
                continue;
            }
            // A client certificate's password, after its first `:`
            // (`--cert c.pem:pw`, `-E c.pem:pw`, `--proxy-cert`).
            if matches!(w.as_str(), "-E" | "--cert" | "--proxy-cert") {
                out.push(w.clone());
                want = Some(Want::Cert);
                continue;
            }
            if let Some(v) = w.strip_prefix("--cert=").or_else(|| w.strip_prefix("--proxy-cert=")).or_else(|| w.strip_prefix("-E").filter(|v| !v.is_empty() && !v.starts_with('-'))) {
                let name = &w[..w.len() - v.len()];
                out.push(format!("{name}{}", cert_masked(v)));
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
                    Some(_) => out.push(word_masked(w)),
                    // A switch named like a secret: no value to mask.
                    None if SWITCHES.contains(&name) => out.push(w.clone()),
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
        out.push(word_masked(w));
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
    /// curl's `--cert`: a password after its first `:`.
    Cert,
    /// kubectl's `--from-literal KEY=VALUE`.
    Literal,
    /// HTTPie's `-a`: after the first `:`, or whole.
    HttpAuth,
    /// openssl's `-pass`, `-passin`, `-passout`: `pass:VALUE`'s value.
    OpensslPass,
    /// openssl's `-macopt`: `key:VALUE`'s and `hexkey:VALUE`'s value.
    MacOpt,
}

/// HTTPie's `user:password`: the password masked; with no `:`, a token or
/// a user (it asks): masked whole, as they can't be told apart.
fn httpie_auth(v: &str) -> String {
    match v.split_once(':') {
        Some((u, p)) if !p.is_empty() && !u.is_empty() => format!("{u}:{MASK}"),
        _ => MASK.to_string(),
    }
}

/// openssl's password argument: `pass:VALUE` masked after `pass:`;
/// `env:VAR`, `file:PATH`, `fd:N` and `stdin` name where it is and stay;
/// anything else masked.
fn openssl_pass(v: &str) -> String {
    if v.starts_with("pass:") {
        format!("pass:{MASK}")
    } else if ["env:", "file:", "fd:"].iter().any(|p| v.starts_with(p)) || v == "stdin" {
        v.to_string()
    } else {
        MASK.to_string()
    }
}

/// openssl's `-macopt OPT:VALUE`: a key's value masked (`key:`, `hexkey:`),
/// another option's kept (`digest:SHA256`).
fn macopt_masked(v: &str) -> String {
    match v.split_once(':') {
        Some((k @ ("key" | "hexkey"), _)) => format!("{k}:{MASK}"),
        _ => word_masked(v),
    }
}

/// HTTPie's and xh's short switches, which take no value: a cluster of them
/// ending in `a` (`-Fa user:pw`, `-vFauser:pw`) is `-a`'s (the fifth
/// review's finding 6).
const HTTPIE_SWITCHES: &[u8] = b"vhbmFIdcSqjfx46";

/// Where `-a` sits in a cluster of HTTPie's switches (`-Fa`, `-vFa…`).
fn httpie_cluster(w: &str) -> Option<usize> {
    let b = w.as_bytes();
    if b.len() < 3 || b[0] != b'-' || b[1] == b'-' {
        return None;
    }
    let p = b[1..].iter().position(|c| !HTTPIE_SWITCHES.contains(c))? + 1;
    (p >= 2 && b[p] == b'a').then_some(p)
}

/// curl's `user:password`: the password masked; `user:` alone (an API key
/// as the user, Stripe's `sk_live_…:`) the user masked; `user` alone (curl
/// asks) as it is.
fn user_masked(v: &str) -> String {
    match v.split_once(':') {
        Some((u, p)) if !p.is_empty() => format!("{u}:{MASK}"),
        Some(_) => format!("{MASK}:"),
        None => word_masked(v),
    }
}

/// Where curl's `-u` (or `-U`, `-E`, `-b`) sits in a cluster of short
/// flags (`-ku`, `-sSu`, `-kuadmin:x`, `-kE`), and which: every one before
/// it one of curl's switches (CURL_SWITCHES). Another flag that takes a
/// value (`-o`, `-d`, `-H`, ...) ends the cluster: the rest is its value.
fn cluster(w: &str) -> Option<(usize, u8)> {
    let b = w.as_bytes();
    if b.len() < 3 || b[0] != b'-' || b[1] == b'-' {
        return None;
    }
    let p = b[1..].iter().position(|c| !CURL_SWITCHES.contains(c))? + 1;
    matches!(b[p], b'u' | b'U' | b'E' | b'b').then_some((p, b[p]))
}

/// curl's `certificate[:password]`: the password masked.
fn cert_masked(v: &str) -> String {
    match v.split_once(':') {
        Some((c, p)) if !p.is_empty() => format!("{c}:{MASK}"),
        _ => word_masked(v),
    }
}

/// A config-setting command's key: its place, and whether its secret is the
/// second value (poetry's `http-basic.NAME USER PASSWORD`); None: no such
/// command, or the key isn't a secret's (any of its parts: `_auth`,
/// `_authToken`, `pypi-token.pypi`).
fn config_key(prog: &str, argv: &[String]) -> Option<(usize, bool, Secret)> {
    let word = |k: usize| argv.get(k).map(String::as_str);
    let after = match (prog, word(1), word(2)) {
        ("npm" | "pnpm" | "yarn", Some("config"), Some("set")) => 3,
        ("npm", Some("set"), _) => 2,
        ("poetry", Some("config"), _) => 2,
        _ => return None,
    };
    let k = (after..argv.len()).find(|&k| !argv[k].starts_with('-'))?;
    let key = &argv[k];
    let basic = prog == "poetry" && key.starts_with("http-basic.");
    let secret = secret_name(key) || parts(key).iter().any(|p| SECRET_PARTS.contains(&p.as_str()));
    // (Its value's kind: its name's, or a secret's for a part of one.)
    let kind = match secret_of(key) {
        Secret::No => Secret::Yes,
        s => s,
    };
    (basic || secret).then_some((k, basic, kind))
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
fn word_masked(w: &str) -> String {
    #[cfg(test)]
    if FAIL.with(std::cell::Cell::get) == 1 {
        panic!("a planted panic while masking {w:?}");
    }
    cut_out(w, cuts(w))
}

/// The ranges of `w` its secrets' values take (start, end), found in one
/// pass each (`word_masked`'s).
fn cuts(w: &str) -> Vec<(usize, usize)> {
    let b = w.as_bytes();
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
    cut
}

/// `w` with each range of `cut` reading MASK (ranges that overlap, once).
fn cut_out(w: &str, mut cut: Vec<(usize, usize)>) -> String {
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

/// A query's name or value with its %-escapes read (`X%2DAmz%2DSignature`):
/// a `%` and two ASCII hex digits, read as bytes (part ENG-HIST5, the third
/// review's finding 1: `%€` sliced a character's bytes and panicked); any
/// other `%` stays as it is.
fn percent_decoded(s: &str) -> String {
    let b = s.as_bytes();
    if !b.contains(&b'%') {
        return s.to_string();
    }
    let hex = |c: u8| match c {
        b'0'..=b'9' => Some(c - b'0'),
        b'a'..=b'f' => Some(c - b'a' + 10),
        b'A'..=b'F' => Some(c - b'A' + 10),
        _ => None,
    };
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let (Some(h), Some(l)) = (hex(b[i + 1]), hex(b[i + 2])) {
                out.push(h << 4 | l);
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
        // (After a flag's own `=` too: terraform's `-var=db_password=x`,
        // the third review's finding 12.)
        let after_flag = before == Some(b'=') && b[0] == b'-' && !w[..start - 1].contains('=');
        let placed = match before {
            None => spaced,
            Some(c) => (spaced && (c.is_ascii_whitespace() || matches!(c, b'"' | b'\''))) || matches!(c, b':' | b'/') || after_flag,
        };
        if name.is_empty() || name.starts_with('-') || !placed || env_style(name) {
            continue;
        }
        let s = secret_of(name);
        // A value in quotes runs to its closing quote (libpq's
        // `password='s3 cret'`: the third review's finding 12).
        let (v, e) = match b.get(eq + 1) {
            Some(&q) if q == b'"' || q == b'\'' => (eq + 2, quote_end(b, eq + 1)),
            _ => (eq + 1, value_end(b, eq + 1, b"&;,")),
        };
        if e > v && secret_value(s, &w[v..e]) {
            cut.push((v, e));
        }
    }
}

/// Where a value in quotes that opens at `open` closes (its quote's place,
/// past escaped ones), or the word's end.
fn quote_end(b: &[u8], open: usize) -> usize {
    let q = b[open];
    let mut e = open + 1;
    while e < b.len() && b[e] != q {
        e += if b[e] == b'\\' { 2 } else { 1 };
    }
    e.min(b.len())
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
                let (vs, ve) = if quoted { (i + 1, quote_end(b, i)) } else { (i, value_end(b, i, b";|&)")) };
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
                    let (v, e) = match b.get(v) {
                        Some(b'"' | b'\'') => (v + 1, quote_end(b, v)),
                        _ => (v, value_end(b, v, b";|&)")),
                    };
                    if e > v && secret_value(s, &w[v..e]) {
                        cut.push((v, e));
                    }
                } else if !SWITCHES.contains(&name) {
                    // (A switch named like a secret takes no value: the
                    // fifth review's finding 5.)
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

    /// `words` masked; and (part ENG-HIST7, the fifth review's finding 1)
    /// the same line as a shell's script, run every way an agent's or a
    /// person's command reaches one (`bash -c`, `zsh -c`, `sh -c`, `env … sh
    /// -c`, `sudo sh -c`, `xargs sh -c`, and inside a longer script with
    /// redirections): what each of its words reads back as from the masked
    /// script is what the line's own masking reads.
    fn m(words: &[&str]) -> Vec<String> {
        let argv: Vec<String> = words.iter().map(|w| w.to_string()).collect();
        let direct = mask(&argv);
        let line = quoted(&argv);
        assert_eq!(read_back(&line, 0), argv, "the script {line:?} reads back as its words");
        for (wrap, at) in wrapped(&line) {
            let out = mask(&wrap);
            let n = wrap.len() - 1;
            assert_eq!(out[..n], wrap[..n], "{wrap:?}: the words around the script stay");
            assert_eq!(read_back(&out[n], at), direct, "{wrap:?} masked as {:?}", out[n]);
        }
        direct
    }

    /// A command line as a shell's script reads it: each word bare when it
    /// can be, else in single quotes.
    fn quoted(argv: &[String]) -> String {
        let bare = |w: &str| !w.is_empty() && w.bytes().all(|c| c.is_ascii_alphanumeric() || b"_@%+=:,./-".contains(&c));
        argv.iter().map(|w| if bare(w) { w.clone() } else { format!("'{}'", w.replace('\'', "'\\''")) }).collect::<Vec<_>>().join(" ")
    }

    /// The words of a script's command number `at`, as it reads them.
    fn read_back(script: &str, at: usize) -> Vec<String> {
        let cmds = crate::shell::commands(script).unwrap_or_else(|| panic!("{script:?} can't be read"));
        cmds[at].words.iter().map(|w| w.value.clone()).collect()
    }

    /// Each way a command reaches a shell's script, and which of the
    /// script's commands it is there.
    fn wrapped(line: &str) -> Vec<(Vec<String>, usize)> {
        let v = |w: &[&str]| w.iter().map(|w| w.to_string()).collect::<Vec<_>>();
        vec![
            ([v(&["bash", "-c"]), vec![line.to_string()]].concat(), 0),
            ([v(&["zsh", "-c"]), vec![line.to_string()]].concat(), 0),
            ([v(&["sh", "-c"]), vec![line.to_string()]].concat(), 0),
            ([v(&["/usr/bin/env", "LC_ALL=C", "sh", "-c"]), vec![line.to_string()]].concat(), 0),
            ([v(&["sudo", "-u", "me", "sh", "-c"]), vec![line.to_string()]].concat(), 0),
            ([v(&["xargs", "-n1", "sh", "-c"]), vec![line.to_string()]].concat(), 0),
            ([v(&["zsh", "-c"]), vec![format!("cd /w/p && {line} > /tmp/out.txt 2>&1; echo done")]].concat(), 1),
            ([v(&["bash", "-lc"]), vec![format!("set -e\n{line} | tee log.txt &")]].concat(), 1),
        ]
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

    /// Part ENG-HIST5, the third review's finding 1: a `%` before a
    /// character of several bytes (or before one letter and such a
    /// character) sliced the character and panicked serve's thread.
    #[test]
    fn a_percent_before_a_character_of_several_bytes_is_no_escape_and_never_panics() {
        for w in ["https://example.com/search?q=5%€", "https://example.com/?q=%a€", "https://x.io/?q=%✅&x=%折", "https://x.io/?q=%aé&r=%", "https://x.io/?q=100%", "https://x.io/?%€=1"] {
            assert_eq!(m(&["curl", w]), ["curl", w], "{w}");
        }
        assert_eq!(m(&["git", "commit", "-m", "price=50%€"]), ["git", "commit", "-m", "price=50%€"]);
        assert_eq!(m(&["curl", "-d", "q=5%€&password=hunter2"]), ["curl", "-d", "q=5%€&password=***"]);
        // A secret's value after such a `%` is masked still; a name escaped
        // as `%XX` is read (`pass%77ord` is `password`), and only `%` with
        // two hex digits is an escape (`%+5` isn't).
        assert_eq!(m(&["curl", "https://x.io/?q=5%€&token=abc"]), ["curl", "https://x.io/?q=5%€&token=***"]);
        assert_eq!(m(&["curl", "https://x.io/?pass%77ord=x&a=%+5"]), ["curl", "https://x.io/?pass%77ord=***&a=%+5"]);
        assert_eq!(percent_decoded("X%2DAmz%2dSignature%€%e2%82%ac%+5%4"), "X-Amz-Signature%€€%+5%4");
        // exec_args (pictures', execs' and History's command lines) too.
        let argv: Vec<String> = ["curl", "https://example.com/search?q=5%€"].iter().map(|w| w.to_string()).collect();
        assert_eq!(crate::picture::exec_args(&argv, false), argv);
    }

    /// xorshift64: the fuzz's next number.
    fn next(r: &mut u64) -> u64 {
        *r ^= *r << 13;
        *r ^= *r >> 7;
        *r ^= *r << 17;
        *r
    }

    /// A random word, valid UTF-8: mostly the pieces masking looks at (`%`
    /// and hex digits, `=` `&` `?` `:` `/` `@`, flags, quotes, blanks,
    /// secrets' names, tokens' prefixes) and characters of two, three and
    /// four bytes, besides any character and any bytes read as UTF-8.
    fn fuzz_word(r: &mut u64) -> String {
        const PIECES: [&str; 64] = [
            "%", "%%", "%2", "%2D", "%e2", "%€", "%a€", "%aé", "%✅", "€", "折", "✅", "é", "😀", "\u{fffd}", "=", "&", ";", "?", "://", ":", "@", "/", "-", "--", " ", "\t", "\n", "\"", "'", "`",
            "\\", "$(", "${", "(", ")", "{", "}", "[", "]", ",", "password", "token", "key", "pass", "Bearer ", "Authorization: ", "https://", "u:p@", "AKIA", "ghp_", "sk_live_", "X-Amz-Signature", "sig",
            "_auth", "-p", "-u", "a", "Z", "0", "9", "F", "+", ".",
        ];
        let n = (next(r) % 14) as usize;
        let mut w = String::new();
        for _ in 0..n {
            match next(r) % 10 {
                0 => w.push(char::from_u32((next(r) % 0x11_0000) as u32).unwrap_or('\u{fffd}')),
                1 => {
                    let bytes: Vec<u8> = (0..(next(r) % 6)).map(|_| next(r) as u8).collect();
                    w.push_str(&String::from_utf8_lossy(&bytes));
                }
                2 => w.push_str(&"0123456789abcdefABCDEF"[(next(r) % 22) as usize..][..1]),
                _ => w.push_str(PIECES[(next(r) % PIECES.len() as u64) as usize]),
            }
        }
        w
    }

    /// Part ENG-HIST5, the third review's finding 1: a property over random
    /// UTF-8 through every masking entry point, the inner ones unguarded:
    /// none panics (a panic `caught` would have masked hides nothing here),
    /// each keeps a command line's words, and each word comes back as it was
    /// or with `***` in it.
    #[test]
    fn masking_never_panics_on_any_utf8_through_any_entry_point() {
        const PROGS: [&str; 18] = ["curl", "mysql", "sshpass", "docker", "aws", "git", "bash", "kubectl", "zip", "ssh-keygen", "cargo", "gh", "npm", "poetry", "terraform", "psql", "7z", "/usr/bin/redis-cli"];
        const WORDS: [&str; 16] = ["login", "configure", "set", "config", "secret", "-u", "-H", "-c", "--password", "-p", "--from-literal", "-b", "--cert", "-var", "--body", "-N"];
        let mut r: u64 = 0x9e37_79b9_7f4a_7c15;
        let mut masked_words = 0;
        for case in 0..30_000 {
            let prog = match next(&mut r) % 4 {
                0 => fuzz_word(&mut r),
                _ => PROGS[(next(&mut r) % PROGS.len() as u64) as usize].to_string(),
            };
            let mut argv = vec![prog];
            for _ in 0..(next(&mut r) % 7) {
                argv.push(match next(&mut r) % 3 {
                    0 => WORDS[(next(&mut r) % WORDS.len() as u64) as usize].to_string(),
                    _ => fuzz_word(&mut r),
                });
            }
            let out = caught(|| masked(&argv)).unwrap_or_else(|| panic!("case {case}: masking panicked on {argv:?}"));
            assert_eq!(out.len(), argv.len(), "{argv:?}");
            for (a, b) in argv.iter().zip(&out) {
                assert!(a == b || b.contains(MASK), "case {case}: {a:?} came back as {b:?}");
                masked_words += (a != b) as usize;
            }
            for w in &argv {
                assert!(caught(|| word_masked(w)).is_some(), "case {case}: {w:?}");
                assert!(caught(|| percent_decoded(w)).is_some(), "case {case}: {w:?}");
                for script in [false, true] {
                    assert!(caught(|| crate::picture::hide_values(w, script)).is_some(), "case {case}: {w:?}");
                }
            }
            // The guarded ones, as their callers call them.
            assert_eq!(mask(&argv), out);
            let shown = crate::picture::exec_args(&argv, false);
            assert_eq!(shown.len(), argv.len().min(crate::picture::ARGS));
            assert_eq!(crate::picture::exec_args(&argv, true).len(), argv.len().min(crate::picture::ARGS));
        }
        assert!(masked_words > 1_000, "the fuzz reaches masking's shapes: {masked_words} words masked");
    }

    /// Part ENG-HIST5, the third review's finding 1: a panic in masking, for
    /// any reason (planted here), masks the whole command line where its
    /// callers ask (pictures, execs, History's runs) and goes no further.
    #[test]
    fn a_panic_while_masking_masks_the_whole_command_line() {
        let argv: Vec<String> = ["curl", "-u", "alice:s3cret", "https://x.io"].iter().map(|w| w.to_string()).collect();
        assert_eq!(caught(|| -> u8 { panic!("planted") }), None);
        FAIL.with(|f| f.set(1));
        assert_eq!(mask(&argv), ["***", "***", "***", "***"]);
        assert_eq!(mask_word("alice:s3cret"), "***");
        assert_eq!(crate::picture::exec_args(&argv, false), ["***", "***", "***", "***"]);
        // A panic in the NAME=value rule (the step before) too.
        FAIL.with(|f| f.set(2));
        assert_eq!(crate::picture::exec_args(&argv, false), ["***", "***", "***", "***"]);
        // (Shown whole with Values in commands on: nothing masked, nothing to fail.)
        assert_eq!(crate::picture::exec_args(&argv, true), argv);
        FAIL.with(|f| f.set(0));
        assert_eq!(mask(&argv), ["curl", "-u", "alice:***", "https://x.io"]);
        // What a panic says: a fixed line, never the words (run in a child,
        // whose panic hook this changes, not the tests').
        let out = crate::sys::in_child("secrets::tests::child_a_panic_while_masking_says_none_of_its_words");
        let err = String::from_utf8_lossy(&out.stderr);
        assert!(out.status.success(), "{err}");
        assert!(err.contains("masking a command line failed") && !err.contains("s3cret") && !err.contains("planted panic"), "{err}");
        assert!(err.contains("an ordinary panic, said as ever"), "other panics still reach the hook before: {err}");
    }

    /// (The child of `a_panic_while_masking_masks_the_whole_command_line`.)
    #[test]
    #[ignore]
    fn child_a_panic_while_masking_says_none_of_its_words() {
        if !crate::sys::is_child() {
            return;
        }
        FAIL.with(|f| f.set(1));
        assert_eq!(mask(&["curl".to_string(), "-ualice:s3cret".to_string()]), ["***", "***"]);
        FAIL.with(|f| f.set(0));
        assert!(std::panic::catch_unwind(|| panic!("an ordinary panic, said as ever")).is_err());
    }

    /// Part ENG-HIST5, the third review's finding 12: the command lines that
    /// still went through whole, a line each (the near miss beside each in
    /// `the_third_reviews_near_misses_stay`).
    #[test]
    fn the_third_reviews_shapes_are_masked() {
        // curl's -u in a cluster of short flags, the next word or attached.
        assert_eq!(m(&["curl", "-ku", "admin:pw", "https://localhost:9200"]), ["curl", "-ku", "admin:***", "https://localhost:9200"]);
        assert_eq!(m(&["curl", "-sSu", "admin:pw", "https://x.io"]), ["curl", "-sSu", "admin:***", "https://x.io"]);
        assert_eq!(m(&["curl", "-fsSLu", "admin:pw", "https://x.io"]), ["curl", "-fsSLu", "admin:***", "https://x.io"]);
        assert_eq!(m(&["curl", "-kuadmin:pw", "https://x.io"]), ["curl", "-kuadmin:***", "https://x.io"]);
        // Positional secrets: cargo login, gh secret set's body, a config's
        // secret key (npm's, poetry's; http-basic's password).
        assert_eq!(m(&["cargo", "login", "cio_abcdef123"]), ["cargo", "login", "***"]);
        assert_eq!(m(&["cargo", "+nightly", "login", "--registry", "my-reg", "cio_x"]), ["cargo", "+nightly", "login", "--registry", "***", "***"]);
        assert_eq!(m(&["gh", "secret", "set", "API_KEY", "--body", "s3cret"]), ["gh", "secret", "set", "API_KEY", "--body", "***"]);
        assert_eq!(m(&["gh", "secret", "set", "API_KEY", "-b", "s3cret", "--body=s4cret", "-bs5cret"]), ["gh", "secret", "set", "API_KEY", "-b", "***", "--body=***", "-b***"]);
        assert_eq!(m(&["npm", "config", "set", "_auth", "dXNlcjpwYXNz"]), ["npm", "config", "set", "_auth", "***"]);
        assert_eq!(m(&["npm", "config", "set", "_password", "pw"]), ["npm", "config", "set", "_password", "***"]);
        assert_eq!(m(&["npm", "set", "//registry.npmjs.org/:_authToken", "npm_x"]), ["npm", "set", "//registry.npmjs.org/:_authToken", "***"]);
        assert_eq!(m(&["poetry", "config", "pypi-token.pypi", "pypi-AgEIcHlw"]), ["poetry", "config", "pypi-token.pypi", "***"]);
        assert_eq!(m(&["poetry", "config", "http-basic.myrepo", "me", "pw"]), ["poetry", "config", "http-basic.myrepo", "me", "***"]);
        // ssh-keygen's new and old passphrases.
        assert_eq!(m(&["ssh-keygen", "-t", "ed25519", "-N", "pw", "-f", "k"]), ["ssh-keygen", "-t", "ed25519", "-N", "***", "-f", "k"]);
        assert_eq!(m(&["ssh-keygen", "-p", "-P", "old", "-N", "new", "-f", "k"]), ["ssh-keygen", "-p", "-P", "***", "-N", "***", "-f", "k"]);
        // Names whose last part is a bearer's or cookies, Secrets Manager's.
        assert_eq!(m(&["curl", "--oauth2-bearer", "tok", "https://x.io"]), ["curl", "--oauth2-bearer", "***", "https://x.io"]);
        assert_eq!(m(&["ffmpeg", "-cookies", "s=1; path=/", "-i", "https://x.io/v.m3u8"]), ["ffmpeg", "-cookies", "***", "-i", "https://x.io/v.m3u8"]);
        assert_eq!(m(&["aws", "secretsmanager", "create-secret", "--name", "db", "--secret-string", "s3cret"]), ["aws", "secretsmanager", "create-secret", "--name", "db", "--secret-string", "***"]);
        assert_eq!(m(&["aws", "secretsmanager", "put-secret-value", "--secret-binary", "fileb://k.bin"]), ["aws", "secretsmanager", "put-secret-value", "--secret-binary", "***"]);
        // curl's certificate password, after its first `:`.
        assert_eq!(m(&["curl", "--cert", "c.pem:pw", "https://x.io"]), ["curl", "--cert", "c.pem:***", "https://x.io"]);
        assert_eq!(m(&["curl", "-E", "c.pem:pw", "--cert=d.pem:pw2", "-Ee.pem:pw3"]), ["curl", "-E", "c.pem:***", "--cert=d.pem:***", "-Ee.pem:***"]);
        // A value in quotes, to its closing quote (libpq's, a script's).
        assert_eq!(m(&["psql", "dbname=x password='s3 cret' host=db"]), ["psql", "dbname=x password='***' host=db"]);
        assert_eq!(m(&["sh", "-c", "deploy --password=\"a b\" --token 'c d' ok"]), ["sh", "-c", "deploy --password=\"***\" --token '***' ok"]);
        // A flag's value that is itself name=value.
        assert_eq!(m(&["terraform", "apply", "-var=db_password=x", "-var", "db_password=y"]), ["terraform", "apply", "-var=db_password=***", "-var", "db_password=***"]);
    }

    /// Part ENG-HIST5: what stays beside each of the third review's shapes.
    #[test]
    fn the_third_reviews_near_misses_stay() {
        for line in [
            &["curl", "-sS", "-o", "out.txt", "https://x.io"][..],
            &["curl", "-ku", "admin", "https://x.io"],
            &["curl", "--cert", "c.pem", "--cert-type", "PEM", "--cookie-jar", "jar.txt", "https://x.io"],
            &["curl", "https://x.io/?token_type=bearer"],
            &["cargo", "build", "--release"],
            &["cargo", "install", "login"],
            &["gh", "secret", "list"],
            &["gh", "pr", "create", "--body", "Fixes it"],
            &["npm", "config", "set", "registry", "https://registry.npmjs.org/"],
            &["poetry", "config", "virtualenvs.in-project", "true"],
            &["ssh-keygen", "-t", "ed25519", "-C", "me@host", "-f", "k"],
            &["aws", "secretsmanager", "get-secret-value", "--secret-id", "prod/db"],
            &["terraform", "apply", "-var=region=eu-west-1"],
            &["psql", "dbname='my db' host=db"],
        ] {
            assert_eq!(m(line), line, "{line:?}");
        }
    }

    /// Part ENG-HIST6, the fourth review's finding 5: command lines that
    /// still went through whole, a line each (the near miss beside each in
    /// `the_fourth_reviews_near_misses_stay`).
    #[test]
    fn the_fourth_reviews_shapes_are_masked() {
        // macOS's security, by its subcommand.
        assert_eq!(m(&["security", "add-generic-password", "-a", "me", "-s", "svc", "-w", "s3cret"]), ["security", "add-generic-password", "-a", "me", "-s", "svc", "-w", "***"]);
        assert_eq!(m(&["security", "add-internet-password", "-a", "me", "-s", "x.io", "-ws3cret"]), ["security", "add-internet-password", "-a", "me", "-s", "x.io", "-w***"]);
        assert_eq!(m(&["security", "unlock-keychain", "-p", "s3cret", "login.keychain"]), ["security", "unlock-keychain", "-p", "***", "login.keychain"]);
        assert_eq!(m(&["security", "create-keychain", "-p", "s3cret", "build.keychain"]), ["security", "create-keychain", "-p", "***", "build.keychain"]);
        assert_eq!(m(&["security", "set-keychain-password", "-o", "old", "-p", "new", "k.keychain"]), ["security", "set-keychain-password", "-o", "***", "-p", "***", "k.keychain"]);
        assert_eq!(
            m(&["security", "import", "cert.p12", "-k", "build.keychain", "-P", "s3cret", "-T", "/usr/bin/codesign"]),
            ["security", "import", "cert.p12", "-k", "build.keychain", "-P", "***", "-T", "/usr/bin/codesign"]
        );
        assert_eq!(
            m(&["security", "set-key-partition-list", "-S", "apple-tool:,apple:", "-s", "-k", "s3cret", "build.keychain"]),
            ["security", "set-key-partition-list", "-S", "apple-tool:,apple:", "-s", "-k", "***", "build.keychain"]
        );
        // keytool's and jarsigner's passwords (`storepass` is one word).
        assert_eq!(m(&["keytool", "-genkey", "-keystore", "k.jks", "-storepass", "s3cret", "-keypass", "s3cret2"]), ["keytool", "-genkey", "-keystore", "k.jks", "-storepass", "***", "-keypass", "***"]);
        assert_eq!(
            m(&["keytool", "-importkeystore", "-srcstorepass", "a", "-deststorepass", "b", "-srckeypass", "c", "-destkeypass", "d"]),
            ["keytool", "-importkeystore", "-srcstorepass", "***", "-deststorepass", "***", "-srckeypass", "***", "-destkeypass", "***"]
        );
        assert_eq!(m(&["keytool", "-storepasswd", "-keystore", "k.jks", "-storepass", "old", "-new", "new"]), ["keytool", "-storepasswd", "-keystore", "k.jks", "-storepass", "***", "-new", "***"]);
        assert_eq!(m(&["jarsigner", "-keystore", "k.jks", "-storepass", "s3cret", "app.jar", "me"]), ["jarsigner", "-keystore", "k.jks", "-storepass", "***", "app.jar", "me"]);
        // HTTPie's and xh's -a (curl's -u by another name); a token with no `:`.
        assert_eq!(m(&["http", "-a", "user:s3cret", "https://x.io"]), ["http", "-a", "user:***", "https://x.io"]);
        assert_eq!(m(&["xh", "-a", "user:s3cret", "https://x.io"]), ["xh", "-a", "user:***", "https://x.io"]);
        assert_eq!(m(&["http", "--auth=user:s3cret", "-auser:pw", "x.io"]), ["http", "--auth=user:***", "-auser:***", "x.io"]);
        assert_eq!(m(&["https", "--auth", "user:s3cret", "x.io"]), ["https", "--auth", "user:***", "x.io"]);
        assert_eq!(m(&["http", "-A", "bearer", "-a", "eyJhbGciOiJIUzI1NiJ9.e30.x", "x.io"]), ["http", "-A", "bearer", "-a", "***", "x.io"]);
        // curl's certificate password and cookies in a cluster of switches.
        assert_eq!(m(&["curl", "-kE", "client.pem:s3cret", "https://x.io"]), ["curl", "-kE", "client.pem:***", "https://x.io"]);
        assert_eq!(m(&["curl", "-sSkEc.pem:pw", "-kb", "sid=abc", "-sbsid=x", "https://x.io"]), ["curl", "-sSkEc.pem:***", "-kb", "***", "-sb***", "https://x.io"]);
        // poetry publish, mongosh, az login, vault login, openssl, htpasswd -b.
        assert_eq!(m(&["poetry", "publish", "-u", "__token__", "-p", "pypi-AgEIcHlw"]), ["poetry", "publish", "-u", "__token__", "-p", "***"]);
        assert_eq!(m(&["mongosh", "-u", "admin", "-p", "s3cret", "mongodb://db"]), ["mongosh", "-u", "admin", "-p", "***", "mongodb://db"]);
        assert_eq!(m(&["mongo", "-u", "admin", "-ps3cret"]), ["mongo", "-u", "admin", "-p***"]);
        assert_eq!(m(&["az", "login", "-u", "me", "-p", "s3cret"]), ["az", "login", "-u", "me", "-p", "***"]);
        assert_eq!(m(&["az", "login", "--service-principal", "-u", "id", "-p", "s3cret", "--tenant", "t"]), ["az", "login", "--service-principal", "-u", "id", "-p", "***", "--tenant", "t"]);
        assert_eq!(m(&["vault", "login", "hvs.CAESIJ"]), ["vault", "login", "***"]);
        assert_eq!(m(&["vault", "login", "-address=https://v:8200", "hvs.CAESIJ"]), ["vault", "login", "-address=https://v:8200", "***"]);
        assert_eq!(m(&["openssl", "enc", "-aes-256-cbc", "-k", "s3cret", "-in", "a", "-out", "b"]), ["openssl", "enc", "-aes-256-cbc", "-k", "***", "-in", "a", "-out", "b"]);
        assert_eq!(
            m(&["openssl", "pkcs12", "-export", "-in", "c.pem", "-passout", "pass:s3cret", "-passin", "s3cret"]),
            ["openssl", "pkcs12", "-export", "-in", "c.pem", "-passout", "pass:***", "-passin", "***"]
        );
        assert_eq!(m(&["openssl", "enc", "-pass", "pass:s3cret"]), ["openssl", "enc", "-pass", "pass:***"]);
        assert_eq!(m(&["htpasswd", "-b", ".htpasswd", "user", "s3cret"]), ["htpasswd", "-b", ".htpasswd", "user", "***"]);
        assert_eq!(m(&["htpasswd", "-nbB", "user", "s3cret"]), ["htpasswd", "-nbB", "user", "***"]);
        // doctl's token, unrar's attached -p (the review's others).
        assert_eq!(m(&["doctl", "auth", "init", "-t", "dop_v1_abc"]), ["doctl", "auth", "init", "-t", "***"]);
        assert_eq!(m(&["unrar", "x", "-ps3cret", "a.rar"]), ["unrar", "x", "-p***", "a.rar"]);
        // A config's secret key with a value that's no yes or no: masked still.
        assert_eq!(m(&["npm", "config", "set", "_auth", "true1"]), ["npm", "config", "set", "_auth", "***"]);
        assert_eq!(m(&["npm", "config", "set", "_authToken", "0123456789"]), ["npm", "config", "set", "_authToken", "***"]);
    }

    /// Part ENG-HIST6, the fourth review's findings 3, 4 and 5: what stays
    /// beside each new shape, and the review's over-masks (a URL lost after
    /// `-omenu`, a switch, a yes or no).
    #[test]
    fn the_fourth_reviews_near_misses_stay() {
        for line in [
            // curl's flags that take a value end a cluster: its value is theirs.
            &["curl", "-omenu", "https://x.io/a"][..],
            &["curl", "-sSLomenu", "https://x.io/a"],
            &["curl", "-fsSLoupdate.sh", "https://x.io/install"],
            &["curl", "-sSLH", "Accept: text/plain", "https://x.io"],
            &["curl", "-kE", "client.pem", "https://x.io"],
            // Switches named like secrets; a yes or no in a config.
            &["wget", "--keep-session-cookies", "https://x.io/file.zip"],
            &["wget", "--ask-password", "--user=me", "https://x.io/f"],
            &["curl", "--junk-session-cookies", "-b", "jar.txt", "https://x.io"],
            &["npm", "config", "set", "always-auth", "true"],
            &["npm", "install", "--always-auth", "left-pad"],
            // security's other subcommands: -w a switch, -p a policy, -k a keychain.
            &["security", "find-generic-password", "-s", "svc", "-w"],
            &["security", "find-identity", "-v", "-p", "codesigning"],
            &["security", "list-keychains", "-d", "user", "-s", "build.keychain"],
            // keytool's command words, its password from elsewhere.
            &["keytool", "-storepasswd", "-keystore", "k.jks"],
            &["keytool", "-list", "-keystore", "k.jks", "-storepass:env", "KS_PASS"],
            // HTTPie without -a; mongosh's port; az, poetry, vault, openssl,
            // htpasswd, doctl and unrar otherwise.
            &["http", "-v", "POST", "x.io", "name=me"],
            &["mongosh", "--port", "27017", "-u", "admin"],
            &["az", "group", "create", "-n", "rg", "-l", "westeurope"],
            &["poetry", "run", "pytest", "-p", "no:cacheprovider"],
            &["vault", "login", "-method=oidc"],
            &["vault", "read", "secret/data/app"],
            &["openssl", "enc", "-d", "-aes-256-cbc", "-in", "f", "-kfile", "key.txt"],
            &["openssl", "pkcs12", "-export", "-passout", "env:P12_PASS", "-passin", "file:pw.txt"],
            &["htpasswd", "-c", ".htpasswd", "user"],
            &["doctl", "auth", "init"],
            &["unrar", "x", "a.rar"],
        ] {
            assert_eq!(m(line), line, "{line:?}");
        }
    }

    /// A script's masking: `["bash", "-c", script]` and what the script reads.
    fn sc(shell: &[&str], script: &str) -> String {
        let mut argv: Vec<String> = shell.iter().map(|w| w.to_string()).collect();
        argv.push(script.to_string());
        let out = mask(&argv);
        assert_eq!(out[..shell.len()], argv[..shell.len()], "{argv:?}");
        out[shell.len()].clone()
    }

    /// Part ENG-HIST7, the fifth review's finding 1: the program rules never
    /// applied inside a shell's script, and agents run every command as `zsh
    /// -c '…'`: the review's lines, each program's rule in a script of its
    /// own and inside longer ones (each fails at 1ebd08e: it stayed whole).
    #[test]
    fn the_fifth_reviews_scripts_mask_each_command() {
        for (shell, script, want) in [
            (&["zsh", "-c"][..], "cd /w/p && security unlock-keychain -p s3cret build.keychain > /tmp/out.txt", "cd /w/p && security unlock-keychain -p *** build.keychain > /tmp/out.txt"),
            (&["bash", "-lc"], "cd /x && security unlock-keychain -p s3cret build.keychain", "cd /x && security unlock-keychain -p *** build.keychain"),
            (&["bash", "-c"], "security add-generic-password -a me -s svc -w s3cret", "security add-generic-password -a me -s svc -w ***"),
            (&["bash", "-c"], "keytool -genkey -keystore k.jks -storepass s3cret -keypass s3cret2", "keytool -genkey -keystore k.jks -storepass *** -keypass ***"),
            (&["zsh", "-c"], "http -a user:s3cret https://x.io", "http -a user:*** https://x.io"),
            (&["bash", "-c"], "curl -kE c.pem:s3cret https://x.io", "curl -kE c.pem:*** https://x.io"),
            (&["bash", "-c"], "mongosh -u admin -p s3cret", "mongosh -u admin -p ***"),
            (&["bash", "-c"], "az login -u me -p s3cret", "az login -u me -p ***"),
            (&["bash", "-c"], "vault login hvs.CAESIabcdef", "vault login ***"),
            (&["bash", "-c"], "openssl enc -aes-256-cbc -k s3cret -in f", "openssl enc -aes-256-cbc -k *** -in f"),
            (&["bash", "-c"], "htpasswd -b .htpasswd user s3cret", "htpasswd -b .htpasswd user ***"),
            (&["bash", "-c"], "doctl auth init -t dop_v1_abcdef", "doctl auth init -t ***"),
            (&["bash", "-c"], "unrar x -ps3cret a.rar", "unrar x -p*** a.rar"),
            (&["bash", "-c"], "poetry publish -u __token__ -p pypi-AgEIcHlwaS5vcmc", "poetry publish -u __token__ -p ***"),
            (&["bash", "-c"], "curl -u admin:s3cret https://x.io", "curl -u admin:*** https://x.io"),
            (&["bash", "-c"], "mysql -ps3cret db", "mysql -p*** db"),
            (&["bash", "-c"], "docker login -u me -p s3cret ghcr.io", "docker login -u me -p *** ghcr.io"),
            (&["bash", "-c"], "kubectl create secret generic db --from-literal=password=s3cret", "kubectl create secret generic db --from-literal=password=***"),
            (&["bash", "-c"], "gh secret set API_KEY --body s3cret", "gh secret set API_KEY --body ***"),
            (&["bash", "-c"], "cargo login cio_abcdef0123456789", "cargo login ***"),
            (&["bash", "-c"], "sshpass -p s3cret ssh host", "sshpass -p *** ssh host"),
            (&["bash", "-c"], "redis-cli -a s3cret ping", "redis-cli -a *** ping"),
            // In quotes, the quotes stay; after what runs it; in pipes,
            // subshells, groups, `$( )`, backquotes, here-strings, keywords,
            // functions, here-documents (an apostrophe in one is no quote).
            (&["sh", "-c"], "htpasswd -b .htpasswd 'my user' \"s3 cret\" > /dev/null 2>&1", "htpasswd -b .htpasswd 'my user' \"***\" > /dev/null 2>&1"),
            (&["sh", "-c"], "cd /w && FOO=1 sudo -u me mysql -ps3cret db | tee out.txt", "cd /w && FOO=1 sudo -u me mysql -p*** db | tee out.txt"),
            (&["sh", "-c"], "x=$(curl -u admin:s3cret https://x.io) && echo \"$x\"", "x=$(curl -u admin:*** https://x.io) && echo \"$x\""),
            (&["sh", "-c"], "(cd ios && security unlock-keychain -p s3cret k) || exit 1", "(cd ios && security unlock-keychain -p *** k) || exit 1"),
            (&["sh", "-c"], "{ docker login -u me -p s3cret r.io; } 2>/dev/null", "{ docker login -u me -p *** r.io; } 2>/dev/null"),
            (&["bash", "-c"], "mysql -ps3cret <<< 'select 1'", "mysql -p*** <<< 'select 1'"),
            (&["sh", "-c"], "echo `htpasswd -nbB user s3cret`", "echo `htpasswd -nbB user ***`"),
            (&["sh", "-c"], "if true; then docker login -u me -p s3cret r.io; fi", "if true; then docker login -u me -p *** r.io; fi"),
            (&["sh", "-c"], "for i in 1 2; do curl -u admin:s3cret https://x.io/$i; done", "for i in 1 2; do curl -u admin:*** https://x.io/$i; done"),
            (&["bash", "-c"], "f() { curl -u admin:s3cret https://x.io; }; f", "f() { curl -u admin:*** https://x.io; }; f"),
            (&["bash", "-c"], "exec mysql -ps3cret db", "exec mysql -p*** db"),
            (&["bash", "-c"], "nohup nice -n 5 timeout 30 mysql -ps3cret db &", "nohup nice -n 5 timeout 30 mysql -p*** db &"),
            (&["bash", "-c"], "git commit -m \"$(cat <<'EOF'\nit's done\nEOF\n)\" && mysql -ps3cret db", "git commit -m \"$(cat <<'EOF'\nit's done\nEOF\n)\" && mysql -p*** db"),
            (&["bash", "-c"], "cat <<-EOF > notes.txt\n\tdon't\n\tEOF\nmysql -ps3cret db", "cat <<-EOF > notes.txt\n\tdon't\n\tEOF\nmysql -p*** db"),
            (&["bash", "-c"], "echo hi # it's a comment\nmysql -ps3cret db", "echo hi # it's a comment\nmysql -p*** db"),
            (&["bash", "-c"], "echo $'it\\'s' && mysql -ps3cret db", "echo $'it\\'s' && mysql -p*** db"),
            (&["bash", "-c"], "case $x in a) mysql -ps3cret db;; esac", "case $x in a) mysql -p*** db;; esac"),
            (&["bash", "-c"], "echo $(( 1 << 2 )) && mysql -ps3cret db", "echo $(( 1 << 2 )) && mysql -p*** db"),
            (&["bash", "-c"], "curl \\\n  -u admin:s3cret https://x.io", "curl \\\n  -u admin:*** https://x.io"),
            (&["bash", "-c"], "diff <(mysql -ps3cret -e 'show tables' a) b.txt", "diff <(mysql -p*** -e 'show tables' a) b.txt"),
            (&["sh", "-c"], "echo \"$(htpasswd -nbB user s3cret)\" > .htpasswd", "echo \"$(htpasswd -nbB user ***)\" > .htpasswd"),
            // What's no command's word (a here-document's body, a
            // here-string, a comment, a redirection's target): every word's
            // rules, as the whole script had before.
            (&["bash", "-c"], "cat > .npmrc <<EOF\n//registry.npmjs.org/:_authToken=npm_abcdefghijklmnop1234\nEOF\nnpm ci", "cat > .npmrc <<EOF\n//registry.npmjs.org/:_authToken=***\nEOF\nnpm ci"),
            (&["bash", "-c"], "psql db <<< \"password=s3cret\" # token: abc", "psql db <<< \"password=***\" # token: ***"),
            // Scripts in scripts, and a shell anywhere in a command line.
            (&["zsh", "-c"], "bash -c 'mysql -ps3cret db' && ssh h", "bash -c 'mysql -p*** db' && ssh h"),
            (&["zsh", "-c"], "bash -c \"sh -c 'curl -u admin:s3cret https://x.io'\"", "bash -c \"sh -c 'curl -u admin:*** https://x.io'\""),
            (&["docker", "run", "--rm", "img", "sh", "-c"], "mysql -ps3cret db", "mysql -p*** db"),
            (&["kubectl", "exec", "pod", "--", "bash", "-euo", "pipefail", "-c"], "mysql -ps3cret db", "mysql -p*** db"),
            (&["fish", "--command"], "mysql -ps3cret db", "mysql -p*** db"),
        ] {
            assert_eq!(sc(shell, script), want, "{shell:?} {script:?}");
        }
        // The review's other script lines (each masked before, as a word
        // anywhere): the same.
        assert_eq!(sc(&["bash", "-c"], "curl -H 'Authorization: Bearer abc.def' https://x.io"), "curl -H 'Authorization: Bearer ***' https://x.io");
        assert_eq!(sc(&["bash", "-c"], "git clone https://me:ghp_abcdefghijklmnop1234@github.com/o/r.git"), "git clone https://me:***@github.com/o/r.git");
        assert_eq!(sc(&["bash", "-c"], "curl --password s3cret https://x.io"), "curl --password *** https://x.io");
        // Through exec_args, as History keeps it (NAME=••• first).
        let argv: Vec<String> = ["zsh", "-c", "cd /w/p && API_KEY=k1 security unlock-keychain -p s3cret build.keychain"].iter().map(|w| w.to_string()).collect();
        assert_eq!(crate::picture::exec_args(&argv, false), ["zsh", "-c", "cd /w/p && API_KEY=••• security unlock-keychain -p *** build.keychain"]);
    }

    /// Part ENG-HIST7, finding 1: a program run by another (sudo, env, nice,
    /// timeout, xargs, …) gets its own rules (they were the runner's: none).
    #[test]
    fn a_program_run_by_another_gets_its_own_rules() {
        assert_eq!(m(&["sudo", "-u", "me", "mysql", "-ps3cret", "db"]), ["sudo", "-u", "me", "mysql", "-p***", "db"]);
        assert_eq!(m(&["sudo", "-Eu", "me", "docker", "login", "-u", "me", "-p", "s3cret", "r.io"]), ["sudo", "-Eu", "me", "docker", "login", "-u", "me", "-p", "***", "r.io"]);
        assert_eq!(m(&["/usr/bin/env", "-i", "A=1", "curl", "-u", "admin:s3cret", "https://x.io"]), ["/usr/bin/env", "-i", "A=1", "curl", "-u", "admin:***", "https://x.io"]);
        assert_eq!(m(&["nice", "-n", "19", "timeout", "-s", "KILL", "30", "mysql", "-ps3cret"]), ["nice", "-n", "19", "timeout", "-s", "KILL", "30", "mysql", "-p***"]);
        assert_eq!(m(&["xargs", "-I", "{}", "curl", "-u", "admin:s3cret", "{}"]), ["xargs", "-I", "{}", "curl", "-u", "admin:***", "{}"]);
        assert_eq!(m(&["/usr/bin/time", "-l", "htpasswd", "-b", "f", "user", "s3cret"]), ["/usr/bin/time", "-l", "htpasswd", "-b", "f", "user", "***"]);
        // What isn't run: a runner's own words stay.
        for line in [&["sudo", "-u", "postgres", "psql", "-p", "5432"][..], &["env", "-u", "PATH", "ls", "-la"], &["nice", "-n", "5", "ssh", "-p", "22", "h"], &["timeout", "5", "mkdir", "-p", "a/b"]] {
            assert_eq!(m(line), line, "{line:?}");
        }
    }

    /// Part ENG-HIST7, finding 1: a script that can't be read (a quote, a
    /// `$(`, a `${` or a backquote left open; nesting past the bound) is
    /// masked whole: it could hide any command.
    #[test]
    fn a_script_that_cant_be_read_is_masked_whole() {
        for script in [
            "echo \"unclosed",
            "curl -u admin:s3cret 'x",
            "x=$(curl -u admin:s3cret https://x.io",
            "echo `htpasswd -nbB user s3cret",
            "echo ${x:-",
            "echo $'it",
            "echo $(( 1 + 2 ",
        ] {
            for shell in [&["bash", "-c"][..], &["zsh", "-c"], &["sudo", "sh", "-c"]] {
                assert_eq!(sc(shell, script), MASK, "{shell:?} {script:?}");
            }
        }
        let deep = format!("{}mysql -ps3cret db{}", "$(".repeat(crate::shell::MAX_OPEN + 1), ")".repeat(crate::shell::MAX_OPEN + 1));
        assert_eq!(sc(&["sh", "-c"], &deep), MASK);
        // (Subshells nest with nothing copied: the nesting's own bound, the
        // deepest holding no word.)
        let deep = format!("{}{}&& mysql -ps3cret db", "( ".repeat(crate::shell::MAX_OPEN + 1), ") ".repeat(crate::shell::MAX_OPEN + 1));
        assert_eq!(sc(&["sh", "-c"], &deep), MASK);
        let within = format!("{}mysql -ps3cret db{}", "( ".repeat(crate::shell::MAX_OPEN - 2), " )".repeat(crate::shell::MAX_OPEN - 2));
        assert_eq!(sc(&["sh", "-c"], &within), within.replace("-ps3cret", "-p***"));
        // A script in a script in …: its own rules within MAX_SCRIPTS
        // shells, masked whole past them.
        let mut s = "mysql -ps3cret db".to_string();
        for n in 1..=MAX_SCRIPTS + 1 {
            s = format!("sh -c {}", quoted(&[s]));
            let out = sc(&["sh", "-c"], &s);
            assert!(!out.contains("s3cret") && out.contains(MASK), "{n}: {out}");
            assert_eq!(out.contains("-p***"), n < MAX_SCRIPTS, "{n}: {out}");
        }
        // Words in words in … copying more than a few times the script's
        // size (the reader's memory bound).
        let nested = (0..12).fold("mysql -ps3cret db; ".repeat(400), |s, _| format!("echo \"$({s})\""));
        assert_eq!(sc(&["sh", "-c"], &nested), MASK);
        let two = (0..2).fold("mysql -ps3cret db; ".repeat(400), |s, _| format!("echo \"$({s})\""));
        assert_eq!(sc(&["sh", "-c"], &two), two.replace("-ps3cret", "-p***"));
        // (One that can be read stays readable however long.)
        let long = "mysql -ps3cret db; echo 'a b' \"c d\" $(date)\n".repeat(5_000);
        let out = sc(&["sh", "-c"], &long);
        assert_eq!(out, long.replace("-ps3cret", "-p***"));
    }

    /// Part ENG-HIST7, finding 1: how shell.rs reads a script (sh's rules,
    /// enough for masking): words' values, commands, what's no word.
    #[test]
    fn a_script_is_read_as_sh_reads_it() {
        let read = |s: &str| -> Vec<Vec<String>> { crate::shell::commands(s).unwrap().iter().map(|c| c.words.iter().map(|w| w.value.clone()).collect()).collect() };
        assert_eq!(read("a 'b c' \"d \\\"e\\\" $f\" g\\ h; i&&j||k|l&m\nn"), [vec!["a", "b c", "d \"e\" $f", "g h"], vec!["i"], vec!["j"], vec!["k"], vec!["l"], vec!["m"], vec!["n"]]);
        // Redirections and their targets, a here-string, numbers before them.
        assert_eq!(read("cmd a >out 2>&1 <in >>log &>all 3<>rw {fd}>x b <<< 'hi' c"), [vec!["cmd", "a", "b", "c"]]);
        // `$( )`, backquotes, `<( )`: commands of their own, as written in
        // their word; subshells and groups.
        assert_eq!(read("x=\"$(a b)\" `c d` e <(f g)"), [vec!["a", "b"], vec!["c", "d"], vec!["f", "g"], vec!["x=$(a b)", "`c d`", "e", "<(f g)"]]);
        assert_eq!(read("(a; b) && { c; }"), [vec!["a"], vec!["b"], vec!["{", "c"], vec!["}"]]);
        // Here-documents' bodies are no commands; comments neither.
        assert_eq!(read("cat <<'EOF' > f\nit's (not) a $(command)\nEOF\nnext # it's\nlast"), [vec!["cat"], vec!["next"], vec!["last"]]);
        assert_eq!(read("cat <<-X\n\t'\n\tX\nok"), [vec!["cat"], vec!["ok"]]);
        // $'…' with \', arithmetic, a case's patterns, `${…}` with quotes.
        assert_eq!(read("echo $'it\\'s' $(( 2 << 1 )) ${x:-'a b'}"), [vec!["echo", "it's", "$(( 2 << 1 ))", "${x:-'a b'}"]]);
        assert_eq!(read("case $x in a) b;; (c) d;; esac"), [vec!["case", "$x", "in", "a"], vec!["b"], vec!["c"], vec!["d"], vec!["esac"]]);
        // A line goes on after a backslash; `#` inside a word is no comment.
        assert_eq!(read("a \\\n b#c"), [vec!["a", "b#c"]]);
        // Each byte's place: a value's bytes back to where they sit.
        let c = crate::shell::commands("x 'ab'\\c").unwrap();
        assert_eq!(c[0].words[1].src, [(3, 4), (4, 5), (6, 8)]);
        assert_eq!(c[0].words[1].at, (2, 8));
        for bad in ["'", "\"", "$(", "`", "${", "$'", "$((", "a \"b $(c\" d", "<(x"] {
            assert!(crate::shell::commands(bad).is_none(), "{bad:?}");
        }
    }

    /// Part ENG-HIST7, finding 1: what masking a command line costs now that
    /// a shell's script is read (pictures mask every circle's at each build,
    /// History each run's once): agents' usual lines, each masked 20,000
    /// times, beside every word's rules alone (what a script word cost
    /// before). `cargo test --release --lib -- --ignored show_what_masking
    /// --nocapture`.
    #[test]
    #[ignore]
    fn show_what_masking_a_script_costs() {
        let lines: [&[&str]; 8] = [
            &["zsh", "-c", "cd /w/p && cargo build --release 2>&1 | tail -20"],
            &["zsh", "-c", "git status --short && git log --oneline -5 && git diff --stat"],
            &["bash", "-c", "rg -n 'fn masked' src/ | head -20"],
            &["zsh", "-c", "cd /w/p && python3 - <<'EOF'\nimport json\nprint(json.load(open('a.json'))['k'])\nEOF"],
            &["zsh", "-c", "for f in a b c; do echo \"$f\"; done > out.txt; sed -n 1,40p src/main.rs"],
            &["/bin/zsh", "-c", "curl -sS -H 'Authorization: Bearer abc' https://x.io/api | jq '.items[] | .name'"],
            &["cargo", "test", "--lib", "secrets"],
            &["/usr/bin/git", "-C", "/w/p", "status"],
        ];
        let n = 20_000;
        let (mut all_now, mut all_before) = (0.0, 0.0);
        for line in lines {
            let argv: Vec<String> = line.iter().map(|w| w.to_string()).collect();
            let t = std::time::Instant::now();
            for _ in 0..n {
                std::hint::black_box(mask(std::hint::black_box(&argv)));
            }
            let now = t.elapsed().as_secs_f64() * 1e6 / n as f64;
            let t = std::time::Instant::now();
            for _ in 0..n {
                std::hint::black_box(std::hint::black_box(&argv).iter().map(|w| word_masked(w)).collect::<Vec<_>>());
            }
            let before = t.elapsed().as_secs_f64() * 1e6 / n as f64;
            (all_now, all_before) = (all_now + now, all_before + before);
            eprintln!("{now:6.2} µs now, {before:6.2} µs by every word's rules alone: {:?}", argv.join(" ").chars().take(70).collect::<String>());
        }
        eprintln!("the eight lines: {all_now:.1} µs now, {all_before:.1} µs by every word's rules alone");
    }

    /// Part ENG-HIST7, the fifth review's findings 4, 5 and 6: what stays
    /// beside the fourth review's rules (each masked at 1ebd08e: a URL, an
    /// auth method, a certificate's path, a switch, a port, a playbook).
    #[test]
    fn the_fifth_reviews_near_misses_stay() {
        for line in [
            // vault's flags' values; az's certificate; RAR's `-p-`; poetry's
            // other subcommands.
            &["vault", "login", "-address", "https://vault.x.io:8200", "-method=oidc"][..],
            &["vault", "login", "-method", "userpass", "username=me"],
            &["vault", "login", "--namespace", "team", "-path", "oidc-prod", "-format", "json", "role=dev"],
            &["az", "login", "--service-principal", "-u", "appid", "-p", "/Users/me/cert.pem", "--tenant", "t"],
            &["az", "login", "--service-principal", "-u", "appid", "-p", "sp.pem"],
            &["unrar", "x", "-p-", "a.rar"],
            &["rar", "a", "-p-", "a.rar", "dir"],
            &["poetry", "run", "publish", "-p", "8080"],
            &["poetry", "-v", "run", "python", "publish.py", "-p", "8080"],
            // Switches named like secrets (finding 5): ansible's prompts,
            // mysql's --skip-password (their next word is a playbook, a
            // database); in a script too (`m`'s wrappers).
            &["ansible-playbook", "--ask-pass", "site.yml"],
            &["ansible-playbook", "-i", "hosts", "--ask-become-pass", "playbook.yml"],
            &["ansible-playbook", "--ask-vault-pass", "site.yml"],
            &["ansible-playbook", "--ask-vault-password", "--ask-sudo-pass", "site.yml"],
            &["mysql", "--skip-password", "mydb"],
            &["wget", "--keep-session-cookies", "https://x.io/file.zip"],
            &["npm", "install", "--always-auth", "left-pad"],
            // (In a word with blanks too, as an ssh's remote command is: every
            // word's rules, `flags`.)
            &["ssh", "host", "wget --keep-session-cookies https://x.io/f.zip && ansible-playbook --ask-pass site.yml"],
            // Beside finding 6's: add-internet-password's port, RAR's -hp
            // alone (it asks), HTTPie's other clusters, openssl's other MAC
            // options and its hex output.
            &["security", "add-internet-password", "-a", "me", "-s", "x.io", "-P", "443"],
            &["rar", "a", "-hp", "a.rar", "dir"],
            &["http", "-Fv", "x.io"],
            &["http", "-A", "bearer", "x.io"],
            &["openssl", "dgst", "-sha256", "-mac", "HMAC", "-macopt", "digest:SHA256", "f"],
            &["openssl", "rand", "-hex", "16"],
        ] {
            assert_eq!(m(line), line, "{line:?}");
        }
    }

    /// Part ENG-HIST7, the fifth review's findings 4, 5 and 6: what is still
    /// masked beside each near miss.
    #[test]
    fn the_fifth_reviews_shapes_are_masked() {
        assert_eq!(m(&["vault", "login", "-address", "https://v:8200", "hvs.CAESIJ"]), ["vault", "login", "-address", "https://v:8200", "***"]);
        assert_eq!(m(&["vault", "login", "-mfa", "totp:123456", "-method", "userpass", "username=me", "password=s3cret"]), ["vault", "login", "-mfa", "***", "-method", "userpass", "username=me", "password=***"]);
        assert_eq!(m(&["az", "login", "--service-principal", "-u", "id", "-p", "s3cret", "--tenant", "t"]), ["az", "login", "--service-principal", "-u", "id", "-p", "***", "--tenant", "t"]);
        assert_eq!(m(&["az", "acr", "login", "-n", "reg", "-u", "me", "-ps3cret"]), ["az", "acr", "login", "-n", "reg", "-u", "me", "-p***"]);
        assert_eq!(m(&["unrar", "x", "-ps3cret", "a.rar"]), ["unrar", "x", "-p***", "a.rar"]);
        assert_eq!(m(&["poetry", "-v", "publish", "-u", "__token__", "-p", "pypi-AgEIcHlw"]), ["poetry", "-v", "publish", "-u", "__token__", "-p", "***"]);
        // (Inside a script, each `***` laid over its own value: the kept text
        // between them found in order, though it repeats.)
        assert_eq!(m(&["curl", "https://x.io/?token=a1&b=&token=c2&b=&token=d3"]), ["curl", "https://x.io/?token=***&b=&token=***&b=&token=***"]);
        // (A word with blanks that's no script, an ssh's remote command: every
        // word's rules, a quoted value to its quote: Q35k survived once
        // scripts' words went by their command's rules.)
        assert_eq!(m(&["ssh", "host", "deploy --password=\"a b\" --token 'c d' ok"]), ["ssh", "host", "deploy --password=\"***\" --token '***' ok"]);
        // Leaks beside the new rules (finding 6): security's -X (hex),
        // RAR's -hp, HTTPie's -a at a cluster's end, curl's TLS password,
        // openssl's HMAC key, raw key and MAC key.
        assert_eq!(m(&["security", "add-generic-password", "-a", "me", "-s", "svc", "-X", "73336372657421"]), ["security", "add-generic-password", "-a", "me", "-s", "svc", "-X", "***"]);
        assert_eq!(m(&["rar", "a", "-hps3cret", "a.rar", "dir"]), ["rar", "a", "-hp***", "a.rar", "dir"]);
        assert_eq!(m(&["https", "-Fa", "user:s3cret", "x.io"]), ["https", "-Fa", "user:***", "x.io"]);
        assert_eq!(m(&["http", "-vFauser:s3cret", "x.io"]), ["http", "-vFauser:***", "x.io"]);
        assert_eq!(m(&["xh", "-Fa", "TOKEN123", "x.io"]), ["xh", "-Fa", "***", "x.io"]);
        assert_eq!(m(&["curl", "-ksSL", "--tlspassword", "s3cret", "--proxy-tlspassword", "p2", "https://x.io"]), ["curl", "-ksSL", "--tlspassword", "***", "--proxy-tlspassword", "***", "https://x.io"]);
        assert_eq!(m(&["openssl", "dgst", "-sha256", "-hmac", "s3cret", "file"]), ["openssl", "dgst", "-sha256", "-hmac", "***", "file"]);
        assert_eq!(m(&["openssl", "enc", "-aes-256-cbc", "-K", "00112233445566778899aabbccddeeff", "-iv", "0102", "-in", "f"]), ["openssl", "enc", "-aes-256-cbc", "-K", "***", "-iv", "0102", "-in", "f"]);
        assert_eq!(m(&["openssl", "dgst", "-mac", "HMAC", "-macopt", "hexkey:00112233", "-macopt", "key:s3cret", "f"]), ["openssl", "dgst", "-mac", "HMAC", "-macopt", "hexkey:***", "-macopt", "key:***", "f"]);
    }

    /// Part ENG-HIST6, the fourth review's findings 1 and 2 (and its question
    /// 5: no test held the hook's once-a-minute limit): a masking failure is
    /// said with its place in the source and how many there were since serve
    /// started, once a minute at most, never with its words; and counted.
    #[test]
    fn the_hook_says_a_masking_failure_with_its_place_once_a_minute() {
        let out = crate::sys::in_child("secrets::tests::child_the_hook_says_once_a_minute");
        let err = String::from_utf8_lossy(&out.stderr);
        assert!(out.status.success(), "{err}");
        let said: Vec<&str> = err.lines().filter(|l| l.contains("masking a command line failed")).collect();
        assert_eq!(said.len(), 2, "five over 61 s: said at the first and at 61 s alone: {err}");
        assert!(said[0].contains("at src/secrets.rs:") && said[0].contains("(a bug; 1 since serve started)"), "{err}");
        assert!(said[1].contains("(a bug; 5 since serve started)"), "{err}");
        assert!(!err.contains("s3cret") && !err.contains("planted"), "{err}");
    }

    /// (The child of `the_hook_says_a_masking_failure_with_its_place_once_a_minute`.)
    #[test]
    #[ignore]
    fn child_the_hook_says_once_a_minute() {
        if !crate::sys::is_child() {
            return;
        }
        use crate::caught::{count, Where, SKEW_S};
        let argv = vec!["curl".to_string(), "-ualice:s3cret".to_string()];
        FAIL.with(|f| f.set(1));
        for skew in [0, 0, 0, 30, 61] {
            SKEW_S.store(skew, std::sync::atomic::Ordering::Relaxed);
            assert_eq!(mask(&argv), ["***", "***"]);
        }
        FAIL.with(|f| f.set(0));
        let (n, at) = count(Where::Masking);
        assert_eq!(n, 5);
        assert!(at.is_some_and(|a| a.starts_with("src/secrets.rs:")), "the newest's place");
    }

    /// Part ENG-HIST6, the fourth review's finding 1: with stderr failing (a
    /// full disk under serve.err), the hook's `eprintln!` panicked inside the
    /// hook, and a panic there aborts the process: a masking failure ended
    /// serve. Now the line is let be, and the failure counted.
    #[test]
    fn a_masking_failure_while_stderr_fails_never_aborts() {
        let out = crate::sys::in_child_stderr_failing("secrets::tests::child_a_masking_failure_while_stderr_fails");
        let said = String::from_utf8_lossy(&out.stdout);
        assert!(out.status.success() && said.contains("1 passed"), "{:?}: {said}", out.status);
    }

    /// Part ENG-HIST6: serve's own log lines (`sys::say`: once a minute, a
    /// full disk's among them) never panic when stderr can't be written.
    #[test]
    fn serves_own_log_line_while_stderr_fails_never_panics() {
        let out = crate::sys::in_child_stderr_failing("secrets::tests::child_serves_own_log_line_while_stderr_fails");
        let said = String::from_utf8_lossy(&out.stdout);
        assert!(out.status.success() && said.contains("1 passed"), "{:?}: {said}", out.status);
    }

    /// (The child of `serves_own_log_line_while_stderr_fails_never_panics`.)
    #[test]
    #[ignore]
    fn child_serves_own_log_line_while_stderr_fails() {
        if !crate::sys::is_child() {
            return;
        }
        crate::sys::say(format_args!("comet-core serve: History dropped 1 of a space's chunks of touches: the disk is full"));
    }

    /// (The child of `a_masking_failure_while_stderr_fails_never_aborts`.)
    #[test]
    #[ignore]
    fn child_a_masking_failure_while_stderr_fails() {
        if !crate::sys::is_child() {
            return;
        }
        FAIL.with(|f| f.set(1));
        assert_eq!(mask(&["curl".to_string(), "-ualice:s3cret".to_string()]), ["***", "***"]);
        FAIL.with(|f| f.set(0));
        assert_eq!(crate::caught::count(crate::caught::Where::Masking).0, 1);
    }
}
