//! A shell's script read as sh reads it, enough to find its simple commands
//! and each word's value and place (part ENG-HIST7, the fifth review's
//! finding 1: masking's program rules never looked inside `zsh -c '…'`, and
//! agents run every command that way). Quotes (`'…'`, `"…"`, `$'…'`,
//! `$"…"`), backslashes, `$(…)`, `` `…` ``, `${…}`, `$((…))`, `<(…)` and
//! `>(…)`, subshells and groups, comments, redirections (their targets are
//! no command's words), here-strings and here-documents (their bodies are
//! data) are read; commands are cut at `;`, `&`, `|`, `&&`, `||`, newlines
//! and parentheses, and the commands inside `$(…)`, backquotes and `<(…)`
//! are commands of their own. What can't be read (a quote, a `$(`, a `${`
//! or a backquote left open, nesting past MAX_OPEN) is None: masking then
//! masks the whole script (secrets.rs).

/// A word of a command: its value as the program gets it (quotes taken,
/// backslashes read; `$(…)`, `${…}`, backquotes and `$NAME` as written),
/// each of its bytes' place in the script (`[from, to)`: a byte after a
/// backslash keeps the backslash), and where the whole word sits.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Word {
    pub value: String,
    pub src: Vec<(u32, u32)>,
    pub at: (u32, u32),
}

/// A simple command: its words, in order (no redirection, no target).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Command {
    pub words: Vec<Word>,
}

/// Nesting deeper than this (quotes in `$(…)` in quotes…) can't be read:
/// what's open is a recursion, so it's bounded.
pub const MAX_OPEN: usize = 64;

/// `script`'s simple commands, those inside `$(…)`, backquotes and
/// subshells among them; None if it can't be read.
pub fn commands(script: &str) -> Option<Vec<Command>> {
    if script.len() >= u32::MAX as usize {
        return None;
    }
    let mut r = Reader { b: script.as_bytes(), i: 0, out: Vec::new(), docs: Vec::new(), copied: 0 };
    r.cmds(End::Script, 0)?;
    Some(r.out)
}

/// What ends the commands being read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum End {
    /// The script's end.
    Script,
    /// A `)`: of `$(`, `(`, `<(`, a word's group.
    Paren,
    /// A backquote.
    Backquote,
}

struct Reader<'a> {
    b: &'a [u8],
    i: usize,
    out: Vec<Command>,
    /// Here-documents whose bodies come after the next newline: each one's
    /// end line, and whether its leading tabs go (`<<-`).
    docs: Vec<(Vec<u8>, bool)>,
    /// Bytes copied as written into words (`$(…)` in a word, in a word…):
    /// past COPIED a script can't be read, so no nesting makes the reading
    /// take more than a few times the script's own size.
    copied: usize,
}

/// How many bytes a script's words may copy as written, beside three times
/// its own size (`"$(…)"` copies its text once, in its word).
const COPIED: usize = 4096;

/// A word being read: its value's bytes and each one's place.
#[derive(Default)]
struct Building {
    value: Vec<u8>,
    src: Vec<(u32, u32)>,
}

impl Building {
    fn push(&mut self, byte: u8, from: usize, to: usize) {
        self.value.push(byte);
        self.src.push((from as u32, to as u32));
    }
}

impl Reader<'_> {
    /// The script's bytes `from..to` into `w` as they are; None past the
    /// copying's bound.
    fn raw(&mut self, w: &mut Building, from: usize, to: usize) -> Option<()> {
        self.copied += to.saturating_sub(from);
        if self.copied > 3 * self.b.len() + COPIED {
            return None;
        }
        for (k, &c) in self.b.iter().enumerate().take(to).skip(from) {
            w.push(c, k, k + 1);
        }
        Some(())
    }

    /// Commands up to `end`, each pushed to `out` as it ends.
    fn cmds(&mut self, end: End, depth: usize) -> Option<()> {
        if depth > MAX_OPEN {
            return None;
        }
        let b = self.b;
        let mut words: Vec<Word> = Vec::new();
        // The next word is a redirection's target or a here-document's end
        // line: not the command's.
        let mut target = false;
        loop {
            // Blanks, and a backslash before a newline (the line goes on).
            while let Some(&c) = b.get(self.i) {
                match c {
                    b' ' | b'\t' => self.i += 1,
                    b'\\' if b.get(self.i + 1) == Some(&b'\n') => self.i += 2,
                    _ => break,
                }
            }
            let Some(&c) = b.get(self.i) else {
                self.done(&mut words);
                return (end == End::Script).then_some(());
            };
            let next = b.get(self.i + 1).copied();
            match c {
                b'\n' => {
                    self.done(&mut words);
                    target = false;
                    self.i += 1;
                    self.bodies();
                }
                b';' | b'|' => {
                    self.done(&mut words);
                    target = false;
                    self.i += 1;
                    while matches!(b.get(self.i), Some(b';' | b'&' | b'|')) {
                        self.i += 1;
                    }
                }
                // `&>`, `&>>`: both outputs to a file.
                b'&' if next == Some(b'>') => {
                    self.i += 2;
                    if b.get(self.i) == Some(&b'>') {
                        self.i += 1;
                    }
                    target = true;
                }
                b'&' => {
                    self.done(&mut words);
                    target = false;
                    self.i += 1;
                    if b.get(self.i) == Some(&b'&') {
                        self.i += 1;
                    }
                }
                // `((…))`: arithmetic, no command.
                b'(' if next == Some(b'(') => {
                    self.done(&mut words);
                    self.i += 2;
                    self.arith(depth + 1)?;
                }
                b'(' => {
                    self.done(&mut words);
                    self.i += 1;
                    self.cmds(End::Paren, depth + 1)?;
                }
                b')' => {
                    self.done(&mut words);
                    target = false;
                    self.i += 1;
                    if end == End::Paren {
                        return Some(());
                    }
                    // (One that closes nothing: a case pattern's.)
                }
                b'`' if end == End::Backquote => {
                    self.done(&mut words);
                    self.i += 1;
                    return Some(());
                }
                b'<' | b'>' if next != Some(b'(') => {
                    self.io_number(&mut words);
                    let rest = &b[self.i..];
                    if rest.starts_with(b"<<<") {
                        self.i += 3;
                        target = true;
                    } else if rest.starts_with(b"<<") {
                        // A here-document: its end line is the next word,
                        // its body the lines after this one.
                        self.i += 2;
                        let tabs = b.get(self.i) == Some(&b'-');
                        self.i += tabs as usize;
                        while matches!(b.get(self.i), Some(b' ' | b'\t')) {
                            self.i += 1;
                        }
                        if b.get(self.i).is_some_and(|&c| !b" \t\n;&|<>()".contains(&c)) {
                            let w = self.word(end, depth)?;
                            self.docs.push((w.value.into_bytes(), tabs));
                        }
                    } else {
                        self.i += 1;
                        if matches!(b.get(self.i), Some(b'>' | b'&' | b'|')) {
                            self.i += 1;
                        }
                        target = true;
                    }
                }
                // A comment, to the line's end.
                b'#' => {
                    while b.get(self.i).is_some_and(|&c| c != b'\n') {
                        self.i += 1;
                    }
                }
                _ => {
                    let w = self.word(end, depth)?;
                    match target {
                        true => target = false,
                        false => words.push(w),
                    }
                }
            }
        }
    }

    /// The command read so far ends.
    fn done(&mut self, words: &mut Vec<Word>) {
        if !words.is_empty() {
            self.out.push(Command { words: std::mem::take(words) });
        }
    }

    /// A redirection's number right before it (`2>&1`, `{fd}>f`) is no
    /// word of the command.
    fn io_number(&self, words: &mut Vec<Word>) {
        let Some(w) = words.last() else { return };
        let raw = &self.b[w.at.0 as usize..w.at.1 as usize];
        let fd = raw.iter().all(u8::is_ascii_digit) || (raw.len() > 2 && raw[0] == b'{' && raw[raw.len() - 1] == b'}');
        if w.at.1 as usize == self.i && fd {
            words.pop();
        }
    }

    /// The bodies of the here-documents of the line just ended: skipped,
    /// each to its end line (or the script's end).
    fn bodies(&mut self) {
        let b = self.b;
        for (last, tabs) in std::mem::take(&mut self.docs) {
            while self.i < b.len() {
                let e = b[self.i..].iter().position(|&c| c == b'\n').map_or(b.len(), |k| self.i + k);
                let mut line = &b[self.i..e];
                while tabs && line.first() == Some(&b'\t') {
                    line = &line[1..];
                }
                self.i = (e + 1).min(b.len());
                if line == &last[..] {
                    break;
                }
            }
        }
    }

    /// One word, from `i`: to an unquoted blank, a newline or an operator.
    fn word(&mut self, end: End, depth: usize) -> Option<Word> {
        if depth > MAX_OPEN {
            return None;
        }
        let b = self.b;
        let start = self.i;
        let mut w = Building::default();
        while let Some(&c) = b.get(self.i) {
            let next = b.get(self.i + 1).copied();
            match c {
                b' ' | b'\t' | b'\n' | b';' | b'&' | b'|' | b')' => break,
                // `<(…)`, `>(…)`: a command's output (or input) as a file.
                b'<' | b'>' if next == Some(b'(') => {
                    let from = self.i;
                    self.i += 2;
                    self.cmds(End::Paren, depth + 1)?;
                    self.raw(&mut w, from, self.i)?;
                }
                b'<' | b'>' => break,
                b'`' if end == End::Backquote => break,
                b'`' => {
                    let from = self.i;
                    self.i += 1;
                    self.cmds(End::Backquote, depth + 1)?;
                    self.raw(&mut w, from, self.i)?;
                }
                // A group in a word: an array's `(a b)`, a glob's, `f()`.
                b'(' => {
                    let from = self.i;
                    self.i += 1;
                    self.cmds(End::Paren, depth + 1)?;
                    self.raw(&mut w, from, self.i)?;
                }
                b'\\' => match next {
                    Some(b'\n') => self.i += 2,
                    Some(n) => {
                        w.push(n, self.i, self.i + 2);
                        self.i += 2;
                    }
                    None => {
                        w.push(c, self.i, self.i + 1);
                        self.i += 1;
                    }
                },
                b'\'' => {
                    let close = self.i + 1 + b[self.i + 1..].iter().position(|&q| q == b'\'')?;
                    for (k, &q) in b.iter().enumerate().take(close).skip(self.i + 1) {
                        w.push(q, k, k + 1);
                    }
                    self.i = close + 1;
                }
                b'"' => {
                    self.i += 1;
                    self.dquote(&mut w, depth + 1)?;
                }
                b'$' if next == Some(b'\'') => {
                    self.i += 2;
                    self.ansi(&mut w)?;
                }
                b'$' if next == Some(b'"') => {
                    self.i += 2;
                    self.dquote(&mut w, depth + 1)?;
                }
                b'$' if matches!(next, Some(b'(' | b'{')) => {
                    let from = self.i;
                    self.subst(depth + 1)?;
                    self.raw(&mut w, from, self.i)?;
                }
                _ => {
                    w.push(c, self.i, self.i + 1);
                    self.i += 1;
                }
            }
        }
        let value = String::from_utf8(w.value).ok()?;
        Some(Word { value, src: w.src, at: (start as u32, self.i as u32) })
    }

    /// Inside `"…"`, from after its quote: `\` before `$`, `` ` ``, `"`,
    /// `\` and a newline; `$(…)`, `${…}` and backquotes as written.
    fn dquote(&mut self, w: &mut Building, depth: usize) -> Option<()> {
        if depth > MAX_OPEN {
            return None;
        }
        let b = self.b;
        loop {
            let &c = b.get(self.i)?;
            let next = b.get(self.i + 1).copied();
            match c {
                b'"' => {
                    self.i += 1;
                    return Some(());
                }
                b'\\' => match next {
                    Some(b'\n') => self.i += 2,
                    Some(n @ (b'$' | b'`' | b'"' | b'\\')) => {
                        w.push(n, self.i, self.i + 2);
                        self.i += 2;
                    }
                    _ => {
                        w.push(c, self.i, self.i + 1);
                        self.i += 1;
                    }
                },
                b'$' if matches!(next, Some(b'(' | b'{')) => {
                    let from = self.i;
                    self.subst(depth + 1)?;
                    self.raw(w, from, self.i)?;
                }
                b'`' => {
                    let from = self.i;
                    self.i += 1;
                    self.cmds(End::Backquote, depth + 1)?;
                    self.raw(w, from, self.i)?;
                }
                _ => {
                    w.push(c, self.i, self.i + 1);
                    self.i += 1;
                }
            }
        }
    }

    /// Inside `$'…'`, from after its quote: `\'`, `\\` and `\"` read, other
    /// escapes as written.
    fn ansi(&mut self, w: &mut Building) -> Option<()> {
        let b = self.b;
        loop {
            let &c = b.get(self.i)?;
            match c {
                b'\'' => {
                    self.i += 1;
                    return Some(());
                }
                b'\\' => {
                    let &n = b.get(self.i + 1)?;
                    match n {
                        b'\'' | b'\\' | b'"' => w.push(n, self.i, self.i + 2),
                        _ => {
                            w.push(c, self.i, self.i + 1);
                            w.push(n, self.i + 1, self.i + 2);
                        }
                    }
                    self.i += 2;
                }
                _ => {
                    w.push(c, self.i, self.i + 1);
                    self.i += 1;
                }
            }
        }
    }

    /// `$(…)`, `$((…))` or `${…}`, from its `$`.
    fn subst(&mut self, depth: usize) -> Option<()> {
        if depth > MAX_OPEN {
            return None;
        }
        let b = self.b;
        match (b.get(self.i + 1), b.get(self.i + 2)) {
            (Some(b'('), Some(b'(')) => {
                self.i += 3;
                self.arith(depth + 1)
            }
            (Some(b'('), _) => {
                self.i += 2;
                self.cmds(End::Paren, depth + 1)
            }
            _ => {
                self.i += 2;
                self.brace(depth + 1)
            }
        }
    }

    /// Inside `((…))`, from after both parentheses: to the two that close
    /// them (no command in it but in `$(…)` and backquotes).
    fn arith(&mut self, depth: usize) -> Option<()> {
        if depth > MAX_OPEN {
            return None;
        }
        let b = self.b;
        let mut open = 2usize;
        loop {
            let &c = b.get(self.i)?;
            match c {
                b'(' => {
                    open += 1;
                    self.i += 1;
                }
                b')' => {
                    open -= 1;
                    self.i += 1;
                    if open == 0 {
                        return Some(());
                    }
                }
                b'$' if matches!(b.get(self.i + 1), Some(b'(' | b'{')) => self.subst(depth + 1)?,
                _ => self.other(c, depth)?,
            }
        }
    }

    /// Inside `${…}`, from after its brace: to the brace that closes it.
    fn brace(&mut self, depth: usize) -> Option<()> {
        if depth > MAX_OPEN {
            return None;
        }
        let b = self.b;
        loop {
            let &c = b.get(self.i)?;
            match c {
                b'}' => {
                    self.i += 1;
                    return Some(());
                }
                b'$' if matches!(b.get(self.i + 1), Some(b'(' | b'{')) => self.subst(depth + 1)?,
                _ => self.other(c, depth)?,
            }
        }
    }

    /// One byte (or a quote, a backquote, an escape) inside `((…))` or
    /// `${…}`, where nothing is a word of a command.
    fn other(&mut self, c: u8, depth: usize) -> Option<()> {
        let b = self.b;
        match c {
            b'\\' => {
                b.get(self.i + 1)?;
                self.i += 2;
            }
            b'\'' => self.i += 2 + b[self.i + 1..].iter().position(|&q| q == b'\'')?,
            b'"' => {
                self.i += 1;
                self.dquote(&mut Building::default(), depth + 1)?;
            }
            b'`' => {
                self.i += 1;
                self.cmds(End::Backquote, depth + 1)?;
            }
            _ => self.i += 1,
        }
        Some(())
    }
}

/// Programs that run the rest of their words as a command, and their options
/// that take the next word as a value (one attached to a short one, or after
/// a long one's `=`, takes none).
const WRAPPERS: [(&str, &[&str]); 18] = [
    ("env", &["-u", "-C", "-S", "-P", "--unset", "--chdir", "--split-string"]),
    ("sudo", &["-u", "-g", "-p", "-C", "-c", "-h", "-r", "-t", "-T", "-D", "-R", "-U", "--user", "--group", "--prompt", "--close-from", "--host", "--role", "--type", "--command-timeout", "--chdir", "--chroot", "--other-user"]),
    ("doas", &["-u", "-C"]),
    ("nice", &["-n", "--adjustment"]),
    ("nohup", &[]),
    ("time", &["-o", "-f", "--output", "--format"]),
    ("timeout", &["-s", "-k", "--signal", "--kill-after"]),
    ("xargs", &["-n", "-I", "-J", "-L", "-P", "-R", "-S", "-s", "-d", "-E", "-a", "--max-args", "--replace", "--max-lines", "--max-procs", "--delimiter", "--eof", "--arg-file", "--max-chars", "--process-slot-var"]),
    ("exec", &["-a"]),
    ("command", &[]),
    ("builtin", &[]),
    ("stdbuf", &["-i", "-o", "-e", "--input", "--output", "--error"]),
    ("caffeinate", &["-t", "-w"]),
    ("ionice", &["-c", "-n", "-p", "-P", "-u", "--class", "--classdata"]),
    ("unbuffer", &[]),
    ("setsid", &[]),
    ("busybox", &[]),
    ("noglob", &[]),
];

/// A script's words before a command that are none of its (`if`, `then`,
/// `do`, `!`, a group's brace).
const KEYWORDS: [&str; 14] = ["!", "{", "}", "if", "then", "else", "elif", "fi", "do", "done", "while", "until", "nocorrect", "coproc"];

/// `NAME=value`, `NAME+=value`, `NAME[KEY]=value`: an assignment before a
/// command (or env's).
pub fn is_assignment(w: &str) -> bool {
    let b = w.as_bytes();
    if !b.first().is_some_and(|c| c.is_ascii_alphabetic() || *c == b'_') {
        return false;
    }
    let mut j = 1;
    while b.get(j).is_some_and(|c| c.is_ascii_alphanumeric() || *c == b'_') {
        j += 1;
    }
    if b.get(j) == Some(&b'[') {
        match b[j..].iter().position(|&c| c == b']') {
            Some(k) => j += k + 1,
            None => return false,
        }
    }
    if b.get(j) == Some(&b'+') {
        j += 1;
    }
    b.get(j) == Some(&b'=')
}

/// Where a command's own words start in `words`: past the assignments
/// before it, a script's keywords and a function's `name()`, and the
/// programs that run the rest of their words as a command (`sudo -u me`,
/// `env A=1`, `nice -n 5`, `timeout 30`, `xargs -n1`, `exec`, …) with their
/// options. `words.len()` if none is left.
pub fn command_start(words: &[String]) -> usize {
    let mut k = 0;
    while let Some(w) = words.get(k) {
        if KEYWORDS.contains(&w.as_str()) || is_assignment(w) || (w.len() > 2 && w.ends_with("()")) {
            k += 1;
            continue;
        }
        if w == "function" {
            k += 2;
            continue;
        }
        let name = w.rsplit('/').next().unwrap_or(w);
        let Some(&(prog, takes)) = WRAPPERS.iter().find(|(p, _)| *p == name) else { break };
        k += 1;
        while let Some(o) = words.get(k) {
            if o == "--" {
                k += 1;
                break;
            }
            let option = (o.starts_with('-') && o.len() > 1) || (prog == "env" && o == "-");
            if !option {
                break;
            }
            k += 1;
            if o.starts_with("--") {
                k += (!o.contains('=') && takes.contains(&o.as_str())) as usize;
                continue;
            }
            // A cluster: the first letter that takes a value takes the rest
            // of the word, or the next word.
            if let Some(n) = o.bytes().skip(1).position(|c| takes.iter().any(|t| t.len() == 2 && t.as_bytes()[1] == c)) {
                k += (n + 2 == o.len()) as usize;
            }
        }
        match prog {
            // timeout's duration.
            "timeout" => k += 1,
            // env's and sudo's assignments.
            "env" | "sudo" => {
                while words.get(k).is_some_and(|w| is_assignment(w)) {
                    k += 1;
                }
            }
            _ => {}
        }
    }
    k.min(words.len())
}

/// Shells whose `-c` takes a script.
pub const SHELLS: [&str; 12] = ["sh", "bash", "zsh", "dash", "ksh", "ksh93", "mksh", "ash", "yash", "posh", "fish", "rbash"];

/// The places of the scripts in a command line: the word a shell's `-c`
/// takes, wherever the shell is in it (`bash -c S`, `bash -lc S`, `zsh -o
/// pipefail -c S`, `sudo sh -c S`, `docker run img sh -c S`, `xargs sh -c
/// S`, fish's `--command S`).
pub fn scripts(argv: &[String]) -> Vec<usize> {
    let mut out = Vec::new();
    let mut j = 0;
    while j < argv.len() {
        let w = &argv[j];
        let name = w.rsplit('/').next().unwrap_or(w);
        // (A login shell's name starts with `-`.)
        let name = if j == 0 { name.trim_start_matches('-') } else { name };
        if SHELLS.contains(&name) {
            if let Some(s) = script_of(argv, j) {
                out.push(s);
                j = s + 1;
                continue;
            }
        }
        j += 1;
    }
    out
}

/// The script of the shell at `j`: the first word after its options when
/// one of them is `-c` (alone or in a cluster: `-lc`, `-ce`, `-euxc`);
/// `-o` and `-O` take the next word, bash's `--rcfile` and `--init-file`
/// too, `--` ends them.
fn script_of(argv: &[String], j: usize) -> Option<usize> {
    let mut c = false;
    let mut k = j + 1;
    while let Some(w) = argv.get(k) {
        if w == "--" {
            k += 1;
            break;
        }
        if let Some(long) = w.strip_prefix("--") {
            k += 1;
            match long {
                "command" => c = true,
                "rcfile" | "init-file" | "init-command" | "emulate" => k += 1,
                _ => {}
            }
            continue;
        }
        if (w.starts_with('-') || w.starts_with('+')) && w.len() > 1 {
            k += 1;
            for ch in w.bytes().skip(1) {
                match ch {
                    b'c' => c = true,
                    b'o' | b'O' => k += 1,
                    _ => {}
                }
            }
            continue;
        }
        break;
    }
    (c && k < argv.len()).then_some(k)
}
