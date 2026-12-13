# comet's complete History in the engine: the contract (part ENG-HIST, Dec 13 2026)

Round 3's foundation (round3-notes.md item 4, the owner: "You said it won't miss. everything is recorded"): comet-core
keeps every touch of a watched space for the History length and answers what the mod asks about the past with
complete lists. The mod's History halves keep their rows (names, times, counts), but no longer the files of each row:
those come from the engine when a row is hovered, and the live focus asks for exactly the focused programs' files.
No old shape is kept for anything (nothing of this has shipped); every new field and ask is new.

## 1. Words

- **Touch:** what the record counts as one (DESIGN §3, space.rs `Watched::touch`): a program's acts on one file within
  a second are one touch, the most done in it (a read written within its second is a write; with exact changes on, an
  opening to write is a read until its close says it changed, then a write). A rename onto a file and a link are
  touches of the new name, a delete is a touch of the deleted file (kind `gone`). A rename's touch is the new name's
  own even when the record folds it into the history the rename moved there (a file written as `.x.tmp` and renamed
  onto `x` keeps its write where it happened, and `x` gets the rename's); a file made and deleted within one second is
  one touch, `gone`, that made the file (`did` new, as its box says). A rename's old name gets its departure, as the
  live picture crosses its box out: a touch `gone` with `moved_to` its new name, or the run's touch of it within its
  second becomes that (a temp file written and renamed onto its name: one touch, `gone`, moved to the name); a save
  through a backup's own departure is part of the save (part ENG-HIST3, the review's finding 9). With exact changes
  on, an opening to write the record merged into a read within its second waits for its close like an opening of its
  own: closed changed, that touch is a write (finding 11). A save through a backup (the editor renames `a`
  to `a~`, makes `a` again and deletes `a~` within the second) is a write of `a`: the backup gets no touch of its own
  while Backup files in saves is off, and its two (made, deleted: one touch) while it's on. What the record never takes is never
  stored either: other accounts' events (unless Settings › Show › Other accounts' programs is on), library reads while
  Library reads is off (`hidden_reads` counts those, as now), a save's backup while Backup files in saves is off (the
  save is the file's touch, `held.backups` counts it). So a History answer and the pictures always agree on what was a
  touch.
- **Kind:** `read`, `write`, `new` (made at a path with no box), `gone` (deleted), as a picture's `places` say them.
- **Run:** one process, from its exec to its exit: its key `PID@START_MS` (as a family root's circle id spells it),
  pid, name (the newest, an exec renames it), command line (cut as pictures cut it; `NAME=value` values always hidden
  as `•••` and well-known secrets' values masked as `***`, Show › values or not, since a run can go to disk), start,
  end.
- **Secrets in command lines** (part ENG-HIST3, the review's finding 15; part ENG-HIST4, the second review's findings 13
  and 14; src/secrets.rs): before a command line goes
  into History (memory, its files, any answer) and into pictures and `execs` while Settings › Show › Values in commands
  is off, these values read `***`, what names them staying:

  | Shape | Example | Masked |
  |---|---|---|
  | Authorization, Proxy-Authorization header (its scheme kept) | `-H "Authorization: Bearer abc"` | `Authorization: Bearer ***` |
  | A secret's header (name's last part a secret word, below), at a word's start or after a blank, a quote or `=` | `X-Api-Key: k1`, `X-Amz-Security-Token: F` | `X-Api-Key: ***` |
  | A Cookie header | `-H "Cookie: session=abc; theme=dark"` | `Cookie: ***` |
  | A Bearer value at a word's or a value's start | `"Bearer abc"` | `Bearer ***` |
  | A URL's password | `https://me:tok@github.com/o/r` | `https://me:***@github.com/o/r` |
  | A token as a URL's user (a known token's prefix, or 20 letters or more) | `https://ghp_…@github.com/o/r` | `https://***@github.com/o/r` |
  | A query's or a form's value named like a secret (Azure's `sig` too) | `?access_token=t&page=2`, `-d user=me&password=p`, `?sv=…&sig=x` | `access_token=***`, `password=***`, `sig=***` |
  | X-Amz-* signing values | `X-Amz-Credential=…&X-Amz-Signature=…` | `X-Amz-Credential=***&X-Amz-Signature=***` |
  | JSON's `"name": value` named like a secret | `-d '{"username":"me","password":"hunter2"}'` | `"password":"***"` |
  | `name=value` named like a secret inside a word with blanks (libpq's conninfo, a script) or after `:` or `/` (npm's `.npmrc` keys) | `psql "host=db password=s3cret"`, `//registry.npmjs.org/:_authToken=npm_x` | `password=***`, `_authToken=***` |
  | An AWS access key id (its kind kept) | `AKIAIOSFODNN7EXAMPLE` | `AKIA***` |
  | An AWS secret access key (40 of A-Z a-z 0-9 / +, mixed, at most two `/`, not from one) | `wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY` | `***` |
  | An AWS secret key after its name, any `/` | `aws configure set aws_secret_access_key /a/b/c…`, `--secret-access-key …` | `***` |
  | Known tokens anywhere (ghp_ gho_ ghu_ ghs_ ghr_ github_pat_ glpat- xoxa- xoxb- xoxp- xoxr- xoxs- sk_live_ sk_test_ rk_live_ rk_test_ AIza npm_, then 16 or more letters; the prefix kept) | `echo ghp_abc…`, `xoxb-123…` | `ghp_***`, `xoxb-***` |
  | A secret's flag (camelCase names split; Java's `-D` properties) | `--password p`, `--token=t`, `--api-key k`, `--passphrase p`, `--accessToken t`, `--clientSecret=s`, `-Dpassword=x`, `-Djavax.net.ssl.keyStorePassword=y` | `--password ***`, `--token=***`, `-Dpassword=***` |
  | `key` alone (or a key of no secret's kind) whose value isn't a path, a number or JSON | `--key Zm9vYmFy` | `--key ***` |
  | A key of a secret's kind (api, secret, access, private, client, auth, signing, encryption, session, master, account, app) unless plainly a file | `--private-key Zm9v`, `"apiKey":987` | `--private-key ***`, `"apiKey":***` |
  | `pass` alone unless a small number | `--pass hunter2` | `--pass ***` |
  | curl's user and password, after the first `:` (`-u`, `--user`, `-U`, `--proxy-user`, attached `-ualice:x`); an API key as the user (`sk_live_…:`) whole | `curl -u alice:s3cret`, `curl -u sk_live_…:` | `-u alice:***`, `-u ***:` |
  | curl's cookies (`-b`, `--cookie` with `name=value`) | `curl -b sid=abc` | `-b ***` |
  | A registry's login `-p` (docker, podman, nerdctl, buildah, skopeo, oras, helm registry, finch), twine's `-p`, redis-cli's `-a`, zip's and unzip's `-P` (and attached) | `docker login -u me -p s3cret`, `redis-cli -a s3cret`, `zip -P s3cret` | `-p ***`, `-a ***`, `-P ***` |
  | kubectl's literals, always | `--from-literal=password=s3cret`, `--from-literal user=app` | `--from-literal=password=***`, `user=***` |
  | mysql's family's and 7-Zip's attached `-pVALUE`; sshpass's `-p VALUE` too | `mysql -pS3cret db`, `7z a -ps3cret x.7z`, `sshpass -p pw ssh h` | `-p***`, `-p ***` |
  | Each of these inside a shell's script, each command by its own program's rules (part ENG-HIST7, the fifth review's finding 1: below); a header there not in quotes up to the next blank | `zsh -c 'cd /w/p && security unlock-keychain -p s k > out.txt'`, `curl -H "Authorization: Bearer a" https://u:p@x/?token=t`, `echo token: abc; ls` | `-p ***`, each where it sits, `token: ***; ls` |
  | A program run by another, past the runner's options and assignments (sudo, doas, env, nice, nohup, time, timeout, xargs, exec, command, stdbuf, caffeinate, …: part ENG-HIST7) | `sudo -u me mysql -ps db`, `env -i A=1 curl -u a:b x`, `nice -n 5 timeout 30 mysql -ps` | `-p***`, `-u a:***` |
  | curl's `-u` in a cluster of short flags, the next word or attached (part ENG-HIST5, the third review's finding 12) | `curl -ku admin:pw`, `-sSu`, `-fsSLu`, `-kuadmin:pw` | `-ku admin:***`, `-kuadmin:***` |
  | cargo login's token: every word after `login` that isn't a flag | `cargo login cio_x`, `cargo +nightly login --registry r cio_x` | `login ***`, `--registry *** ***` |
  | gh secret set's value | `gh secret set K --body s`, `-b s`, `--body=s`, `-bs` | `--body ***`, `-b ***`, `--body=***`, `-b***` |
  | A config's value under a secret's key (any of its parts: npm's `_auth`, `_password`, `_authToken`, poetry's `pypi-token.*`), poetry's `http-basic.NAME USER PASSWORD`'s password | `npm config set _auth V`, `npm set //r/:_authToken V`, `poetry config pypi-token.pypi V`, `poetry config http-basic.r me pw` | `_auth ***`, `pypi-token.pypi ***`, `http-basic.r me ***` |
  | ssh-keygen's new and old passphrases | `ssh-keygen -N pw`, `-P old` | `-N ***`, `-P ***` |
  | A name ending in `bearer` or `cookies`; Secrets Manager's `--secret-string`, `--secret-binary` | `curl --oauth2-bearer T`, `ffmpeg -cookies "s=1"`, `aws secretsmanager create-secret --secret-string s` | `--oauth2-bearer ***`, `-cookies ***`, `--secret-string ***` |
  | curl's certificate password, after its first `:` | `--cert c.pem:pw`, `-E c.pem:pw`, `--cert=c.pem:pw`, `-Ec.pem:pw` | `--cert c.pem:***` |
  | A value in quotes, to its closing quote (libpq's conninfo, a script's flags) | `psql "dbname=x password='s3 cret'"`, `sh -c 'deploy --password="a b"'` | `password='***'`, `--password="***"` |
  | A flag's value that is itself `name=value` | `terraform apply -var=db_password=x` | `-var=db_password=***` |
  | macOS's `security`, by its subcommand (part ENG-HIST6, the fourth review's finding 5): `-w` adding a password, `-p` unlocking or making a keychain or setting its password (`-o` the old one), `-P` an import's or export's passphrase, `-k` the keychain's password setting a partition list | `security add-generic-password -a me -s svc -w s`, `security unlock-keychain -p s k`, `security import c.p12 -P s`, `security set-key-partition-list -S apple: -s -k s k` | `-w ***`, `-p ***`, `-P ***`, `-k ***` |
  | keytool's and jarsigner's passwords (`-storepass`, `-keypass`, `-srcstorepass`, `-deststorepass`, `-srckeypass`, `-destkeypass`, keytool's `-new`) | `keytool -genkey -storepass s -keypass t` | `-storepass *** -keypass ***` |
  | HTTPie's and xh's `-a` (`--auth`, attached): after the first `:`; with no `:` (a bearer token, or a user it asks for) whole | `http -a user:s x.io`, `xh -a user:s`, `http -A bearer -a TOKEN` | `-a user:***`, `-a ***` |
  | curl's `-E` and `-b` in a cluster of switches (`-kE`, `-kb`), the next word or attached | `curl -kE c.pem:pw`, `curl -kb sid=abc` | `-kE c.pem:***`, `-kb ***` |
  | poetry's `publish -p`, mongosh's and mongo's `-p`, az's `login -p`, doctl's `-t`, RAR's attached `-pVALUE` | `poetry publish -u __token__ -p T`, `mongosh -u admin -p s`, `az login -u me -p s`, `doctl auth init -t T`, `unrar x -ps a.rar` | `-p ***`, `-t ***`, `-p***` |
  | vault login's token: every word after `login` that isn't a flag, has no `=` and isn't the value of a flag that takes one (`-address URL`, `-method NAME`, …; `-mfa`'s stays masked: part ENG-HIST7, the fifth review's finding 4) | `vault login hvs.CAES…`, `vault login -address https://v:8200 hvs.X` | `login ***`, `-address https://v:8200 ***` |
  | openssl's `-k`; its `-pass`, `-passin`, `-passout`: `pass:VALUE`'s value (`env:`, `file:`, `fd:`, `stdin` stay), anything else whole | `openssl enc -aes-256-cbc -k s`, `-passout pass:s`, `-passin s` | `-k ***`, `pass:***`, `-passin ***` |
  | htpasswd `-b`'s password, its last word | `htpasswd -b .htpasswd user s`, `htpasswd -nbB user s` | `user ***` |
  | security's `-X` (adding a password, in hex), RAR's `-hpVALUE`, HTTPie's and xh's `-a` at a cluster's end, curl's `--tlspassword` and `--proxy-tlspassword`, openssl's `-hmac`, `-K` and `-macopt key:`/`hexkey:` (part ENG-HIST7, the fifth review's finding 6) | `security add-generic-password -a me -s svc -X 7333…`, `rar a -hps a.rar`, `https -Fa user:s x.io`, `curl --tlspassword s`, `openssl dgst -hmac s f`, `openssl enc -K 0011… -iv 01`, `-macopt hexkey:0011…` | `-X ***`, `-hp***`, `-Fa user:***`, `--tlspassword ***`, `-hmac ***`, `-K ***`, `hexkey:***` |

  A name is a secret's when its last part (cut at `-`, `_`, `.`, `:`, `/` and where a small letter meets a capital) is
  password, passwd, passphrase, pass, token, secret, apikey, signature, sig, credential(s), auth, pwd, cookie or
  authorization (`access_token`, `X-Amz-Signature`, `--api-key`, `keyStorePassword`), or `key` as above. Where a value
  can't be told apart from a secret, it's masked: a `***` costs little, a leaked secret a lot. Near misses stay as they
  are, a line each:

  | Near miss | Stays |
  |---|---|
  | ssh's, rsync's and mkdir's `-p`; mysql's `-p` alone (it asks) | `ssh -p 22`, `rsync -pav`, `mkdir -p a/b`, `mysql -p db` |
  | A name whose last part isn't a secret's; a flag with no value | `--token-file f`, `--keyboard`, `--no-password`, `--hotkey F5`, `--monkeyBusiness 1` |
  | A query of no secret's name | `token_type=bearer`, `monkey=1`, `sort=key` |
  | A header that isn't a secret's; a URL's short user; scp's shape | `Content-Type: …`, `https://me@x.io`, `https://bob@git.example.net`, `git@github.com:o/r` |
  | A git hash (small hex), a 40-letter path, a key id's look-alike longer than one | `0123…cdef01234567`, `src/app/Main2Window/…`, `AKIAIOSFODNN7EXAMPLEXX` |
  | An AWS-key-shaped run with three or more `/` and no secret's name before it | `aaaa/bbbb/cccc/dddd/Eeee1/ffff/gggg/hhh1` |
  | "Bearer" in prose, a time, a port | "the bearer of news", `10:30`, `http://localhost:8080/x` |
  | `TOKEN=v` (the `•••` rule's) | `env TOKEN=abc gh` |
  | `key` with a path, an S3 object's key, a file, a number | `--key reports/2026/q4.csv`, `curl --key client.pem`, `openssl req -key private.pem`, `sort --key=2`, `--sort-key 2`, `--ssh-key ~/.ssh/id_ed25519`, `--key -` |
  | ffmpeg's `-pass 1` (a small number) and `-passlogfile` | `ffmpeg -pass 1 -passlogfile log` |
  | `name:` inside a word (a key's parts) | `redis-cli GET cache:key:42`, `user:token:7` |
  | curl's `-u` with a user alone (curl asks), `-b` with a file; other programs' `-u` and `-p` | `curl -u alice`, `curl -b cookies.txt`, `docker run -u 1000 -p 8080:80`, `mysql -u root --port=3306` |
  | JSON and conninfo with no secret's name | `{"username":"me","keyboard":"us","sort_key":3}`, `host=db user=app port=5432` |
  | A word that starts like a token but is short | `ghp_notes.txt`, `sk_live_x` |
  | A Java property of no secret's name; kubectl's `--from-file` | `-Dfile.encoding=UTF-8`, `--from-file=key=./k.pem` |
  | A yes or no (true, false, yes, no, on, off) after any name | `git -c log.showSignature=false`, `--use-token=true` |
  | A `%` not followed by two hex digits (no escape: `%€`, `%a€`, `%+5`, `100%`), and what follows it | `curl "https://example.com/search?q=5%€"`, `git commit -m "price=50%€"` |
  | curl's short flags with no `-u`, `-u` with a user alone; `--cert` with no password, `--cert-type`, `--cookie-jar` | `curl -sS -o out.txt`, `curl -ku admin`, `curl --cert c.pem --cert-type PEM --cookie-jar jar.txt` |
  | cargo without `login`, `login` as a crate's name; gh's other `--body`s; a config's other keys | `cargo build`, `cargo install login`, `gh pr create --body "Fixes it"`, `npm config set registry https://…`, `poetry config virtualenvs.in-project true` |
  | ssh-keygen's other flags; Secrets Manager's `--secret-id`; a flag's `name=value` of no secret's name; conninfo's other quoted values | `ssh-keygen -t ed25519 -C me@host`, `--secret-id prod/db`, `-var=region=eu-west-1`, `psql "dbname='my db'"` |
  | curl's flags that take a value end a cluster: its value is theirs, a `u` in it no `-u` (part ENG-HIST6, the fourth review's finding 3) | `curl -omenu https://x.io/a`, `curl -sSLomenu …`, `curl -fsSLoupdate.sh …`, `curl -sSLH "Accept: …"`, `curl -kE c.pem` |
  | Switches named like secrets (no value): wget's `--keep-session-cookies` and `--ask-password`, curl's `--junk-session-cookies`, npm's `--always-auth`; a config's yes or no (the fourth review's finding 4); ansible's `--ask-pass`, `--ask-become-pass`, `--ask-vault-pass` (and `--ask-vault-password`, `--ask-sudo-pass`, `--ask-su-pass`), mysql's `--skip-password`, and each of them inside a script too (part ENG-HIST7, the fifth review's finding 5) | `wget --keep-session-cookies URL`, `npm install --always-auth left-pad`, `npm config set always-auth true`, `ansible-playbook --ask-pass site.yml`, `mysql --skip-password mydb`, `bash -c "wget --keep-session-cookies URL"` |
  | security's other subcommands (`-w` a switch, `-p` a policy, `-k` a keychain); keytool's command words and its `-storepass:env`; HTTPie without `-a`; mongosh's `--port`; az, poetry and vault otherwise; openssl's `-kfile`, `env:` and `file:`; htpasswd without `-b`; doctl and unrar without a password | `security find-generic-password -s svc -w`, `security find-identity -v -p codesigning`, `keytool -storepasswd -keystore k.jks`, `keytool -list -storepass:env KS_PASS`, `poetry run pytest -p no:cacheprovider`, `vault login -method=oidc`, `openssl enc -kfile key.txt`, `-passout env:P12_PASS`, `htpasswd -c .htpasswd user` |
  | add-internet-password's `-P` (a port), RAR's `-hp` alone (it asks), HTTPie's other clusters, openssl's other MAC options (finding 6) | `security add-internet-password -a me -s x.io -P 443`, `rar a -hp a.rar dir`, `http -Fv x.io`, `-macopt digest:SHA256` |
  | vault's flags' values after `login`; az's `-p` that is plainly a file (a service principal's certificate); RAR's `-p-` (never ask); poetry's `-p` but for its `publish` (its subcommand, its first word that isn't a flag) (part ENG-HIST7, the fifth review's finding 4) | `vault login -address https://vault.x.io:8200 -method userpass username=me`, `az login --service-principal -u id -p /Users/me/cert.pem`, `unrar x -p- a.rar`, `poetry run publish -p 8080` |

  Tests, one a line: secrets.rs's `each_shape_is_masked_and_says_what_was_there`, `the_second_reviews_shapes_are_masked`,
  `the_third_reviews_shapes_are_masked`, `the_fourth_reviews_shapes_are_masked`, `near_misses_stay`,
  `the_second_reviews_near_misses_stay`, `the_third_reviews_near_misses_stay`, `the_fourth_reviews_near_misses_stay` and
  `a_percent_before_a_character_of_several_bytes_is_no_escape_and_never_panics`. A config's secret key whose value
  can't be told from a secret stays masked (`npm config set auth-type legacy`: `auth` is one of its parts).

  A shell's script (part ENG-HIST7, the fifth review's finding 1: the program rules never looked inside one, so `zsh
  -c 'cd /w/p && security unlock-keychain -p s3cret k'` stayed whole, and agents run every command so): the word a
  shell's `-c` takes (sh, bash, zsh, dash, ksh, fish and their kin; `-c` alone or in a cluster, `-lc`, `-euo pipefail
  -c`; wherever the shell is in the command line: `sudo sh -c`, `env … sh -c`, `xargs sh -c`, `docker run img sh -c`)
  is read as sh reads it (src/shell.rs: quotes, `$'…'`, backslashes, `$( )`, backquotes, `${ }`, arithmetic, subshells
  and groups, comments, redirections, here-strings and here-documents) and cut into simple commands at `;`, `&`, `|`,
  `&&`, `||`, newlines and parentheses, the commands inside `$( )`, backquotes and `<( )` among them. Each command is
  masked by its own program's rules (past the assignments before it, `if`, `then`, `do`, `{`, a function's `name()`
  and the programs that run it), each masked value written back where it sits in the script, inside its quotes; what
  is no command's word (a here-document's body, a here-string, a comment, a redirection's target) by every word's
  rules, as the whole script was before. Scripts in scripts are read in turn. A script that can't be read (a quote, a
  `$(`, a `${` or a backquote left open; nesting past 64 or copying more than three times its own size, so no script
  costs more; scripts in scripts past 8 shells) is masked whole (`bash -c ***`): it could hide any command. Every line
  of the shape and near-miss tests runs also as a script through `bash -c`, `zsh -c`, `sh -c`, `env … sh -c`, `sudo sh
  -c`, `xargs sh -c` and inside longer scripts with redirections, and reads back as the line's own masking reads (the
  tests' `m`); tests `the_fifth_reviews_scripts_mask_each_command`, `a_program_run_by_another_gets_its_own_rules`,
  `a_script_that_cant_be_read_is_masked_whole`, `a_script_is_read_as_sh_reads_it`.

  Masking never ends serve (part ENG-HIST5, the third review's finding 1: `curl "…?q=5%€"` panicked serve's thread
  while its `%` escapes were read, and serve ended): a `%` is an escape only before two ASCII hex digits, read as bytes,
  and every masking entry point (pictures', `execs`' and History's command lines) runs guarded: a panic in it, whatever
  its cause, masks the whole command line (every word `***`, its `argc` kept) and is never printed with its words. A
  property test runs 30,000 random command lines of any UTF-8 through every entry point
  (`masking_never_panics_on_any_utf8_through_any_entry_point`). Part ENG-HIST6 (the fourth review's findings 1 and 2):
  nothing in the panic hook can panic (its line goes out by the system's own write, its failure ignored: `eprintln!`
  panicked on a full disk under serve.err, and a panic in a panic hook aborts the process), and a masking failure is
  never lost from sight: counted since serve started with the newest one's place in the source (`file:line`, never its
  message), in serve's status (`caught`, §3.6) and in `caught.json` beside the socket, which `doctor` says whether or
  not serve runs; serve's log says each kind once a minute at most, with its place and its count
  (src/caught.rs; tests `the_hook_says_a_masking_failure_with_its_place_once_a_minute`,
  `a_masking_failure_while_stderr_fails_never_aborts`). serve's own log lines are written the same way.
- **Program:** a circle, as the Inspector shows it and pictures name it (`4702@1765112538100/kiro/bash/rg`; with Every
  run its own comet on, `…/rg@3907@1765112540100`). A circle stands for one or more runs. A run belongs to the circles
  it stood for in this record (usually one; an exec or a late fork line moves it, a run's circle joins its name's: a
  run's own circle is among its name's, so `…/rg` names `…/rg@3907@1765112540100` too, and `…/bash` with its kids
  names `…/bash@11@12/rg@13@14`; a run's own circle names that run alone).
- **Kids:** the programs a program started: the runs whose circle lies under the program's circle (its id followed by
  `/`), at any depth. Kiro's kids are its commands and theirs; cargo's are its rustc runs and build scripts.
- **The History length:** `history_s` in settings.json: 0 (History off) or 10 to 1800 seconds, 300 by default (the
  mod's stepper: off, 10 s, 30 s, 1 min, 2 min, 5 min, 10 min, 30 min).

## 2. The store

One a space's record (space.rs `Watched`, field `hist`), made with the record and gone with it (a `close` of a space
not watched all the time, a folder change, `unwatch`, the space gone): History is part of the record, as the mod's was
part of its view. Where a record goes, its History lets go of its files there and says what it held (part ENG-HIST3,
the review's finding 6): the space's next record counts those touches in `dropped` (their range in `dropped_from` and
`dropped_to`) and is whole only from its own start (`since`, §3). Nothing is deleted in a Drop: a panic, a kill or a
crash leaves the files for the next serve (finding 5).

- **Every touch** is kept as 16 bytes: its time (ns), the file (an index into the store's paths, each path kept once
  as the watcher writes it, absolute), the run (an index into the store's runs, 26 bits: 67 million) and its kind (2
  bits) and four flags (a library read while Library reads is on, a folder listed, made within its second, a rename's
  departure: its new name kept beside, counted among the touches naming that path). Paths and runs are kept while a
  touch in memory names them (a run while it runs, too); each counted, so a path no touch names any more goes; each
  path also keeps whether the record said its box was sensitive (the live focus ranks by it).
- **How long:** every touch within the History length, and nothing older: a touch past the length is never in an
  answer, leaves memory at the next upkeep (once a second), and a file on disk goes once its newest touch is past the
  length (each file spans at most 10 s, so nothing stays on disk more than 11 s past the length, but for a file a hold
  keeps: an ask's job holds the segments it reads until it's done, 30 s at most, and a live focus's part those it has
  until it takes them away, at its next ask, or goes, two minutes after its last ask, whether any focus is asked or
  not: part ENG-HIST5, the third review's finding 2). With History off
  the store keeps only the last 10 s (the live focus needs them: §4) and History asks answer nothing.
- **Memory and disk:** in memory up to 1,048,576 touches a space, and 16 MiB with the paths and runs they name (each
  path once: its letters and about 72 bytes; each run about 200 bytes with its command line). A run goes 5 s after its
  end once no touch in memory names it (its segments keep their own copy); runs no touch in memory names (running
  processes', those within their 5 s) count up to 4 MiB of the bound, and past it the bound grows by what they take
  beyond, since spilling can't free them (finding 7: runs alone past the bound made every upkeep spill everything
  while memory grew). Past the bound, the oldest
  touches go to disk as a segment file of at most 65,536 touches or 10 s (1 MiB of touches, and its paths and runs:
  2.6 MB on average at the burst of §7), written once, in `~/.local/state/comet/history/`
  (the state folder's, made mode 700; each file `h-HASH-N.seg`, mode 600, made new: never through a link). The bound:
  at the owner's measured rates (§7, filled in with the build) a normally busy space keeps all 30 minutes in memory;
  only a long build-farm-like burst spills, and comet-core's memory then grows by at most 16 MiB a space. A segment
  holds its own paths and runs, so it reads back alone: an answer reads the segments its time range needs.
- **A full disk** (or a history folder that can't be written: not a folder of the owner's, others may change it, a
  write fails): the chunk that couldn't be written is dropped from memory all the same (the bound holds), its touches
  counted in `dropped`, with the time range they covered; serve's log says so once a minute, without a path.
- **The disk's bound** (finding 8): History keeps at most `history_disk_mb` on disk, all spaces together (settings.json,
  2048 MiB by default, 16 MiB to 1 TiB; `comet-core settings history-disk MIB`). Past it, the oldest segment files go
  first, whichever space's (a space with no record now too); every touch in them is counted in `dropped` with its
  range (a record's in its answers, another's in its state file for its next record). Checked at most once a second.
  The files a hold keeps after their store let them go count toward the bound while they're on disk (part ENG-HIST5,
  the third review's finding 2), but for one the bound let go itself: it counted it once, when it went (counted again,
  its hold would make the bound let one more go every second until the hold ended); and only while the file is still
  there and the same one (part ENG-HIST6, the fourth review's finding 6: a 🧹 deletes the space's files whatever holds
  them, and a queued job's hold kept their bytes counted, so the bound dropped other History for nothing).
- **What a store says of itself** (`h-HASH.state`, 600, beside its segments; written whole, a new file renamed into its
  place): from when it's whole (`since`, and `kept_since` and `gaps` below), its last clear, what it dropped (ranges,
  256 at most: past that the oldest two are one, their counts summed), its segments then (each one's number, range and
  touches) and the next one's number, and whether the serve that wrote it stopped as it should. While serve runs it's
  the crash marker: written at the record's start and at most every 10 s while what the store holds changes, with what
  memory holds then. The next record of the space reads it (part ENG-HIST4, the second review's findings 9, 10 and 11):
  at the same folder, it's whole from its own start (`since`; after a clean stop `since` claimed serve's downtime), the
  History it takes back whole from the first record's start (`kept_since`) but for `gaps`, the times nothing was
  watched (the stop, or the crash's last marker, to this start); a crash or a kill counts what memory held at the marker
  less what the segments written after it hold (they were memory's then, and are taken back and answered: they were
  counted twice), its range from the newest of those to the marker's time (what came after the marker is in the gap);
  a segment the state listed that's missing, or whose head can't be read, is counted by its listed range, and a file
  whose head says another size than the file's, or a segment of an older format (`CMHS\x02`), by its head (never read,
  and gone; serve's sweep at its start keeps such a file within the length until then); another folder's (or a record let
  go) counts what it held and its files go. A file the state doesn't hold (not listed, numbered before it: let go past
  the length, by the bound or a clear, while a hold kept it on disk; or any file of a record let go, or of another folder)
  is never taken back, nor counted again: it goes (part ENG-HIST5, the third review's finding 8: a file a job held when
  its record was let go was taken back by the next record, answered and counted dropped at once). A record numbers its
  segments on from the record before's, and a hold's end unlinks only the file it holds (its device, inode, size and
  time), never a newer one at its name. Never written while History is off.
- **Restart of serve:** told to stop (TERM, INT, HUP), serve writes each store's touches in memory as segments too,
  and the next serve's record of that space (the same Herdr space id and the same folder) takes them back as it
  starts: History survives an update or a launchd restart. Segments and state files no record takes go when they're
  past the length (30 min at most), at serve's start too, before any upkeep (finding 14). A comet-core killed outright
  (or a crash) loses what was in memory, counted (the crash marker above); what was on disk comes back. Each segment's
  head says when it was written: a run with no end in it that this serve doesn't see was known to run until then
  (`seen_to`, finding 12). On macOS the history folder carries Time Machine's backup-exclude attribute (the one `tmutil
  addexclusion` sets, set without a command or root), so no Time Machine backup copies it (finding 14). APFS's local
  snapshots are of the whole volume and keep excluded items too: a History file deleted (a 🧹, the length) stays in the
  local snapshots taken while it was there until macOS deletes them (about a day; the second review's finding 15). A file
  under a segment's name of another size than its head says, a link, a pipe: never read, its touches counted dropped
  (finding 16).
- **Clears:** the 🧹 (`history --space ID --clear`) drops every touch of that space up to now, in memory and on disk
  (its files at any folder: finding 13); History off (`settings history off`) does so for every space; "Close every
  comet" (`history --clear`) for every space too. With serve down, `history --clear` deletes the files itself (by the
  space's id; its answer says `"engine":false` and how many files went). What was cleared never comes back: the touches
  of its last 10 s stay in memory for the live focus alone (as pictures still show them, while they're within those
  10 s), keep their own paths (finding 1: the clear freed them, and later answers named other files), and never go to
  disk, at a spill or at TERM; History off writes nothing to disk, and turned on again it starts as a clear (finding
  4). A clear doesn't touch the record: pictures still show what they showed.
- **The length shrinking** (`settings history 60` after 300): what's past the new length goes at once (the next
  upkeep, within a second), in memory and on disk; growing it keeps what's there (nothing older comes back).

## 3. The asks

All answer one JSON line, `{"comet":1,"kind":"history","ask":ASK,...}`, from serve (without serve: `no_engine`; a
space Herdr doesn't have: `no_space`; a space with no record now, not open nor watched all the time: the answer with
empty lists and `"watched":false`, else `"watched":true`; a bad combination: `bad_args`, with what's wrong). Times are
ms since 1970 (`--to` takes its whole millisecond), a path is spelled as pictures spell it (in the space: relative; outside: `~/…`, `$TMPDIR/…` or whole;
Whole Mac: from `/` without the first `/`), and given back the same way. Every answer carries:
- `space` (its id), `at` (when it was answered), `keep_s` (the History length), `from` and `to` (the time range it
  covers: `--from`/`--to` given, else the whole length: `from` is `at - keep_s`, or the last clear if later);
- `since` (part ENG-HIST3, finding 6): from when this History is whole: the record's start (part ENG-HIST4: a restart's
  too). Before it, what's known lost is in `dropped`; `kept_since` (null if none) says from when the History it took
  back across restarts is whole, but in `gaps` (`[[FROM, TO], ...]`, those in the answer's range: a stop, or a crash's
  last marker, to the next start, when nothing was watched; the touches after a crash's last marker are lost there,
  uncounted, so no answer claims them);
- `dropped`: touches in that range the engine had to drop, 0 when none, and `dropped_from` and `dropped_to` (the range
  they covered, null when none): a full disk, the disk's bound, the memory bound while History is off, a segment that
  can't be read, a record let go (a close, a folder change), a crash or kill (what memory held at the marker). The
  ranges are kept on disk (§2), so they outlive a restart. Nothing else is ever left out: every list is complete.
- Pages (finding 3: one hover answered 79 MB): an answer's entries and their `who` rows (a file's touches) are
  `--limit N` at most (20,000 without it, about 1 MB; 1 to 200,000; one entry at least). `files_left` and
  `outside_left` (`touches_left`) count what comes after the page, and `next` is the cursor that asks for it
  (`--after NEXT`; null on the last page). An answer with more pages is walked once and parked on History's thread
  (part ENG-HIST4, the second review's findings 2 and 6: every page walked every segment again, 91 pages of the burst
  took 210-220 s, each at its own moment): `next` is `c:ID:INDEX` (the parked answer and where the page after starts);
  a page of a parked answer needs no walk, no copy and no file, and carries the first page's `at`, `from`
  and `to` (one moment: a file touched between pages is in none, as it's after `to`). Answers are parked per caller
  (part ENG-HIST6, the fourth review's finding 7: two hovers over big rows pushed out an agent's answer between its
  pages, so its paging started over): an ask says who asks (`"caller":N`; the command line sends its parent process's
  id, the program that ran it), and a caller's asks push out only its own answers, 4 at most (its least recently used
  going; part ENG-HIST7, the fifth review's finding 2: 2 before, but every agent of one Kiro session is one caller,
  their tool calls' parent, so parallel sub-agents paging History pushed each other's answers out); all callers' together are 16 and about 256 MB at most, and past them an answer nobody paged goes before one
  someone pages, then one of the caller that keeps the most, then the least recently used (the newest stays). Each goes
  60 s after its last page, and a space's go at its 🧹, History off, a new length or its record let go. (Per caller
  rather than only "paged before unpaged": a pager's answer is unpaged until its second page, and two hovers in that
  first gap still pushed it out; the CLI's parent names the caller with no change to any client.) An ask that never
  pages (`--snapshot`, `"snapshot":true`: the mod's hovers, which draw an answer's first page as their snapshot, §6) is
  never parked, whoever asks, and its `next` is null (`files_left` and the other counts still say what the page left
  out); it takes no `--after` (`bad_args`). History's asks thread lets those past their time go every few
  seconds, asks or none, and frees them there, never on serve's thread (part ENG-HIST5, the third review's finding 5);
  a walk whose caller left before its end is never parked (finding 4); a page is cut from its own hold on the answer, so
  an answer pushed out after serve took the page's ask still gives that page (finding 7). A cursor whose answer is no
  longer parked (past its 60 s, pushed out, a restart, a 🧹) answers `io`, "this answer's next pages are no longer
  kept", help "ask again from its first page" (finding 3): a walk again would be of another moment, with the runs gone
  past the length since missing and every later run's place moved, so its pages and the client's would name runs by
  different places; asked again from the first page, every page's rows name runs sent on that page or one before. `touches` is the whole answer's on every page (a `--file` page's touches are
  its own).
- `runs`: the runs the page's rows name for the first time (each run is sent once, on the page whose rows name it
  first; the runs no row names on the first page), each `{"place":0,"run":"3907@1765112540100","id":CIRCLE,"pid":3907,
  "name":"rg","argv":[…],"argc":5,"started":MS,"ended":MS|null,"touches":N}` (`place` its place in the whole list,
  which rows name it by; `id` its circle now, or when it was last seen; `touches` its touches in the range), oldest
  start first; `runs_total` the whole list's length.
- An answer to an ask copied before a 🧹, History off or its record let go, made after it, is the common fields with
  every list empty and `"cleared":true` (the second review's finding 12: it was sent with what was cleared), looked at
  again just before it's sent (part ENG-HIST5, the third review's finding 15). Past 4 asks waiting for History's thread
  an ask answers `io` ("busy: ask again in a moment"), before anything's copied for it (finding 6). serve waits 30 s for a History
  answer (the command line 40 s), then `no_engine`.

### 3.1 A program's whole life: `history --space ID --proc CIRCLE [--kids] [--from MS] [--to MS]`
Socket: `{"op":"history","space":ID,"proc":CIRCLE,"kids":B,"from":MS,"to":MS}` (kids, from, to optional).
Every file the program touched in the range (its circle's runs, or a run's key alone; with `--kids` the runs under
it too), each once:
```json
{"comet":1,"kind":"history","ask":"proc","space":"sp1","proc":"4702@1765112538100/kiro/bash/rg","kids":false,
 "at":1765112593000,"keep_s":300,"from":1765112293000,"to":1765112593000,"dropped":0,"dropped_from":null,"dropped_to":null,
 "runs":[{"run":"3907@1765112540100","id":"4702@1765112538100/kiro/bash/rg","pid":3907,"name":"rg",
          "argv":["rg","-n","focus","src","tests"],"argc":5,"started":1765112540100,"ended":1765112551000,"touches":12}],
 "files":[{"path":"src/focus.rs","did":"read","n":{"read":1},"first":1765112550900,"last":1765112550900,
           "who":[[0,"read",1,1765112550900]]}],
 "outside":[],
 "touches":12}
```
- `files` (in the space) and `outside` (the rest), each in path order. An entry: `did` (the most done, `new` over
  `write` over `read`, as a picture's), `n` (its touches of each kind, only kinds done), `first` and `last` (its first
  and newest touch by these runs), `gone` (when they deleted it, or renamed it away, while that is their newest touch of
  it), `moved_to` (renamed away: its new name, as answers spell paths), `sensitive` (a sensitive file), `library`
  (every touch a library read), `who` (each run that touched it: [run, did, touches, last], the newest first, every
  one).
- A run in `runs` known only from segments a serve before wrote, with no end there, and that this serve doesn't know,
  carries `seen_to`: when its newest segment was written (it was known to run until then; a moment after it isn't
  `live`). One this serve saw end has its `ended`.
- `touches`: every touch counted (the sum of `n`).

### 3.2 A file's touches: `history --space ID --file PATH [--from MS] [--to MS]`
Socket: `{"op":"history","space":ID,"file":PATH,"from":MS,"to":MS}`.
```json
{"comet":1,"kind":"history","ask":"file","space":"sp1","path":"Cargo.lock", ...the common fields...,
 "runs":[...],"touches":[[0,"read",1765112523000],[1,"read",1765112531200]],"sensitive":false}
```
`touches`: every touch of the file in the range, oldest first: [run, kind, ms], and a rename's departure
[run, "gone", ms, NEW NAME]. A renamed file's touches under its old name stay there (that's where they happened); its
new name's start with the rename's.

### 3.3 A moment: `history --space ID --at MS [--life SECONDS]`
Socket: `{"op":"history","space":ID,"at":MS,"life":S}` (life 0.5 to 300, 10 by default: Row life's default; no
`from` or `to`).
What was live at that moment: the files touched in the `life` seconds up to it (each as in 3.1, over every run) and the
runs then: those running at it (`"live":true`: the store's runs in memory, and the runs of the segments the answer
read, finding 17) and those that touched one of the files.
```json
{"comet":1,"kind":"history","ask":"at","space":"sp1","t":1765112551000,"life_s":10, ...the common fields...,
 "runs":[{"run":…,"live":true, ...}],"files":[...],"outside":[...],"touches":N}
```
`from` and `to` are `t - life` (or the oldest kept, if later) and `t`; `t` and `life_s` echo the ask. A moment past
the length (or before the last clear, or after now) answers nothing but the common fields, `from`/`to` saying what's
kept.

### 3.4 Clear: `history [--space ID] --clear`
Socket: `{"op":"history","space":ID,"clear":true}` (no space: every space). Answers
`{"comet":1,"kind":"history","ask":"clear","spaces":[ID,...],"at":MS}` (the spaces cleared).

### 3.5 The live focus: `next --space ID --focus CIRCLE [--focus CIRCLE]... [--kids] [--after SEQ [--run RUN]] [--wait S] [--changes]`
Socket: `{"op":"focus","space":ID,"focus":[CIRCLE,...],"kids":B,"after":SEQ,"run":RUN,"wait":S,"changes":B}`.
Polled as `next` is (the same seq and run, answered when the record's seq is newer than `--after`, or at the wait's
end; with `--changes`, kind `changes` as changes-protocol.md says, its own series per focus), it answers a picture
(kind `picture` or `changes`) of only the focused programs' files:
- every field as `next`'s, plus `"focus":{"ids":[CIRCLE,...],"kids":B}`;
- `files` and `outside`: the files the focused runs touched within the History length (at least the last 10 s, also
  with History off; what came before the last clear only while within the last 10 s), with a picture's budget spent on
  them alone (the lead's call on finding 2, keeping V1's "comet asks the engine for just those programs' files, so a
  busy space's limits can't cut them"): TOUCHED (4,000) entries, ranked as a picture ranks its own (the sensitive ones,
  those an alert names and each focused circle's newest always; then the crossed-out ones, the newest deletes first;
  then the rest, the newest first; library reads last), and what the budget leaves out counted as a picture counts it
  (`files_left`, `outside_left`, and `lib_left` while Library reads is on): nothing hidden without a count, no answer
  tens of MB (5,004 files answer 4,000 entries in under 4 MiB). Each entry as a picture's but made of the focused runs'
  touches only: `did`, `last`, `who` (the focused circles' rows: [circle, did, touches, last], the newest first, the
  rows of the 5 newest names as a picture keeps them), `gone` while their newest touch was a delete or a rename away
  within the last 10 s (a deleted file goes from the focus 10 s after, as from a picture), `sensitive`, `library`. In
  the space, folders fold as a picture folds them (listing.rs `folded`: `.git`, what git ignores, too deep, too big, not
  read): the outermost folded folder above a file is its folded box (`{"path":".git","folder":true,"folded":true,
  "why":[…],"count":N}`), its files after it at their own paths, as in a picture; every other folder above a file a
  plain folder entry (`{"path":"src","folder":true}`) before its files, in path order;
- what's on disk is read for the focus on History's parts thread (part ENG-HIST4: a thread of its own, so its work never
  holds an ask up; serve's thread reads no segment) and kept while the focus is asked (two minutes after its last ask,
  whether another focus is asked or not, and four parts at most, all spaces together, the least recently asked going
  first: part ENG-HIST5, the third review's findings 2 and 11): each seq walks memory alone. The part is kept by the space's record, its last clear and its length (the
  second review's finding 1: one made before a 🧹, History off or a shorter length brought the cleared touches back
  once the store spilled again), and goes at a 🧹, History off or a new length. When the store's segments change (a
  generation number, not a compare of every segment), the part is made anew from the one it is, never read again
  whole (findings 3 and 7): a segment spilled since is read and added, that one alone, the focus waiting for it (no
  touch missing between memory and the part); one gone past the length is read and taken away, that one alone, its
  file held until then, the focus waiting for it too (part ENG-HIST5, the third review's finding 10: a part standing in
  meanwhile counted that segment's touches of files touched since too: 1,001 for a file touched 1,000 times in it and
  once after); one the disk's bound let go within the range is waited for likewise (its touches are counted
  dropped, so the part doesn't show them). Each segment is read whole for the part, so taking one away is exact (a
  file's rows count each kind of touch). The part keeps every detail of 100,000 files at most, cut back after each
  change (finding 5): those a picture always sends whatever their number (sensitive, alerted, each circle's newest,
  those deleted within the last 10 s), then the newest; the rest keep compact rows (by their path's hash, 48 bytes a
  circle with its own counts of library reads and listings, found by a binary search: part ENG-HIST5, the third review's
  findings 9 and 11), counted in `files_left` and `outside_left`, and merged into a file memory has too (its `who` counts
  its touches on disk as well). A part's job changes the part where it is, the slot giving it up meanwhile (the focus
  waits), so no job copies a part (the third review's finding 11), and History's parts thread takes a job that changes
  a part a focus has (it grows or shrinks) before a part's first, and among new parts the newest first, the row under
  the pointer (part ENG-HIST6, the fourth review's finding 8: oldest first, it waited behind every row the pointer had
  left), by their focus's last ask (part ENG-HIST7, the fifth review's finding 8: by the newest job, a focus another
  comet view still asks waited as long as the pointer kept making newer rows' jobs; asked again, it goes next). A part that goes (the cap, idle, a 🧹, a new length, its record let go) cancels its job: one not yet run never
  runs, one running stops at its next segment, and neither comes back. What a part that goes holds (its files, compact
  rows, holds) is freed on History's drops thread, never on serve's (the fourth review's finding 9: about 20-30 ms a
  part at the burst, 90 ms for four). A focus waits for its part (at most its `--wait` plus 10 s, then `io`, "still
  reading History's files"); a part's job that fails (a bug the parts thread catches and counts: the fourth review's
  finding 10) lets its slot go, and its focus answers `io` ("History failed to read its files for this focus") for 10 s
  on the steady clock (part ENG-HIST7, the fifth review's finding 9: on the wall clock, a step back made the part anew
  at every ask), then its part is made anew;
- `since`, `kept_since`, `gaps`, `dropped`, `dropped_from` and `dropped_to`, as an ask's (finding 10);
- `procs`: the focused circles, their kids' (with `--kids`) and the circles above them (so every `parent` is listed),
  as the whole picture has them; `alerts`, `unseen` and the counts as the whole picture's (`lib_left`, as above, only
  while Library reads is on).
A circle that isn't in the record (yet, or any more) is no error: its files are those the store has of it. `--focus`
takes no `--unfold` (`bad_args`), `--kids` needs a `--focus`.

### 3.6 serve's status
`status` carries `"history":[{"space":ID,"keep_s":300,"touches":N,"on_disk":N,"files":N,"paths":N,"runs":N,
"bytes":N,"dropped":N,"why":null}]`, one a record: touches in memory and on disk, its segment files, paths and runs
kept, about how many bytes it takes, what a full disk dropped and why the last file couldn't be written (no path);
`"caught":{"masking":{"n":N,"at":"src/…:LINE"|null},"history_asks":{…},"history_parts":{…},"history_drops":{…}}`,
the bugs caught since serve started (a panic in masking a command line, in an ask or a page on History's asks thread,
in a focus's part on its parts thread, in a free on its drops thread: each caught where it happens, and the work goes
on), with the newest one's place in the source and never its words (part ENG-HIST6, the fourth review's findings 2 and
10); serve keeps them in `caught.json` beside the socket as they change, once a second at most and at its stop (part
ENG-HIST7, the fifth review's finding 7: a bug caught in each batch of a burst rewrote it hundreds of times a second
on serve's thread) (a new serve's start removes the last one's),
and `comet-core doctor` says them in a line of their own when there are any, from status while serve runs, else from
that file; and `"open_files":N`, serve's soft limit on open files (raised at its start from launchd's 256 to 4,096 within the
hard limit, part ENG-HIST4); `"history_asks":{"parked":N,"parked_bytes":N,"waiting":N,"copies":N}`, the answers parked
for their next pages (about their bytes), the asks waiting for History's asks thread, and the copies made for it (a busy
ask makes none); and `"history_parts":[{"space":ID,"files":N,"compact":N,"bytes":N,"segments":N,"job":B}]`, the foci's
parts from disk: their files with every detail, their compact files, about all the bytes they take, the segments they
hold, and whether a job changes them now (part ENG-HIST5); and `"history_freeing":{"parts":N,"bytes":N}`, what History's
drops thread holds to free (the parts the engine let go, about their bytes: counted as serve hands them over, let off
as each is freed; part ENG-HIST7, the fifth review's finding 3: it read the engine's own list, always emptied by then),
which `comet-core doctor` says past 512 MB (four parts of the burst are about 310 MB): the thread is behind or stuck.

## 4. How the History length reaches the engine
settings.json `history_s` (0, or 10 to 1800; 300 when missing), changed with `comet-core settings history
SECONDS|off` (a value it can't be: `bad_args`, "History keeps 10 to 1800 seconds, or off"), carried by every settings
answer (`"history_s":300`). The disk's bound likewise: `history_disk_mb` (16 to 1,048,576; 2048 when missing),
`comet-core settings history-disk MIB`, in every settings answer. serve takes a change within a second (as every setting): a shorter length drops what's
past it at once, off clears every store. The mod's stepper runs it and shows the answer's value (one truth: the
engine's); `comet.history` (the mod's own key) goes in round 3.

## 5. What it costs (measured with the build: §7)
Per touch: one append (no allocation once its path and run are known) and, for a read, an entry in a small map so a
write within its second can make it a write. Per second: the upkeep (touches past the length leave; a segment written
when over the bound; the state file at most every 10 s). Per ask (part ENG-HIST4): on serve's thread, a copy of the
touches in memory in its own range and the paths and runs they name, and a hold on its segments (none opened: History's
thread opens each as it reads it, one at a time, so serve opens a few dozen files at most whatever History holds, and
raises its own limit on open files from launchd's 256 to 4,096 within the hard limit as it starts); a page of a parked
answer copies nothing, and serve's thread frees no parked answer and waits on no cut (part ENG-HIST5: History's asks
thread cuts each page from its own hold, and lets the answers past their time go every few seconds). On History's asks thread, the walk and the answer (parked if it has more pages); each ask runs guarded (part ENG-HIST6: a panic in one
answers it `io`, is counted, and the thread goes on; before, it ended the thread and every later ask was "busy"). A
focus's part that goes is freed on History's drops thread (part ENG-HIST6), never on serve's. A focus while
it's asked: a walk of memory and its entries per seq; on History's parts thread (each job changing the part where it is,
never a copy of it: part ENG-HIST5), its part made once, then each segment
spilled since added and each gone taken away, one read each.

## 6. What the mod's round 3 parts need
- the stepper writes `settings history N|off`; the 🧹 runs `history --space ID --clear` for each space it clears;
  Close every comet runs `history --clear`;
- History rows keep only their words (id, name, times, counts); a hover asks 3.1 (a process row: `--proc ID`, with
  `--from`/`--to` of the row's run when the circle ran more than once) or 3.2 (a file row: `--file PATH --from (moved -
  row life) --to moved`), with `--snapshot` (it never pages: nothing parked for it, part ENG-HIST7), and draws the
  answer as the snapshot (V2, V3 (b));
- the live focus (V1, V3 (a)) polls 3.5 beside its normal loop (the chips keep counting the whole space from the
  normal pictures), from 0.3 s after the pointer rests until it leaves; a file row's live focus needs no new ask (its
  `who` names the programs touching it now; the store's whole list is 3.2);
- the moment column's files (3.3) when a row's moment is wanted rather than a whole life.

## 7. Numbers (measured with the build: Dec 13 2026, 08:17 IST, the Cloud Desktop, release, `nice -n 19 -j 2`, load average 4.2-5.3 on 8 cores, beside other parts' runs)

The tests that measure them are ignored ones in `src/history_tests.rs`:
`cargo test --release --lib -- --ignored show_what_history_costs show_what_a_million --nocapture --test-threads 1`.

- **What a touch costs:** 16 bytes in memory (its time, its path's number, its run's number with its kind and two
  flags); each path once, its letters and about 72 bytes; each run about 200 bytes with its command line. On the
  owner's recordings, with their paths and runs, about 220 bytes a touch while few touches name each path (a build's
  first minute), falling toward 16 as the same files are touched again.
- **The owner's rates** (History 30 min): the scene (Kiro's session building rift, 14.7 s): 5,421 touches, 369 a
  second on average and 684 in its busiest second, 1.18 MB kept; the cargo test (3.3 s): 2,178 touches, 653 a second
  (702 at most), 520 KB; the workload (2.3 s): 85 touches, 24 KB. 30 minutes at the scene's average are about 664,000
  touches: about 10.6 MB with its paths, under the bound, all in memory. A build going on at the cargo test's rate
  for over 25 minutes reaches the bound, and then the oldest go to disk (and come back for an ask that needs them).
- **The engine's time with the store and without it** (best of 5 each): the scene 34.5 against 30.9 ms for its
  22,124 events (+11.6%, 0.16 µs an event); the cargo test 12.8 against 11.8 ms for 14,227 (+8.8%, 0.07 µs); the
  workload 2.0 against 1.9 ms for 3,803 (+6.5%, 0.03 µs). (The engine is 1.0-2.3 µs an event; eslogger itself
  about 190. An earlier run at load 2.9-5.3 gave +10.4%, +7.2% and +6.2%.)
- **The asks at the scene's end:** Kiro's family's whole life (3,798 files, 5,416 touches) is 985 KB, in 21.4 ms;
  the busiest file's touches (`~/.gitconfig`) 53 KB in 0.4 ms; the busiest second's moment 648 KB in 11.9 ms; the
  focus on cargo with its kids 866 KB in 22.5 ms, where the whole picture is 820 KB in 8.4 ms (the focus is every one
  of cargo's files, the picture at most 50 a program; the focus builds the whole picture first, then its own files).
  At the cargo test's end: the family's whole life (1,423 files) 354 KB in 5.0 ms, the busiest second's moment 238
  KB in 4.5 ms, the focus on its busiest program 348 KB in 11.8 ms (the whole picture 338 KB in 3.2 ms).
- **A build-farm-like burst** (1,200,000 touches of 600,000 files by 2,000 runs in 60 s: 20,000 a second, every
  touch a new path for a while): 4.33 s against 3.23 s without the store (0.9 µs a touch: a new path's string and
  slots, and the disk; 3.72 against 2.72 s in the earlier run); memory held at the bound, 85,888 touches with their
  paths and 2,000 runs (16 MiB as the bound counts them, 18 MB counting every slot the paths' list and map keep from
  the burst's peak); disk 1,114,112 touches in 17 files, 44 MB; its family's whole life, 600,000 files and 1,200,000
  touches, read back from disk and memory whole (nothing dropped): 79 MB, in 4.2 s, on serve's thread. The mod never needs that one: a hover asks a row's own program
  (a run, or a range), and a family's whole life is that big only after such a burst.

### Measured again with part ENG-HIST3's changes (Dec 13 2026, 05:30 UTC, the Cloud Desktop, release, `nice -n 19 -j 2`, load average 5.5-7.4 on 8 cores, a gate and other parts' runs beside it)

- **The engine's time with the store and without it** (best of 5 each, the same recordings): the scene 45.2 against
  43.6 ms (+3.6%, 0.07 µs an event), the cargo test 19.5 against 15.1 ms (+29.7%, 0.31 µs), the workload 3.2 against
  2.4 ms (+35%, 0.22 µs). At this load the best of 5 swings by tens of percent between runs (an earlier run the same
  hour, load 4.3-4.5: +16.2%, +13.4%, +15.9%); the per-touch work added (a departure's lookup at a rename, the state
  file at most every 10 s, the sensitive flag) is a few comparisons a touch.
- **Memory:** as before, about 220-280 bytes a touch with its paths and runs at the owner's rates (the scene 1.18 MB).
- **The asks at the scene's end**, now answered on History's own thread (serve's thread copies what the ask needs and
  opens its segments): Kiro's family's whole life 1.0 MB in 28 ms, the busiest file 53 KB in 0.7 ms, the busiest
  second's moment 659 KB in 16 ms; the focus on cargo with its kids 830 KB in 30 ms on serve's thread (the whole
  picture 820 KB in 8 ms: both carry about 3,800 files, all of the scene's: the focus within its 4,000 budget).
- **The burst** (1,200,000 touches of 600,000 files by 2,000 runs in 60 s): 4.5-4.9 s with the store against 2.8-3.4 s
  without (the run before: 4.33 against 3.23); memory held at the bound (17.7 MB as it walks every slot), disk
  1,114,112 touches in 17 files, 44 MB. Its family's whole life: a page of 20,000 rows (1.1 MB) in 2.3-2.7 s; all 91
  pages (600,000 files, the biggest 1.16 MB) in 210-220 s, one after another, each walking every segment again (a page
  is its own answer). The live focus on that family: 381 KB, 4,008 entries (4,000 files and their folders) and 596,000
  counted in `files_left`; its part from disk made once in 1.2-1.4 s (on History's thread in serve), then 130 ms a seq,
  where the whole picture of that record takes 413 ms (the record's circle with 600,000 files: its procs alone cost
  that much).

### Measured again with part ENG-HIST5's changes (Dec 13 2026, 11:52 UTC, the Cloud Desktop, release, `nice -n 19 -j 2`, load average 2.1-3.3 on 8 cores, a gate beside it)

- **The burst** (1,200,000 touches of 600,000 files by 2,000 runs in 60 s): 4.58 s with the store against 3.38 s
  without; memory at the bound (17.7 MB as it walks every slot), disk 1,114,112 touches in 17 files, 44 MB. Its
  family's whole life: the first page 870 KB in 2.46 s, all 91 pages in 3.47 s (11.2 ms each after the first). The
  live focus on it: 381 KB, 4,008 entries, 596,000 counted in `files_left`; its part made once in 1.32 s, a spill
  added in 239 ms and the oldest segment taken away in 128 ms on the parts thread, then 169 ms a seq (the whole
  picture 312 ms). **The part's whole size** (the third review's finding 11: the report counted the compact rows
  alone): 100,000 files with every detail and 500,000 kept compact, about 78 MB in all as `FocusPart::bytes` counts
  every slot; at most four parts are kept, and no job copies one (each changes its part where it is).
- **At the owner's rates** (best of 5): the scene 38.9 against 33.3 ms (+16.9%, 0.25 µs an event), the cargo test 15.4
  against 12.8 ms (+20.2%), the workload 2.5 against 2.2 ms (+11.9%): within the swings of earlier runs at this load
  (nothing this round adds a touch). The asks at the scene's end: the family's whole life 1.0 MB in 21.5 ms, the busiest
  file 55 KB in 0.9 ms, the busiest second 661 KB in 11.8 ms, the focus on cargo with its kids 830 KB in 25.2 ms.

### Measured again with part ENG-HIST6's changes (Dec 13 2026, 15:20-15:27 UTC, the Cloud Desktop, release, `nice -n 19 -j 2`, load average 2.8-6.8 on 8 cores, a gate beside it)

- **Four parts of the burst let go at once** (each about 78 MB: 100,000 files with every detail and 500,000 compact;
  `show_what_letting_four_big_parts_go_costs_serves_thread`, two runs of each tree, three rounds each). By the tick's
  idle drop, serve's step: 74-82 ms at 80091cd (the frees on serve's thread; the tick with none 0.07 ms), 0.13-1.37 ms
  now (the parts handed to History's drops thread, which frees them in 90-196 ms). By a new length: 229-271 ms at
  80091cd against 157-173 ms with no parts (the parts' frees about 70-100 ms of it), 160-206 ms now against 160-280 ms
  with none (the rest is the record's own work for a new length: its 600,000 files marked sensitive or not again).

### Measured again with part ENG-HIST7's changes (Dec 13 2026, 20:42 UTC, the Cloud Desktop, release, `nice -n 19 -j 4`, load average 3.6-4.1 on 8 cores, after its gate chain)

- **What masking a command line costs** now that a shell's script is read (`show_what_masking_a_script_costs`, ignored,
  20,000 times each; "before" is every word's rules alone, what a script word cost at 1ebd08e): agents' usual `zsh -c`
  and `bash -c` lines 4.0-8.9 µs each, against 0.6-1.4 µs (`cd /w/p && cargo build --release 2>&1 | tail -20` 5.7
  against 0.8; a `for` loop with a redirection and `sed` 7.3 against 0.7; `curl -sS -H 'Authorization: Bearer …' … |
  jq …` 8.9 against 1.4); a plain command line 0.8-0.9 µs against 0.5-0.6. History masks a run's once (and again at an
  exec); `execs` once an exec; a picture every circle's at each build, so a picture with 200 circles of agents'
  commands spends about 1-2 ms of its build on masking.
