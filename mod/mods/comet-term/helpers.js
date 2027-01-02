// Pure stateless helpers for Comet Terminal: vi-mode word motions, shell
// quoting & Tab-completion parsing, base64url UTF-8 codecs, synthetic key
// events, multi-line prompt geometry, and block filter/measurement utilities.
import {
  BLOCK_PAD_L, BLOCK_PAD_R, SUGGEST_COLS, SUGGEST_MAX_ROWS, HIST_MAX_ROWS, MAX_PROMPT_LINES,
} from "./theme.js";

const isWordChar = ch => Boolean(ch && /[A-Za-z0-9_]/.test(ch));
export const isSpace = ch => Boolean(ch && /\s/.test(ch));
const charClass = ch => isSpace(ch) ? 0 : isWordChar(ch) ? 1 : 2;

export function viNextWord(v, at, big = false) {
  const n = v.length;
  if (at >= n) return n;
  let i = at;
  if (big) {
    while (i < n && !isSpace(v[i])) i++;
  } else {
    const cls = charClass(v[i]);
    if (cls !== 0) while (i < n && charClass(v[i]) === cls) i++;
  }
  while (i < n && isSpace(v[i])) i++;
  return i;
}

export function viPrevWord(v, at, big = false) {
  let i = Math.min(at, v.length);
  if (i <= 0) return 0;
  i--;
  while (i > 0 && isSpace(v[i])) i--;
  if (big) {
    while (i > 0 && !isSpace(v[i - 1])) i--;
  } else {
    const cls = charClass(v[i]);
    while (i > 0 && charClass(v[i - 1]) === cls) i--;
  }
  return i;
}

export function viEndWord(v, at, big = false) {
  const n = v.length;
  if (n === 0) return 0;
  let i = Math.min(at + 1, n - 1);
  while (i < n - 1 && isSpace(v[i])) i++;
  if (big) {
    while (i < n - 1 && !isSpace(v[i + 1])) i++;
  } else {
    const cls = charClass(v[i]);
    while (i < n - 1 && charClass(v[i + 1]) === cls) i++;
  }
  return i;
}

export function firstNonBlank(v) {
  let i = 0;
  while (i < v.length && isSpace(v[i])) i++;
  return i < v.length ? i : 0;
}

export function viWordBounds(v, at, around = false, big = false) {
  if (!v.length) return [0, 0];
  let i = Math.min(at, v.length - 1);
  let s = i, e = i + 1;
  if (big) {
    const sp = isSpace(v[i]);
    while (s > 0 && isSpace(v[s - 1]) === sp) s--;
    while (e < v.length && isSpace(v[e]) === sp) e++;
  } else {
    const cls = charClass(v[i]);
    while (s > 0 && charClass(v[s - 1]) === cls) s--;
    while (e < v.length && charClass(v[e]) === cls) e++;
  }
  if (around) {
    if (e < v.length && isSpace(v[e])) {
      while (e < v.length && isSpace(v[e])) e++;
    } else if (s > 0 && isSpace(v[s - 1])) {
      while (s > 0 && isSpace(v[s - 1])) s--;
    }
  }
  return [s, e];
}

export function wordBack(v, at) {
  let i = at;
  while (i > 0 && /\s/.test(v[i - 1])) i--;
  while (i > 0 && !/\s/.test(v[i - 1])) i--;
  return i;
}

export function wordFwd(v, at) {
  let i = at;
  while (i < v.length && !/\s/.test(v[i])) i++;
  while (i < v.length && /\s/.test(v[i])) i++;
  return i;
}

export function shellQuoteIfNeeded(text) {
  if (!text) return "''";
  if (!/[\s'"()&;$`<>|#[\]*?{}\\\!~]/.test(text)) return text;
  return "'" + text.replace(/'/g, "'\\''") + "'";
}

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f-\x9f\u2028\u2029]/;

export function hasControlChars(text) {
  return CONTROL_CHAR_RE.test(String(text ?? ""));
}

export function shellQuotePathLiteral(text) {
  if (!text) return "''";
  if (!/[\s'"()&;$`<>|#[\]*?{}\\\!~]/.test(text)) return text;
  return "'" + text.replace(/'/g, "'\\''") + "'";
}

export function sanitizeDroppedPaths(paths, maxCount = 64, maxLen = 4096) {
  const accepted = [];
  let refusedControl = 0;
  let refusedOther = 0;
  if (!Array.isArray(paths)) return { accepted, refused: 0, refusedControl: 0, refusedOther: 0 };
  for (const raw of paths) {
    if (typeof raw !== "string") {
      refusedOther++;
      continue;
    }
    if (hasControlChars(raw)) {
      refusedControl++;
      continue;
    }
    if (raw.length > maxLen) {
      refusedOther++;
      continue;
    }
    if (!raw.trim()) continue;
    accepted.push(raw);
    if (accepted.length >= maxCount) break;
  }
  return { accepted, refused: refusedControl + refusedOther, refusedControl, refusedOther };
}

export function shellQuotePathPreservingTilde(text) {
  if (text.startsWith("~/")) {
    const rest = text.slice(2);
    return "~/" + (rest ? shellQuoteIfNeeded(rest) : "");
  }
  return shellQuoteIfNeeded(text);
}

// Split `base` into { head, rawArg } respecting single quotes, double quotes,
// and backslash escapes (so `ls Srivatsa\ +\ Tamilselvi\ 0` stays one argument).
export function splitLastShellArg(base) {
  let argStart = 0;
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  for (let i = 0; i < base.length; i++) {
    const ch = base[i];
    if (escaped) { escaped = false; continue; }
    if (inSingle) { if (ch === "'") inSingle = false; continue; }
    if (inDouble) {
      if (ch === "\\") escaped = true;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === "\\") escaped = true;
    else if (ch === "'") inSingle = true;
    else if (ch === '"') inDouble = true;
    else if (/\s/.test(ch)) argStart = i + 1;
  }
  const head = base.slice(0, argStart);
  const token = base.slice(argStart);
  let rawArg = "";
  inSingle = false;
  inDouble = false;
  escaped = false;
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (escaped) { rawArg += ch; escaped = false; }
    else if (inSingle) { if (ch === "'") inSingle = false; else rawArg += ch; }
    else if (inDouble) {
      if (ch === "\\") escaped = true;
      else if (ch === '"') inDouble = false;
      else rawArg += ch;
    } else if (ch === "\\") escaped = true;
    else if (ch === "'") inSingle = true;
    else if (ch === '"') inDouble = true;
    else rawArg += ch;
  }
  return { head, rawArg };
}

export function applySuggestionToBase(base, rawItem) {
  const clean = rawItem.endsWith("*") ? rawItem.slice(0, -1) : rawItem;
  const suffix = (clean.endsWith("/") || clean.endsWith("=")) ? "" : " ";
  const { head, rawArg } = splitLastShellArg(base);
  // Keep shell variable expansions ($HOME) unquoted when there is no whitespace
  if (rawArg.startsWith("$") && clean.startsWith("$") && !/\s/.test(clean)) {
    return head + clean + suffix;
  }
  // Preserve directory prefix (`sub/`, `~/Projects/`) when readline returned a basename
  const cleanNoTrail = clean.endsWith("/") ? clean.slice(0, -1) : clean;
  const slashIdx = rawArg.lastIndexOf("/");
  const dirPrefix = (slashIdx >= 0 && !cleanNoTrail.includes("/")) ? rawArg.slice(0, slashIdx + 1) : "";
  return head + shellQuotePathPreservingTilde(dirPrefix + clean) + suffix;
}

const B64_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64URL_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export function encodeB64UrlUtf8(input) {
  const s = String(input ?? "");
  const bytes = [];
  for (let i = 0; i < s.length; i++) {
    let cp = s.codePointAt(i);
    if (cp > 0xffff) i++;
    if (cp < 0x80) {
      bytes.push(cp);
    } else if (cp < 0x800) {
      bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp < 0x10000) {
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
  }
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += B64URL_ALPHA[(n >> 18) & 63];
    out += B64URL_ALPHA[(n >> 12) & 63];
    if (has1) out += B64URL_ALPHA[(n >> 6) & 63];
    if (has2) out += B64URL_ALPHA[n & 63];
  }
  return out;
}

// Pure-JS base64url UTF-8 decoder (for isolated Herdr IPC commands, zero OS keyboard injection).
export function decodeB64UrlUtf8(input) {
  const s = String(input ?? "").replace(/-/g, "+").replace(/_/g, "/");
  const bytes = [];
  let buf = 0, bits = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "=") break;
    const idx = B64_ALPHA.indexOf(ch);
    if (idx < 0) continue;
    buf = (buf << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buf >> bits) & 0xff);
    }
  }
  let out = "";
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (bytes[i++] & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const cp = ((b0 & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
      out += String.fromCodePoint(cp);
    }
  }
  return out;
}

export function syntheticKeyEvent(keystroke, keyChar = null) {
  const ks = String(keystroke ?? "");
  const mod = { control: false, alt: false, shift: false, platform: false };
  let rest = ks;
  const MOD_PREFIXES = [
    ["ctrl-", "control"],
    ["control-", "control"],
    ["alt-", "alt"],
    ["option-", "alt"],
    ["shift-", "shift"],
    ["cmd-", "platform"],
    ["super-", "platform"],
    ["platform-", "platform"],
  ];
  while (rest.length > 1) {
    const hit = MOD_PREFIXES.find(([p]) => rest.startsWith(p));
    if (!hit) break;
    mod[hit[1]] = true;
    rest = rest.slice(hit[0].length);
  }
  const key = rest;
  let ch = keyChar;
  if (ch === null && !mod.control && !mod.alt && !mod.platform) {
    if (key === "space") ch = " ";
    else if (key.length === 1) ch = mod.shift ? key.toUpperCase() : key;
  }
  return { key, keystroke: ks, key_char: ch, modifiers: mod, is_held: false };
}

// Convert a GPUI KeyDownEvent (including Alt+<key>) into the single vim key char.
const SHIFT_NUM = { "1": "!", "2": "@", "3": "#", "4": "$", "5": "%", "6": "^", "7": "&", "8": "*", "9": "(", "0": ")", "`": "~", "-": "_", "=": "+" };
export function vimKeyChar(e) {
  const m = e.modifiers ?? {};
  // Prefer key_char when not Alt (since Alt+<key> on some layouts emits accented chars or nothing)
  if (!m.alt && typeof e.key_char === "string" && e.key_char.length === 1 && !/[\x00-\x1f\x7f]/.test(e.key_char)) {
    return e.key_char;
  }
  const k = String(e.key ?? "");
  if (k.length === 1) {
    if (m.shift) {
      if (k >= "a" && k <= "z") return k.toUpperCase();
      if (SHIFT_NUM[k]) return SHIFT_NUM[k];
    }
    return k;
  }
  if (k === "space") return " ";
  return null;
}

export function cursorLineCol(v, at) {
  const pos = Math.max(0, Math.min(at, v.length));
  const lines = v.split("\n");
  let off = 0;
  for (let i = 0; i < lines.length; i++) {
    const len = lines[i].length;
    if (pos <= off + len || i === lines.length - 1) {
      return { lineIdx: i, col: pos - off, lineStart: off, lineEnd: off + len, lines };
    }
    off += len + 1;
  }
  return { lineIdx: 0, col: 0, lineStart: 0, lineEnd: v.length, lines };
}

export function moveCursorVert(v, at, delta) {
  const { lineIdx, col, lines } = cursorLineCol(v, at);
  const nextLine = lineIdx + delta;
  if (nextLine < 0 || nextLine >= lines.length) return null;
  let off = 0;
  for (let i = 0; i < nextLine; i++) off += lines[i].length + 1;
  return off + Math.min(col, lines[nextLine].length);
}

export function promptLineH(m) {
  return Math.max(20, Math.round(m.fs * 1.42));
}

export function promptBoxHeight(input, m) {
  const n = Math.min(MAX_PROMPT_LINES, Math.max(1, String(input ?? "").split("\n").length));
  return m.promptH + (n - 1) * promptLineH(m);
}

function prevCodePointIdx(v, at) {
  if (at <= 0) return 0;
  let i = at - 1;
  if (i > 0) {
    const lo = v.charCodeAt(i);
    const hi = v.charCodeAt(i - 1);
    if (lo >= 0xdc00 && lo <= 0xdfff && hi >= 0xd800 && hi <= 0xdbff) i--;
  }
  return i;
}

function nextCodePointIdx(v, at) {
  if (at >= v.length) return v.length;
  let i = at + 1;
  if (i < v.length) {
    const hi = v.charCodeAt(at);
    const lo = v.charCodeAt(i);
    if (hi >= 0xd800 && hi <= 0xdbff && lo >= 0xdc00 && lo <= 0xdfff) i++;
  }
  return i;
}

export function editLine(v, at, e, pasteFn, killFn = null, yankFn = null, multiLine = false) {
  const ks = e.keystroke, mod = e.modifiers ?? {};
  at = Math.max(0, Math.min(at, v.length));
  const lc = multiLine ? cursorLineCol(v, at) : null;
  if (ks === "backspace" || ks === "ctrl-h") {
    if (at <= 0) return { value: v, at };
    const p = prevCodePointIdx(v, at);
    return { value: v.slice(0, p) + v.slice(at), at: p };
  }
  if (ks === "delete" || ks === "ctrl-d") {
    if (at >= v.length) return { value: v, at };
    const n = nextCodePointIdx(v, at);
    return { value: v.slice(0, at) + v.slice(n), at };
  }
  if (ks === "ctrl-w" || ks === "ctrl-backspace" || ks === "alt-backspace") {
    const b = wordBack(v, at);
    if (b < at && killFn) killFn(v.slice(b, at));
    return { value: v.slice(0, b) + v.slice(at), at: b };
  }
  if (ks === "ctrl-u") {
    const start = lc ? lc.lineStart : 0;
    if (at > start && killFn) killFn(v.slice(start, at));
    return { value: v.slice(0, start) + v.slice(at), at: start };
  }
  if (ks === "ctrl-k") {
    const end = lc ? (at < lc.lineEnd ? lc.lineEnd : Math.min(v.length, lc.lineEnd + 1)) : v.length;
    if (end > at && killFn) killFn(v.slice(at, end));
    return { value: v.slice(0, at) + v.slice(end), at };
  }
  if (ks === "ctrl-y") {
    const raw = String((yankFn ? yankFn() : "") || pasteFn() || "");
    const t = multiLine ? raw.replace(/\r\n?/g, "\n").replace(/\n+$/, "") : raw.replace(/[\r\n]+/g, " ");
    return t ? { value: v.slice(0, at) + t + v.slice(at), at: at + t.length } : { value: v, at };
  }
  if (ks === "left") return { value: v, at: prevCodePointIdx(v, at) };
  if (ks === "right" || ks === "ctrl-f") return { value: v, at: nextCodePointIdx(v, at) };
  if (ks === "ctrl-left") return { value: v, at: wordBack(v, at) };
  if (ks === "ctrl-right") return { value: v, at: wordFwd(v, at) };
  if (ks === "home" || ks === "ctrl-a") return { value: v, at: lc ? lc.lineStart : 0 };
  if (ks === "end" || ks === "ctrl-e") return { value: v, at: lc ? lc.lineEnd : v.length };
  if (ks === "ctrl-v" || ks === "ctrl-shift-v" || ks === "shift-insert") {
    const raw = String(pasteFn() ?? "");
    const t = multiLine ? raw.replace(/\r\n?/g, "\n").replace(/\n+$/, "") : raw.replace(/[\r\n]+/g, " ");
    return { value: v.slice(0, at) + t + v.slice(at), at: at + t.length };
  }
  const ch = e.key_char;
  if (mod.alt) return null;
  if (typeof ch === "string" && ch && !mod.control && !mod.platform && !/[\x00-\x1f\x7f]/.test(ch)) {
    return { value: v.slice(0, at) + ch + v.slice(at), at: at + ch.length };
  }
  return null;
}

export function linePlainText(line) {
  return (line?.spans ?? []).map(s => s.text ?? "").join("");
}

export function hasUnescapedUpper(pattern) {
  return /[A-Z]/.test(String(pattern ?? "").replace(/\\./g, ""));
}

export function compileBlockFilter(pattern) {
  const p = String(pattern ?? "");
  if (!p) return { re: null, error: null };
  // Smart-case like rg: case-insensitive unless pattern has an unescaped uppercase letter
  const flags = hasUnescapedUpper(p) ? "" : "i";
  try {
    return { re: new RegExp(p, flags), error: null };
  } catch (err) {
    return { re: null, error: String(err?.message || "invalid regex") };
  }
}

export function filterBlockLines(lines, pattern) {
  const raw = lines ?? [];
  if (!pattern) {
    return { items: raw.map((line, origIdx) => ({ line, origIdx })), error: null, total: raw.length };
  }
  const { re, error } = compileBlockFilter(pattern);
  if (error || !re) {
    return { items: raw.map((line, origIdx) => ({ line, origIdx })), error, total: raw.length };
  }
  const items = [];
  for (let i = 0; i < raw.length; i++) {
    if (re.test(linePlainText(raw[i]))) {
      items.push({ line: raw[i], origIdx: i });
    }
  }
  return { items, error: null, total: raw.length };
}

export function isBlockTruncated(b) {
  return Boolean(b && (b.spool_path || b.truncated || b.body?.truncated));
}

export function blockHasEditedStage(b) {
  const st = Number(b?.pipe_stage || 0);
  const edited = b?.pipe_edited ?? [];
  for (let i = 0; i < st; i++) {
    if (edited[i]) return true;
  }
  return false;
}

export function blockFullCmd(b) {
  const base = String(b?.cmd ?? "");
  const st = Number(b?.pipe_stage || 0);
  const cmds = b?.pipe_cmds ?? [];
  const edited = b?.pipe_edited ?? [];
  if (st <= 0 || !cmds.length) return base;
  let out = base;
  for (let i = 0; i < st && i < cmds.length; i++) {
    if (edited[i]) break;
    out += ` | ${cmds[i]}`;
  }
  return out;
}

export function filterPatternToPipeCmd(pattern) {
  const p = String(pattern ?? "");
  const ci = !hasUnescapedUpper(p);
  const pcre = /\(\?[=!<]|\(\?>|\\K|\\[1-9]/.test(p);
  const flags = [pcre ? "-P" : "", ci ? "-i" : ""].filter(Boolean).join(" ");
  const quoted = "'" + p.replace(/'/g, "'\\''") + "'";
  return `rg --color=never${flags ? ` ${flags}` : ""} -- ${quoted}`;
}

export function measureBlock(b, m, maxBodyH, visCount = null, hasFilterBar = false, hasPipeBar = false) {
  const refH = (b.refused?.length || 0) > 0 ? (b.refused.length * (m.rowH + 6) + 6) : 0;
  const filterH = hasFilterBar ? (m.rowH + 10) : 0;
  const pipeH = hasPipeBar ? (m.rowH + 10) : 0;
  const n = visCount !== null ? visCount : (b.body?.lines?.length || 0);
  const contentH = n === 0 ? (m.rowH + 8) : (n * (m.lineH + 2) + 16);
  const bodyH = Math.min(maxBodyH, contentH);
  const padY = 16;
  const totalH = m.headerH + padY + refH + filterH + pipeH + bodyH;
  return { totalH, bodyH, contentH, refH, filterH, pipeH };
}

export function suggestColsFor(stageW, m, items = null) {
  const innerW = Math.max(180, stageW - BLOCK_PAD_L - BLOCK_PAD_R - 22);
  const baseMinW = Math.max(125, Math.round(m.bodyFs * 10.5));
  let cellW = baseMinW;
  if (Array.isArray(items) && items.length > 0) {
    let maxChars = 0;
    const n = Math.min(items.length, 40);
    for (let i = 0; i < n; i++) {
      const len = String(items[i] ?? "").length;
      if (len > maxChars) maxChars = len;
    }
    const wantW = Math.round(maxChars * m.bodyFs * 0.62 + 30);
    cellW = Math.max(baseMinW, Math.min(innerW, Math.min(wantW, Math.round(innerW * 0.5))));
  }
  return Math.max(1, Math.min(SUGGEST_COLS, Math.floor((innerW + 6) / (cellW + 6))));
}

export function suggestPanelHeight(count, m, cols = SUGGEST_COLS) {
  if (!count) return 0;
  const c = Math.max(1, cols);
  const rows = Math.min(SUGGEST_MAX_ROWS, Math.ceil(count / c));
  return Math.round(m.barFs * 1.9) + rows * (m.rowH + 4) + 12;
}

export function historyPanelHeight(count, m) {
  const rows = Math.max(1, Math.min(HIST_MAX_ROWS, count));
  return Math.round(m.rowH * 1.35) + rows * (m.rowH + 3) + 16;
}
