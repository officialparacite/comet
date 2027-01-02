// Zsh vi-mode prompt editing, Tab completion, history/file pickers, and drag-and-drop.
import { shared, setShared, run, exec, home } from "herdr";
import { SUGGEST_MAX_ROWS, HIST_MAX_ROWS, FILES_DRAG_KEY, MATRIX_DRAG_KEY, coreBin, absPath, uiZoom, fontMetrics } from "./theme.js";
import { isSpace, viNextWord, viPrevWord, viEndWord, firstNonBlank, viWordBounds, wordBack, shellQuoteIfNeeded, shellQuotePathLiteral, sanitizeDroppedPaths, applySuggestionToBase, encodeB64UrlUtf8, vimKeyChar, cursorLineCol, moveCursorVert, editLine, suggestColsFor } from "./helpers.js";

export const viPromptMethods = {
  refreshUpHistory(tid, cx) {
    if (!tid || !cx?.spawn) return;
    cx.spawn(async c => {
      try {
        const res = await exec(coreBin(), ["history", "--terminal", tid, "--limit", "120"], { timeout: 2500 });
        if (!this.alive) return;
        if (res.code === 0 && res.stdout.trim()) {
          const ans = JSON.parse(res.stdout.trim());
          if (ans?.kind === "history" && Array.isArray(ans.items)) {
            this.upHistory = ans.items;
            c.notify();
          }
        }
      } catch (_) {}
    });
  },

  queryHistoryPicker(query, cx) {
    const tgt = this.currentTarget();
    if (!tgt.terminal || !cx?.spawn) return;
    const tid = tgt.terminal;
    const gen = ++this.histGen;
    cx.spawn(async c => {
      try {
        const res = await exec(coreBin(), ["history", "--terminal", tid, "--query", query, "--limit", "80"], { timeout: 2500 });
        if (gen !== this.histGen || !this.histOpen || !this.alive) return;
        if (res.code === 0 && res.stdout.trim()) {
          const ans = JSON.parse(res.stdout.trim());
          if (ans?.kind === "history" && Array.isArray(ans.items)) {
            this.histItems = ans.items;
            this.histCursor = Math.min(this.histCursor, Math.max(0, this.histItems.length - 1));
            this.histScroll = Math.min(this.histScroll, Math.max(0, this.histItems.length - HIST_MAX_ROWS));
            c.notify();
          }
        }
      } catch (_) {}
    });
  },

  queryFilesPicker(cwd, query, cx) {
    if (!cx?.spawn) return;
    const gen = ++this.filesGen;
    cx.spawn(async c => {
      try {
        const res = await exec(coreBin(), ["files", "--cwd", cwd || ".", "--query", query, "--limit", "80"], { timeout: 3000 });
        if (gen !== this.filesGen || !this.filesOpen || !this.alive) return;
        if (res.code === 0 && res.stdout.trim()) {
          const ans = JSON.parse(res.stdout.trim());
          if (ans?.kind === "files" && Array.isArray(ans.items)) {
            this.filesItems = ans.items;
            this.filesCwd = ans.cwd || cwd;
            this.filesCursor = Math.min(this.filesCursor, Math.max(0, this.filesItems.length - 1));
            this.filesScroll = Math.min(this.filesScroll, Math.max(0, this.filesItems.length - HIST_MAX_ROWS));
            c.notify();
          }
        }
      } catch (_) {}
    });
  },

  openFilesPicker(cx) {
    const tgt = this.currentTarget();
    const cwd = this.frame?.cwd || tgt.cwd || home() || ".";
    this.filesOpen = true;
    this.histOpen = false;
    this.filesQuery = "";
    this.filesAt = 0;
    this.filesItems = [];
    this.filesCwd = cwd;
    this.filesCursor = 0;
    this.filesScroll = 0;
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.queryFilesPicker(cwd, "", cx);
    this.focusSelf(cx);
  },

  ghostSuggestion() {
    if (this.viMode !== "insert" || this.histOpen || this.filesOpen || this.localSuggestions.length > 0) return "";
    const v = this.input;
    if (!v || v.includes("\n") || this.cursor !== v.length) return "";
    for (let i = 0; i < this.upHistory.length; i++) {
      const h = this.upHistory[i];
      if (typeof h === "string" && h.length > v.length && !h.includes("\n") && h.startsWith(v)) {
        return h.slice(v.length);
      }
    }
    return "";
  },

  acceptGhostFull(cx) {
    const g = this.ghostSuggestion();
    if (!g) return false;
    this.pushUndo();
    this.promptSelAnchor = null;
    this.promptDrag = null;
    this.input += g;
    this.cursor = this.input.length;
    this.pendingComplete = null;
    this.upIdx = -1;
    cx.notify();
    return true;
  },

  acceptGhostWord(cx) {
    const g = this.ghostSuggestion();
    if (!g) return false;
    const m = g.match(/^(\s*\S+)/);
    const piece = m ? m[1] : g;
    this.pushUndo();
    this.promptSelAnchor = null;
    this.promptDrag = null;
    this.input += piece;
    this.cursor = this.input.length;
    this.pendingComplete = null;
    this.upIdx = -1;
    cx.notify();
    return true;
  },

  openPromptInEditor(cx) {
    const tgt = this.currentTarget();
    if (!tgt.terminal) return;
    const originTid = tgt.terminal;
    const originTabId = tgt.tab;
    const cwd = this.frame?.cwd || tgt.cwd || home() || ".";
    const initial = this.input;
    const space = tgt.space;
    const launch = extraArgs => {
      try {
        run("tab.new", {
          ...(space ? { space } : {}),
          name: "edit prompt",
          folder: cwd,
          argv: [
            "exec", coreBin(), "prompt-edit",
            "--terminal", originTid,
            ...(originTabId ? ["--tab", originTabId] : []),
            ...extraArgs,
          ],
        });
        return true;
      } catch (_) {
        return false;
      }
    };
    const b64 = encodeB64UrlUtf8(initial);
    if (b64.length <= 64 * 1024) {
      launch(["--initial-b64", b64]);
      return;
    }
    if (!cx?.spawn) return;
    const gen = ++this.promptEditGen;
    const CHUNK = 48 * 1024; // exact multiple of 4 so each base64url slice decodes cleanly
    cx.spawn(async () => {
      let editFile = null;
      const cleanup = () => {
        if (editFile) exec(coreBin(), ["prompt-stage", "--remove", editFile], { timeout: 2000 }).catch(() => {});
      };
      for (let off = 0; off < b64.length; off += CHUNK) {
        const piece = b64.slice(off, off + CHUNK);
        const args = ["prompt-stage", "--terminal", originTid, "--chunk-b64", piece];
        if (editFile) args.push("--path", editFile);
        const prep = await exec(coreBin(), args, { timeout: 2500 }).catch(() => null);
        if (!this.alive || gen !== this.promptEditGen || prep?.code !== 0) {
          cleanup();
          return;
        }
        if (!editFile) {
          try {
            const ans = JSON.parse(String(prep.stdout ?? "").trim());
            editFile = typeof ans?.path === "string" && ans.path ? ans.path : null;
          } catch (_) {
            editFile = null;
          }
          if (!editFile) return;
        }
      }
      if (!editFile || !this.alive || gen !== this.promptEditGen) {
        cleanup();
        return;
      }
      if (!launch(["--file", editFile])) cleanup();
    });
  },

  insertTextDirect(text, replaceWord = false, cx = null) {
    const clean = String(text ?? "");
    if (!clean) return;
    this.pendingComplete = null;
    this.promptSelAnchor = null;
    this.promptDrag = null;
    this.pushUndo();
    if (replaceWord) {
      let linePref, base, tail;
      if (this.localSuggestions.length > 0) {
        linePref = this.suggestLinePrefix || "";
        base = this.suggestBaseInput;
        tail = this.suggestTail || "";
      } else {
        const before = this.input.slice(0, this.cursor);
        const nl = before.lastIndexOf("\n");
        linePref = nl >= 0 ? before.slice(0, nl + 1) : "";
        base = nl >= 0 ? before.slice(nl + 1) : before;
        tail = this.input.slice(this.cursor);
      }
      const head = linePref + applySuggestionToBase(base, clean);
      this.input = head + tail;
      this.cursor = head.length;
      this.localSuggestions = [];
      this.localSuggestIdx = null;
      this.suggestLinePrefix = "";
      this.suggestTail = "";
    } else {
      const insPos = this.viMode === "normal" && this.input.length > 0 ? Math.min(this.input.length, this.cursor + 1) : this.cursor;
      const lead = (insPos > 0 && !/\s/.test(this.input[insPos - 1])) ? " " : "";
      const quoted = shellQuoteIfNeeded(clean);
      const trail = clean.endsWith("/") ? "" : " ";
      const ins = lead + quoted + trail;
      this.input = this.input.slice(0, insPos) + ins + this.input.slice(insPos);
      this.cursor = insPos + ins.length;
      this.viMode = "insert";
      this.viOp = null;
    }
    this.focusSelf(cx);
  },

  cycleSuggestions(delta, cx) {
    const n = this.localSuggestions.length;
    if (!n) return;
    if (this.localSuggestIdx === null) {
      this.localSuggestIdx = delta > 0 ? 0 : n - 1;
    } else {
      this.localSuggestIdx = (this.localSuggestIdx + delta + n) % n;
    }
    const item = this.localSuggestions[this.localSuggestIdx];
    const head = (this.suggestLinePrefix || "") + applySuggestionToBase(this.suggestBaseInput, item);
    this.promptSelAnchor = null;
    this.promptDrag = null;
    this.input = head + (this.suggestTail || "");
    this.cursor = head.length;

    const cols = suggestColsFor(this.size.w, fontMetrics(), this.localSuggestions);
    const selRow = Math.floor(this.localSuggestIdx / cols);
    if (selRow < this.suggestRowOffset) this.suggestRowOffset = selRow;
    else if (selRow >= this.suggestRowOffset + SUGGEST_MAX_ROWS) this.suggestRowOffset = selRow - SUGGEST_MAX_ROWS + 1;
    cx.notify();
  },

  onTab(delta, cx) {
    if (this.histOpen) {
      if (this.histItems.length) {
        this.histCursor = (this.histCursor + delta + this.histItems.length) % this.histItems.length;
        if (this.histCursor < this.histScroll) this.histScroll = this.histCursor;
        else if (this.histCursor >= this.histScroll + HIST_MAX_ROWS) this.histScroll = this.histCursor - HIST_MAX_ROWS + 1;
      }
      cx.notify();
      return;
    }
    if (this.filesOpen) {
      if (this.filesItems.length) {
        this.filesCursor = (this.filesCursor + delta + this.filesItems.length) % this.filesItems.length;
        if (this.filesCursor < this.filesScroll) this.filesScroll = this.filesCursor;
        else if (this.filesCursor >= this.filesScroll + HIST_MAX_ROWS) this.filesScroll = this.filesCursor - HIST_MAX_ROWS + 1;
      }
      cx.notify();
      return;
    }
    if (this.focusedBlockId != null || this.filterEdit || this.pipeEdit) return;
    if (this.viMode !== "insert") return;
    if (this.localSuggestions.length > 0) {
      this.cycleSuggestions(delta, cx);
      return;
    }
    const tgt = this.currentTarget();
    if (delta > 0 && tgt.terminal) {
      // Only send the current line prefix to bash so multi-line prompts never execute earlier lines
      const before = this.input.slice(0, this.cursor);
      const nl = before.lastIndexOf("\n");
      this.suggestLinePrefix = nl >= 0 ? before.slice(0, nl + 1) : "";
      this.suggestBaseInput = nl >= 0 ? before.slice(nl + 1) : before;
      this.suggestTail = this.input.slice(this.cursor);
      const pc = { input: this.input, cursor: this.cursor, at: Date.now() };
      this.pendingComplete = pc;
      exec(coreBin(), ["complete", "--terminal", tgt.terminal, "--text", this.suggestBaseInput], { timeout: 2500 })
        .then(res => {
          if (res?.code !== 0 && this.pendingComplete === pc) this.pendingComplete = null;
          this.nudge();
        })
        .catch(() => {
          if (this.pendingComplete === pc) this.pendingComplete = null;
        });
    }
  },

  openHistoryPicker(cx) {
    this.histOpen = true;
    this.filesOpen = false;
    this.histQuery = "";
    this.histAt = 0;
    this.histCursor = 0;
    this.histScroll = 0;
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.histItems = this.upHistory.slice(0, 80);
    this.queryHistoryPicker("", cx);
    this.focusSelf(cx);
  },

  stepHistory(delta, cx) {
    this.pendingComplete = null;
    this.promptSelAnchor = null;
    this.promptDrag = null;
    if (delta > 0) {
      if (this.upHistory.length > 0) {
        if (this.upIdx === -1) this.savedDraft = this.input;
        this.upIdx = Math.min(this.upHistory.length - 1, this.upIdx + 1);
        this.input = this.upHistory[this.upIdx];
        this.cursor = this.viMode === "normal" ? Math.max(0, this.input.length - 1) : this.input.length;
        this.localSuggestions = [];
        this.localSuggestIdx = null;
      }
    } else if (this.upIdx >= 0) {
      this.upIdx -= 1;
      this.input = this.upIdx === -1 ? this.savedDraft : this.upHistory[this.upIdx];
      this.cursor = this.viMode === "normal" ? Math.max(0, this.input.length - 1) : this.input.length;
      this.localSuggestions = [];
      this.localSuggestIdx = null;
    }
    cx.notify();
  },

  applyViRange(op, start, end, cx = null) {
    const a = Math.max(0, Math.min(start, end));
    const b = Math.min(this.input.length, Math.max(start, end));
    if (b <= a) {
      if (op === "c") this.viMode = "insert";
      return;
    }
    this.viReg = this.input.slice(a, b);
    if (op === "y") {
      this.copyText(this.viReg, cx);
      this.cursor = Math.min(a, Math.max(0, this.input.length - 1));
      return;
    }
    this.pushUndo();
    this.input = this.input.slice(0, a) + this.input.slice(b);
    if (op === "c") {
      this.cursor = a;
      this.viMode = "insert";
    } else {
      this.cursor = Math.max(0, Math.min(a, this.input.length - 1));
    }
  },

  handleViNormal(k, e, cx) {
    this.promptSelAnchor = null;
    this.promptDrag = null;
    const ks = e.keystroke;
    const mod = e.modifiers ?? {};
    const v = this.input;
    const at = Math.max(0, Math.min(this.cursor, Math.max(0, v.length - 1)));
    this.cursor = v.length ? at : 0;
    const lc = v.includes("\n") ? cursorLineCol(v, at) : null;
    const lineStart = lc ? lc.lineStart : 0;
    const lineEnd = lc ? lc.lineEnd : v.length;
    const lineMax = Math.max(lineStart, lineEnd - 1);

    // Standard terminal control chords in vi NORMAL mode (never leak Ctrl+<key> to plain vi ops)
    if (mod.control && !mod.alt && !mod.platform) {
      this.viOp = null;
      if (ks === "ctrl-h") { this.cursor = Math.max(lineStart, at - 1); return; }
      if (ks === "ctrl-f") { this.cursor = Math.min(lineMax, at + 1); return; }
      if (ks === "ctrl-a") { this.cursor = lineStart; return; }
      if (ks === "ctrl-e") { this.cursor = lineMax; return; }
      if (ks === "ctrl-p") { this.stepHistory(1, cx); return; }
      if (ks === "ctrl-n") { this.stepHistory(-1, cx); return; }
      if (ks === "ctrl-u" && at > lineStart) { this.applyViRange("d", lineStart, at, cx); return; }
      if (ks === "ctrl-k" && lineEnd > at) { this.applyViRange("d", at, lineEnd, cx); return; }
      if (ks === "ctrl-w" && at > 0) { this.applyViRange("d", wordBack(v, at), at, cx); return; }
      return;
    }

    // Pending single-char target (r, f, F, t, T, or operator+f/F/t/T)
    if (this.viOp && ["r", "f", "F", "t", "T", "df", "dF", "dt", "dT", "cf", "cF", "ct", "cT", "yf", "yF", "yt", "yT"].includes(this.viOp)) {
      const op = this.viOp;
      this.viOp = null;
      if (!k || k.length !== 1) return;
      if (op === "r") {
        if (v.length > 0 && v[at] !== "\n") {
          this.pushUndo();
          this.input = v.slice(0, at) + k + v.slice(at + 1);
        }
        return;
      }
      const mode = op.length === 2 ? op[1] : op[0];
      const act = op.length === 2 ? op[0] : null;
      let rawIdx = -1;
      if (mode === "f" || mode === "t") {
        const hit = v.indexOf(k, at + 1);
        if (hit >= 0 && hit < lineEnd) rawIdx = hit;
      } else {
        const hit = at > lineStart ? v.lastIndexOf(k, at - 1) : -1;
        if (hit >= lineStart) rawIdx = hit;
      }
      if (rawIdx < 0) return;
      if (!act) {
        if (mode === "t") this.cursor = Math.max(at, rawIdx - 1);
        else if (mode === "T") this.cursor = Math.min(at, rawIdx + 1);
        else this.cursor = rawIdx;
      } else if (mode === "f") {
        this.applyViRange(act, at, rawIdx + 1, cx);
      } else if (mode === "t") {
        if (rawIdx > at) this.applyViRange(act, at, rawIdx, cx);
      } else if (mode === "F") {
        this.applyViRange(act, rawIdx, at, cx);
      } else {
        // T: backward till char (exclusive of both rawIdx and cursor char at)
        if (rawIdx + 1 < at) this.applyViRange(act, rawIdx + 1, at, cx);
      }
      return;
    }

    // Pending text object (di / da / ci / ca / yi / ya)
    if (this.viOp && this.viOp.length === 2 && (this.viOp[1] === "i" || this.viOp[1] === "a")) {
      const act = this.viOp[0], around = this.viOp[1] === "a";
      this.viOp = null;
      if (k === "w" || k === "W") {
        const [s, en] = viWordBounds(v, at, around, k === "W");
        this.applyViRange(act, s, en, cx);
      }
      return;
    }

    // Pending operator (d / c / y)
    if (this.viOp === "d" || this.viOp === "c" || this.viOp === "y") {
      const op = this.viOp;
      if (k === "i" || k === "a") { this.viOp = op + k; return; }
      if (k === "f" || k === "F" || k === "t" || k === "T") { this.viOp = op + k; return; }
      this.viOp = null;
      if (k === op) {
        if (op === "d" && lc) {
          const delStart = lineEnd < v.length ? lineStart : (lineStart > 0 ? lineStart - 1 : 0);
          const delEnd = lineEnd < v.length ? lineEnd + 1 : lineEnd;
          this.applyViRange("d", delStart, delEnd, cx);
          if (this.input.length > 0) {
            const nlc = cursorLineCol(this.input, Math.min(this.cursor, this.input.length - 1));
            this.cursor = Math.max(nlc.lineStart, Math.min(this.cursor, Math.max(nlc.lineStart, nlc.lineEnd - 1)));
          }
        } else {
          this.applyViRange(op, lineStart, lineEnd, cx);
        }
        return;
      }
      if (k === "w") { this.applyViRange(op, at, viNextWord(v, at, false), cx); return; }
      if (k === "W") { this.applyViRange(op, at, viNextWord(v, at, true), cx); return; }
      if (k === "b") { this.applyViRange(op, viPrevWord(v, at, false), at, cx); return; }
      if (k === "B") { this.applyViRange(op, viPrevWord(v, at, true), at, cx); return; }
      if (k === "e") { this.applyViRange(op, at, Math.min(v.length, viEndWord(v, at, false) + 1), cx); return; }
      if (k === "E") { this.applyViRange(op, at, Math.min(v.length, viEndWord(v, at, true) + 1), cx); return; }
      if (k === "$") { this.applyViRange(op, at, lineEnd, cx); return; }
      if (k === "0") { this.applyViRange(op, lineStart, at, cx); return; }
      if (k === "^") {
        let nb = lineStart;
        while (nb < lineEnd && isSpace(v[nb])) nb++;
        if (nb >= lineEnd) nb = lineStart;
        this.applyViRange(op, Math.min(nb, at), Math.max(nb, at), cx);
        return;
      }
      if (k === "h") { this.applyViRange(op, Math.max(lineStart, at - 1), at, cx); return; }
      if (k === "l") { this.applyViRange(op, at, Math.min(lineEnd, at + 1), cx); return; }
      return;
    }

    // Motions
    if (k === "h" || ks === "left" || ks === "backspace") { this.cursor = Math.max(lineStart, at - 1); return; }
    if (k === "l" || ks === "right" || k === " ") {
      this.cursor = Math.min(lineMax, at + 1);
      return;
    }
    if (k === "0" || ks === "home") { this.cursor = lineStart; return; }
    if (k === "^") {
      if (lc) {
        let i = lineStart;
        while (i < lineEnd && isSpace(v[i])) i++;
        this.cursor = i < lineEnd ? i : lineStart;
      } else {
        this.cursor = firstNonBlank(v);
      }
      return;
    }
    if (k === "$" || ks === "end") {
      this.cursor = lineMax;
      return;
    }
    if (k === "w") { this.cursor = Math.min(Math.max(0, v.length - 1), viNextWord(v, at, false)); return; }
    if (k === "W") { this.cursor = Math.min(Math.max(0, v.length - 1), viNextWord(v, at, true)); return; }
    if (k === "b") { this.cursor = viPrevWord(v, at, false); return; }
    if (k === "B") { this.cursor = viPrevWord(v, at, true); return; }
    if (k === "e") { this.cursor = viEndWord(v, at, false); return; }
    if (k === "E") { this.cursor = viEndWord(v, at, true); return; }
    if (k === "k" || ks === "up") {
      const mv = lc ? moveCursorVert(v, at, -1) : null;
      if (mv !== null) {
        const nlc = cursorLineCol(v, mv);
        this.cursor = Math.max(nlc.lineStart, Math.min(mv, Math.max(nlc.lineStart, nlc.lineEnd - 1)));
        return;
      }
      this.stepHistory(1, cx);
      return;
    }
    if (k === "j" || ks === "down") {
      const mv = lc ? moveCursorVert(v, at, 1) : null;
      if (mv !== null) {
        const nlc = cursorLineCol(v, mv);
        this.cursor = Math.max(nlc.lineStart, Math.min(mv, Math.max(nlc.lineStart, nlc.lineEnd - 1)));
        return;
      }
      this.stepHistory(-1, cx);
      return;
    }

    // Enter Insert mode (including o / O for multi-line prompt)
    if (k === "i") { this.viMode = "insert"; return; }
    if (k === "I") {
      if (lc) {
        let i = lineStart;
        while (i < lineEnd && isSpace(v[i])) i++;
        this.cursor = i < lineEnd ? i : lineStart;
      } else {
        this.cursor = firstNonBlank(v);
      }
      this.viMode = "insert";
      return;
    }
    if (k === "a") { this.cursor = Math.min(v.length, v.length ? at + 1 : 0); this.viMode = "insert"; return; }
    if (k === "A") { this.cursor = lc ? lc.lineEnd : v.length; this.viMode = "insert"; return; }
    if (k === "o") {
      const insAt = lc ? lc.lineEnd : v.length;
      this.pushUndo();
      this.input = v.slice(0, insAt) + "\n" + v.slice(insAt);
      this.cursor = insAt + 1;
      this.viMode = "insert";
      return;
    }
    if (k === "O") {
      const insAt = lc ? lc.lineStart : 0;
      this.pushUndo();
      this.input = v.slice(0, insAt) + "\n" + v.slice(insAt);
      this.cursor = insAt;
      this.viMode = "insert";
      return;
    }
    if (k === "v") { this.openPromptInEditor(cx); return; }
    if (k === "K") {
      const blocks = this.frame?.blocks ?? [];
      if (blocks.length > 0) this.enterBlockMode(blocks[blocks.length - 1].id, cx);
      return;
    }
    if (k === "s") { if (v[at] !== "\n") this.applyViRange("c", at, Math.min(lineEnd, at + 1)); else this.viMode = "insert"; return; }
    if (k === "S") { this.applyViRange("c", lineStart, lineEnd); return; }
    if (k === "C") { this.applyViRange("c", at, lineEnd); return; }

    // Direct edits
    if (k === "x" || ks === "delete") {
      if (v[at] === "\n") return;
      this.applyViRange("d", at, Math.min(lineEnd, at + 1));
      if (this.input.length > 0 && lc) {
        const nlc = cursorLineCol(this.input, Math.min(this.cursor, this.input.length - 1));
        this.cursor = Math.max(nlc.lineStart, Math.min(this.cursor, Math.max(nlc.lineStart, nlc.lineEnd - 1)));
      }
      return;
    }
    if (k === "X") { if (at > lineStart) this.applyViRange("d", at - 1, at); return; }
    if (k === "D") { this.applyViRange("d", at, lineEnd); return; }
    if (k === "~") {
      if (v.length > 0 && v[at] !== "\n") {
        this.pushUndo();
        const ch = v[at];
        const sw = ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase();
        this.input = v.slice(0, at) + sw + v.slice(at + 1);
        this.cursor = Math.min(lineMax, at + 1);
      }
      return;
    }
    if (k === "p" || k === "P") {
      const clip = this.viReg || String(cx.read_from_clipboard?.() ?? "").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
      if (clip) {
        this.pushUndo();
        const pos = k === "p" && v.length > 0 && v[at] !== "\n" ? Math.min(v.length, at + 1) : at;
        this.input = v.slice(0, pos) + clip + v.slice(pos);
        this.cursor = Math.max(0, pos + clip.length - 1);
      }
      return;
    }
    if (k === "u") {
      const prev = this.undoStack.pop();
      if (prev) {
        this.input = prev.input;
        this.cursor = Math.min(prev.cursor, Math.max(0, this.input.length - 1));
      }
      return;
    }

    // Start operator or char-find
    if (["d", "c", "y", "f", "F", "t", "T", "r"].includes(k)) {
      this.viOp = k;
      return;
    }
  },

  onKey(e, cx) {
    if (["shift", "control", "alt", "platform", "function"].includes(e.key)) return;
    const ks = e.keystroke;
    const mod = e.modifiers ?? {};

    // Let global prefix & font zoom shortcuts bubble to Herdr
    if (ks === "ctrl-b" || ks === "ctrl-=" || ks === "ctrl-+" || ks === "ctrl-shift-=" || ks === "ctrl--") return;
    if ((ks === "escape" || ks === "ctrl-[") && shared(FILES_DRAG_KEY)) {
      try { setShared(FILES_DRAG_KEY, null); } catch (_) {}
      this.fileDragOver = false;
    }

    const anyRunning = (this.frame?.blocks ?? []).some(b => b.running);

    // 1. Ctrl+R Fuzzy History Picker (Enter loads into prompt; never auto-executes)
    if (this.histOpen) {
      cx.stop_propagation();
      if (ks === "escape" || ks === "ctrl-[" || ks === "ctrl-c" || ks === "ctrl-g") {
        this.histOpen = false;
        cx.notify();
        return;
      }
      if (ks === "enter" || ks === "ctrl-j" || ks === "ctrl-m" || ks === "right") {
        const pick = this.histItems[this.histCursor];
        this.histOpen = false;
        if (pick) {
          this.pushUndo();
          this.promptSelAnchor = null;
          this.promptDrag = null;
          this.input = pick;
          this.cursor = pick.length;
          this.viMode = "insert";
          this.viOp = null;
        }
        cx.notify();
        return;
      }
      if (ks === "down" || ks === "ctrl-n" || ks === "ctrl-r" || ks === "tab") {
        if (this.histItems.length) {
          this.histCursor = (this.histCursor + 1) % this.histItems.length;
          if (this.histCursor < this.histScroll) this.histScroll = this.histCursor;
          else if (this.histCursor >= this.histScroll + HIST_MAX_ROWS) this.histScroll = this.histCursor - HIST_MAX_ROWS + 1;
        }
        cx.notify();
        return;
      }
      if (ks === "up" || ks === "ctrl-p" || ks === "shift-tab") {
        if (this.histItems.length) {
          this.histCursor = (this.histCursor - 1 + this.histItems.length) % this.histItems.length;
          if (this.histCursor < this.histScroll) this.histScroll = this.histCursor;
          else if (this.histCursor >= this.histScroll + HIST_MAX_ROWS) this.histScroll = this.histCursor - HIST_MAX_ROWS + 1;
        }
        cx.notify();
        return;
      }
      const got = editLine(this.histQuery, this.histAt, e, () => cx.read_from_clipboard?.(), s => { this.viReg = s; }, () => this.viReg);
      if (got) {
        this.histQuery = got.value;
        this.histAt = got.at;
        this.histCursor = 0;
        this.histScroll = 0;
        this.queryHistoryPicker(this.histQuery, cx);
        cx.notify();
      }
      return;
    }

    // 1b. Ctrl+T Fuzzy File Picker (Enter inserts absolute path into prompt without executing)
    if (this.filesOpen) {
      cx.stop_propagation();
      if (ks === "escape" || ks === "ctrl-[" || ks === "ctrl-c" || ks === "ctrl-g") {
        this.filesOpen = false;
        cx.notify();
        return;
      }
      if (ks === "enter" || ks === "ctrl-j" || ks === "ctrl-m" || ks === "right") {
        const pick = this.filesItems[this.filesCursor];
        this.filesOpen = false;
        if (pick) {
          const isDir = pick.endsWith("/");
          const full = absPath(this.filesCwd, pick, isDir);
          this.insertTextDirect(full, false, cx);
          return;
        }
        cx.notify();
        return;
      }
      if (ks === "down" || ks === "ctrl-n" || ks === "ctrl-t" || ks === "tab") {
        if (this.filesItems.length) {
          this.filesCursor = (this.filesCursor + 1) % this.filesItems.length;
          if (this.filesCursor < this.filesScroll) this.filesScroll = this.filesCursor;
          else if (this.filesCursor >= this.filesScroll + HIST_MAX_ROWS) this.filesScroll = this.filesCursor - HIST_MAX_ROWS + 1;
        }
        cx.notify();
        return;
      }
      if (ks === "up" || ks === "ctrl-p" || ks === "shift-tab") {
        if (this.filesItems.length) {
          this.filesCursor = (this.filesCursor - 1 + this.filesItems.length) % this.filesItems.length;
          if (this.filesCursor < this.filesScroll) this.filesScroll = this.filesCursor;
          else if (this.filesCursor >= this.filesScroll + HIST_MAX_ROWS) this.filesScroll = this.filesCursor - HIST_MAX_ROWS + 1;
        }
        cx.notify();
        return;
      }
      const got = editLine(this.filesQuery, this.filesAt, e, () => cx.read_from_clipboard?.(), s => { this.viReg = s; }, () => this.viReg);
      if (got) {
        this.filesQuery = got.value;
        this.filesAt = got.at;
        this.filesCursor = 0;
        this.filesScroll = 0;
        this.queryFilesPicker(this.filesCwd, this.filesQuery, cx);
        cx.notify();
      }
      return;
    }

    // 1b2. Per-Block Stage Pipe input (`|` in Block Mode; executes only on Enter)
    if (this.pipeEdit) {
      cx.stop_propagation();
      const bid = this.pipeEdit.blockId;
      if (ks === "escape" || ks === "ctrl-[" || ks === "ctrl-c" || ks === "ctrl-g") {
        this.pipeGen++;
        this.pipeEdit = null;
        cx.notify();
        return;
      }
      if (this.pipeEdit.running) return;
      if (ks === "enter" || ks === "ctrl-j" || ks === "ctrl-m") {
        const cmd = this.pipeEdit.query.trim();
        if (!cmd) {
          this.pipeEdit = null;
          cx.notify();
          return;
        }
        this.runBlockPipe(bid, cmd, cx);
        return;
      }
      const got = editLine(this.pipeEdit.query, this.pipeEdit.at, e, () => cx.read_from_clipboard?.(), s => { this.viReg = s; }, () => this.viReg);
      if (got) {
        this.pipeEdit.query = got.value;
        this.pipeEdit.at = got.at;
        this.pipeEdit.error = null;
        cx.notify();
      }
      return;
    }

    // 1c. Per-Block Live Regex Filter input (`/` in Block Mode or right-click on block)
    if (this.filterEdit) {
      cx.stop_propagation();
      const bid = this.filterEdit.blockId;
      if (ks === "escape" || ks === "ctrl-[" || ks === "ctrl-c" || ks === "ctrl-g") {
        this.bstate.clearFilter(bid);
        this.filterEdit = null;
        this.clampBlockCursor(bid);
        cx.notify();
        return;
      }
      if (ks === "enter" || ks === "ctrl-j" || ks === "ctrl-m") {
        const q = this.filterEdit.query;
        this.bstate.setFilter(bid, q);
        this.filterEdit = null;
        if (q) {
          const b = this.blockById(bid);
          const lim = this.expandedBlockId === bid ? 10000 : 1000;
          const key = `${b?.pipe_stage || 0}:${lim}:${q}`;
          const rf = this.bstate.getRemoteFilter(bid);
          if (!(rf && rf.key === key && !rf.loading)) {
            this.scheduleRemoteFilter(bid, q, cx, true);
          }
        }
        this.clampBlockCursor(bid, true);
        cx.notify();
        return;
      }
      const got = editLine(this.filterEdit.query, this.filterEdit.at, e, () => cx.read_from_clipboard?.(), s => { this.viReg = s; }, () => this.viReg);
      if (got) {
        this.filterEdit.query = got.value;
        this.filterEdit.at = got.at;
        if (got.value) {
          this.bstate.setFilter(bid, got.value);
          this.scheduleRemoteFilter(bid, got.value, cx, false);
        } else {
          this.bstate.clearFilter(bid);
        }
        this.bstate.clearScroll(bid);
        this.clampBlockCursor(bid, true);
        cx.notify();
      }
      return;
    }

    // 1d. Pure-vim Block Mode (keyboard navigation, line cursor, marks, visual, yank, filter, $EDITOR)
    if (this.focusedBlockId != null) {
      this.handleBlockKey(e, cx);
      return;
    }

    // 2. Open Ctrl+R Fuzzy History Picker or Ctrl+T Fuzzy File Picker (insert & normal mode)
    if (ks === "ctrl-r") {
      cx.stop_propagation();
      this.openHistoryPicker(cx);
      return;
    }
    if (ks === "ctrl-t") {
      cx.stop_propagation();
      this.openFilesPicker(cx);
      return;
    }

    // 3. Ctrl+C / Ctrl+Shift+C: copy active prompt or output selection first!
    if (ks === "ctrl-c" || ks === "ctrl-shift-c") {
      const psel = this.promptSelRange();
      if (psel) {
        cx.stop_propagation();
        this.copyText(this.input.slice(psel[0], psel[1]), cx);
        this.flashDropNotice("copied prompt selection", cx);
        return;
      }
      if (this.outSel?.moved) {
        cx.stop_propagation();
        const txt = this.outSelText();
        if (txt) {
          this.copyText(txt, cx);
          this.flashBlock(this.outSel.blockId, "copied selection", cx);
        }
        return;
      }
      if (ks === "ctrl-shift-c") return;
      cx.stop_propagation();
      this.pendingComplete = null;
      if (this.localSuggestions.length > 0) {
        this.localSuggestions = [];
        this.localSuggestIdx = null;
      } else if (anyRunning) {
        const tgt = this.currentTarget();
        if (tgt.terminal) exec(coreBin(), ["ctrl-c", "--terminal", tgt.terminal], { timeout: 2000 }).catch(() => {});
      } else {
        this.input = "";
        this.cursor = 0;
        this.promptSelAnchor = null;
        this.promptDrag = null;
        this.viMode = "insert";
        this.viOp = null;
        this.upIdx = -1;
      }
      cx.notify();
      return;
    }

    // 3b. Cut active prompt selection on Ctrl+X / Ctrl+Shift+X
    if ((ks === "ctrl-x" || ks === "ctrl-shift-x") && this.promptSelRange()) {
      cx.stop_propagation();
      const psel = this.promptSelRange();
      this.copyText(this.input.slice(psel[0], psel[1]), cx);
      this.deletePromptSel();
      this.flashDropNotice("cut prompt selection", cx);
      cx.notify();
      return;
    }

    // 4. Ctrl+L: clear blocks; Ctrl+G: dismiss suggestions/focus
    if (ks === "ctrl-l") {
      cx.stop_propagation();
      this.clearBlocks();
      return;
    }
    if (ks === "ctrl-g") {
      cx.stop_propagation();
      this.localSuggestions = [];
      this.localSuggestIdx = null;
      this.viOp = null;
      cx.notify();
      return;
    }

    // 4a. Ctrl+X Ctrl+E chord opens current prompt in $EDITOR
    if (this.ctrlXPending && Date.now() - this.ctrlXPending < 1200) {
      this.ctrlXPending = 0;
      if (ks === "ctrl-e" || ks === "e") {
        cx.stop_propagation();
        this.openPromptInEditor(cx);
        return;
      }
    } else {
      this.ctrlXPending = 0;
    }
    if (ks === "ctrl-x") {
      cx.stop_propagation();
      this.ctrlXPending = Date.now();
      cx.notify();
      return;
    }

    // 4b. Ctrl+D on empty idle prompt exits shell (exact bash/zsh EOF behavior;
    // when prompt is non-empty, falls through to forward-delete in editLine)
    if (ks === "ctrl-d" && !this.input && !anyRunning && !e.is_held) {
      cx.stop_propagation();
      this.runCommand("exit", cx);
      return;
    }

    // 5a. Shift+Enter inserts a newline for multi-line prompt editing
    if (ks === "shift-enter") {
      cx.stop_propagation();
      this.pushUndo();
      if (this.promptSelRange()) {
        const sel = this.promptSelRange();
        this.input = this.input.slice(0, sel[0]) + "\n" + this.input.slice(sel[1]);
        this.cursor = sel[0] + 1;
        this.promptSelAnchor = null;
        this.promptDrag = null;
      } else {
        if (this.viMode === "normal") {
          this.viMode = "insert";
          this.viOp = null;
          this.cursor = Math.min(this.input.length, this.input.length ? this.cursor + 1 : 0);
        }
        this.input = this.input.slice(0, this.cursor) + "\n" + this.input.slice(this.cursor);
        this.cursor += 1;
      }
      this.pendingComplete = null;
      this.localSuggestions = [];
      this.localSuggestIdx = null;
      this.upIdx = -1;
      cx.notify();
      return;
    }

    // 5. Enter (or Ctrl+J / Ctrl+M) runs command in BOTH insert & normal mode (just like zsh)
    if (ks === "enter" || ks === "ctrl-j" || ks === "ctrl-m") {
      cx.stop_propagation();
      this.runCommand(this.input, cx);
      return;
    }

    // 6. Esc (or Ctrl+[): dismiss selections/suggestions first, else enter vi Normal mode
    if (ks === "escape" || ks === "ctrl-[") {
      cx.stop_propagation();
      this.pendingComplete = null;
      if (this.promptSelRange() || this.outSel) {
        this.promptSelAnchor = null;
        this.promptDrag = null;
        this.outSel = null;
      } else if (this.localSuggestions.length > 0) {
        this.localSuggestions = [];
        this.localSuggestIdx = null;
      } else if (this.viMode === "insert") {
        this.viMode = "normal";
        this.viOp = null;
        const lc = this.input.includes("\n") ? cursorLineCol(this.input, this.cursor) : null;
        this.cursor = Math.max(lc ? lc.lineStart : 0, this.cursor - 1);
      } else {
        this.viOp = null;
      }
      cx.notify();
      return;
    }

    // 7. zsh vi-mode: Alt+<key> behaves identically to Esc + <key>
    if (mod.alt && !mod.control && !mod.platform) {
      const k = vimKeyChar(e);
      if (k) {
        cx.stop_propagation();
        this.localSuggestions = [];
        this.localSuggestIdx = null;
        if (this.viMode === "insert") {
          this.viMode = "normal";
          this.viOp = null;
          const lc = this.input.includes("\n") ? cursorLineCol(this.input, this.cursor) : null;
          this.cursor = Math.max(lc ? lc.lineStart : 0, this.cursor - 1);
        }
        this.handleViNormal(k, e, cx);
        cx.notify();
        return;
      }
    }

    // 8. Normal mode dispatch
    if (this.viMode === "normal") {
      cx.stop_propagation();
      const k = vimKeyChar(e);
      this.handleViNormal(k, e, cx);
      cx.notify();
      return;
    }

    // 9. Insert mode: Tab / Shift+Tab fallback (if Tab reached onKey, Herdr dropped script keybindings e.g. on keys.json reload)
    if (ks === "tab") {
      cx.stop_propagation();
      this.bindKeys(cx);
      this.onTab(1, cx);
      return;
    }
    if (ks === "shift-tab") {
      cx.stop_propagation();
      this.bindKeys(cx);
      this.onTab(-1, cx);
      return;
    }

    // 10. Insert mode: Ghost-text accept (Ctrl+E / Right full, Ctrl+F / Ctrl+Right word),
    // multi-line Up/Down navigation + Up/Down/Ctrl+P/Ctrl+N history, Ctrl+_ undo
    if ((ks === "ctrl-e" || ks === "right") && this.acceptGhostFull(cx)) {
      cx.stop_propagation();
      return;
    }
    if ((ks === "ctrl-f" || ks === "ctrl-right") && this.acceptGhostWord(cx)) {
      cx.stop_propagation();
      return;
    }
    if (ks === "up") {
      cx.stop_propagation();
      if (this.input.includes("\n")) {
        const mv = moveCursorVert(this.input, this.cursor, -1);
        if (mv !== null) { this.cursor = mv; cx.notify(); return; }
      }
      this.stepHistory(1, cx);
      return;
    }
    if (ks === "down") {
      cx.stop_propagation();
      if (this.input.includes("\n")) {
        const mv = moveCursorVert(this.input, this.cursor, 1);
        if (mv !== null) { this.cursor = mv; cx.notify(); return; }
      }
      this.stepHistory(-1, cx);
      return;
    }
    if (ks === "ctrl-p") {
      cx.stop_propagation();
      this.stepHistory(1, cx);
      return;
    }
    if (ks === "ctrl-n") {
      cx.stop_propagation();
      this.stepHistory(-1, cx);
      return;
    }
    if (ks === "ctrl-_" || ks === "ctrl-/" || ks === "ctrl-shift--") {
      cx.stop_propagation();
      const prev = this.undoStack.pop();
      if (prev) {
        this.promptSelAnchor = null;
        this.promptDrag = null;
        this.input = prev.input;
        this.cursor = Math.min(prev.cursor, this.input.length);
        this.pendingComplete = null;
        this.localSuggestions = [];
        this.localSuggestIdx = null;
        cx.notify();
      }
      return;
    }

    // 10b. Insert mode: Shift+Arrow/Home/End selection + Backspace/Delete/Type over active prompt selection!
    if (mod.shift && !mod.control && !mod.alt && (e.key === "left" || e.key === "right" || e.key === "home" || e.key === "end")) {
      cx.stop_propagation();
      if (this.promptSelAnchor == null) this.promptSelAnchor = this.cursor;
      if (e.key === "left") this.cursor = Math.max(0, this.cursor - 1);
      else if (e.key === "right") this.cursor = Math.min(this.input.length, this.cursor + 1);
      else if (e.key === "home") this.cursor = 0;
      else if (e.key === "end") this.cursor = this.input.length;
      if (this.cursor === this.promptSelAnchor) this.promptSelAnchor = null;
      cx.notify();
      return;
    }

    const activeSel = this.promptSelRange();
    if (activeSel) {
      if (ks === "backspace" || ks === "delete") {
        cx.stop_propagation();
        this.deletePromptSel();
        this.pendingComplete = null;
        this.localSuggestions = [];
        this.localSuggestIdx = null;
        this.upIdx = -1;
        cx.notify();
        return;
      }
      if (!mod.control && !mod.alt && (e.key === "left" || e.key === "right" || e.key === "home" || e.key === "end")) {
        cx.stop_propagation();
        this.cursor = e.key === "left" ? activeSel[0] : e.key === "right" ? activeSel[1] : e.key === "home" ? 0 : this.input.length;
        this.promptSelAnchor = null;
        cx.notify();
        return;
      }
      const typedCh = (typeof e.key_char === "string" && e.key_char.length > 0 && !mod.control && !mod.alt && !mod.platform && !/[\x00-\x1f\x7f]/.test(e.key_char))
        ? e.key_char
        : (ks === "space" ? " " : null);
      if (typedCh) {
        cx.stop_propagation();
        this.deletePromptSel();
        this.input = this.input.slice(0, this.cursor) + typedCh + this.input.slice(this.cursor);
        this.cursor += typedCh.length;
        this.pendingComplete = null;
        this.localSuggestions = [];
        this.localSuggestIdx = null;
        this.upIdx = -1;
        cx.notify();
        return;
      }
      if (ks === "ctrl-v" || ks === "ctrl-shift-v" || ks === "shift-insert") {
        cx.stop_propagation();
        const raw = String(cx.read_from_clipboard?.() ?? "");
        const pasted = raw.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
        this.pushUndo();
        this.input = this.input.slice(0, activeSel[0]) + pasted + this.input.slice(activeSel[1]);
        this.cursor = activeSel[0] + pasted.length;
        this.promptSelAnchor = null;
        this.pendingComplete = null;
        this.localSuggestions = [];
        this.localSuggestIdx = null;
        this.upIdx = -1;
        cx.notify();
        return;
      }
      this.promptSelAnchor = null;
    }

    // 11. Insert mode: line editing (multi-line aware)
    const got = editLine(this.input, this.cursor, e, () => cx.read_from_clipboard?.(), s => { this.viReg = s; }, () => this.viReg, true);
    if (!got) return;
    cx.stop_propagation();
    const changed = got.value !== this.input;
    if (changed) this.pushUndo();
    this.input = got.value;
    this.cursor = got.at;
    if (changed) {
      this.pendingComplete = null;
      this.localSuggestions = [];
      this.localSuggestIdx = null;
      this.upIdx = -1;
    }
    cx.notify();
  },

  // ---- LMB Drag-to-Highlight (Prompt & Output Blocks) -----------------------

  promptSelRange() {
    if (this.promptSelAnchor == null) return null;
    const a = Math.max(0, Math.min(this.input.length, this.promptSelAnchor));
    const b = Math.max(0, Math.min(this.input.length, this.cursor));
    return a === b ? null : [Math.min(a, b), Math.max(a, b)];
  },

  deletePromptSel() {
    const sel = this.promptSelRange();
    if (!sel) return false;
    this.pushUndo();
    this.input = this.input.slice(0, sel[0]) + this.input.slice(sel[1]);
    this.cursor = sel[0];
    this.promptSelAnchor = null;
    return true;
  },

  promptIdxFromPt(winX, winY, d) {
    const relX = Math.max(0, winX - d.textLeft);
    const relY = Math.max(0, winY - d.textTop);
    const maxVis = Math.max(0, d.lines.length - 1 - d.scrollLine);
    const visRow = Math.max(0, Math.min(maxVis, Math.floor(relY / Math.max(1, d.lineH))));
    const li = Math.max(0, Math.min(d.lines.length - 1, d.scrollLine + visRow));
    const col = Math.max(0, Math.min(d.lines[li].length, Math.round(relX / Math.max(1, d.charW))));
    return d.offsets[li] + col;
  },

  startPromptDrag(e, rowIdx, gutterW, pLineH, lines, m, cx) {
    const z = uiZoom();
    const wx = Number(e?.position?.x ?? 0) / z;
    const wy = Number(e?.position?.y ?? 0) / z;
    const lx = Number(e?.local_position?.x ?? 0) / z;
    const ly = Number(e?.local_position?.y ?? 0) / z;
    const charW = m.fs * 0.602;
    const offsets = [];
    let acc = 0;
    for (let i = 0; i < lines.length; i++) {
      offsets.push(acc);
      acc += lines[i].length + 1;
    }
    const textLeft = wx - lx + gutterW;
    const textTop = wy - ly - rowIdx * pLineH;
    const d = { textLeft, textTop, charW, lineH: pLineH, scrollLine: this.promptScrollLine, lines, offsets, moved: false };
    const idx = this.promptIdxFromPt(wx, wy, d);

    this.outSel = null;
    this.focusedBlockId = null;
    this.blockVisual = null;
    this.viMode = "insert";
    this.viOp = null;

    const now = Date.now();
    if (now - this._lastPromptClickAt < 360 && Math.abs(idx - this._lastPromptClickIdx) <= 1 && this.input.length > 0) {
      this._lastPromptClickAt = 0;
      const [ws, we] = viWordBounds(this.input, Math.min(idx, this.input.length - 1), false);
      this.promptSelAnchor = ws;
      this.cursor = we;
      this.promptDrag = null;
      this.focusSelf(cx);
      cx.notify();
      return;
    }
    this._lastPromptClickAt = now;
    this._lastPromptClickIdx = idx;

    if (e?.modifiers?.shift) {
      if (this.promptSelAnchor == null) this.promptSelAnchor = this.cursor;
      this.cursor = idx;
      this.promptDrag = d;
    } else {
      this.promptSelAnchor = idx;
      this.cursor = idx;
      this.promptDrag = d;
    }
    this.focusSelf(cx);
    cx.notify();
  },

  onPromptDragMove(e, cx) {
    const d = this.promptDrag;
    if (!d) return;
    if (e?.pressed_button !== "left") {
      this.endPromptDrag(cx);
      return;
    }
    const z = uiZoom();
    const wx = Number(e?.position?.x ?? 0) / z;
    const wy = Number(e?.position?.y ?? 0) / z;
    const idx = this.promptIdxFromPt(wx, wy, d);
    if (idx !== this.cursor) {
      d.moved = true;
      this.cursor = idx;
      cx.notify();
    }
  },

  endPromptDrag(cx) {
    if (!this.promptDrag) return;
    this.promptDrag = null;
    if (this.promptSelAnchor === this.cursor) this.promptSelAnchor = null;
    cx.notify();
  },

  filesDragState() {
    if (this.lastMode !== "blocks") return null;
    const d = shared(FILES_DRAG_KEY);
    if (d && Array.isArray(d.paths) && d.paths.length && Date.now() - (Number(d.at) || 0) <= 30000) {
      return { ...d, _key: FILES_DRAG_KEY };
    }
    const md = shared(MATRIX_DRAG_KEY);
    if (md && md.source !== "comet-block" && typeof md.path === "string" && md.path && Date.now() - (Number(md.at) || 0) <= 30000) {
      return { paths: [md.path], at: md.at, fromX: md.fromX, fromY: md.fromY, _key: MATRIX_DRAG_KEY };
    }
    return null;
  },

  onFilesDragMove(e, cx) {
    const d = this.filesDragState();
    if (!d) {
      if (this.fileDragOver) { this.fileDragOver = false; cx.notify(); }
      return;
    }
    if (e?.pressed_button !== "left") {
      try { setShared(d._key || FILES_DRAG_KEY, null); } catch (_) {}
      if (this.fileDragOver) { this.fileDragOver = false; cx.notify(); }
      return;
    }
    const px = Number(e?.position?.x ?? 0), py = Number(e?.position?.y ?? 0);
    const dx = px - (Number(d.fromX) || 0), dy = py - (Number(d.fromY) || 0);
    const moved = dx * dx + dy * dy >= 16;
    const l = e?.local_position, b = e?.bounds;
    const over = Boolean(moved && l && b && l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height);
    if (over !== this.fileDragOver) {
      this.fileDragOver = over;
      cx.notify();
    }
  },

  onFilesDragUp(e, cx) {
    const d = this.filesDragState();
    const wasOver = this.fileDragOver;
    this.fileDragOver = false;
    if (!d) {
      if (wasOver) cx.notify();
      return;
    }
    const px = Number(e?.position?.x ?? 0), py = Number(e?.position?.y ?? 0);
    const dx = px - (Number(d.fromX) || 0), dy = py - (Number(d.fromY) || 0);
    const moved = dx * dx + dy * dy >= 16;
    const l = e?.local_position, b = e?.bounds;
    const hasCoords = Boolean(l && b && Number.isFinite(l.x) && Number.isFinite(l.y) && Number.isFinite(b.width) && Number.isFinite(b.height));
    const inside = hasCoords && l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height;
    if (hasCoords ? (moved && inside) : wasOver) {
      try { setShared(d._key || FILES_DRAG_KEY, null); } catch (_) {}
      this.insertDroppedPaths(d.paths, cx);
    } else if (wasOver) {
      cx.notify();
    }
  },

  flashDropNotice(text, cx) {
    const until = Date.now() + 2500;
    this.dropNotice = { text, until };
    cx?.notify?.();
    cx?.timer?.after?.(2550, c => {
      if (this.alive && this.dropNotice && this.dropNotice.until === until) {
        this.dropNotice = null;
        c.notify();
      }
    });
  },

  insertDroppedPaths(paths, cx) {
    if (!this.alive || this.lastMode !== "blocks") return;
    const { accepted, refused, refusedControl } = sanitizeDroppedPaths(paths);
    const reason = refusedControl === refused ? "control characters" : (refusedControl > 0 ? "control characters or invalid length" : "invalid path");
    if (!accepted.length) {
      if (refused > 0) this.flashDropNotice(`refused dropped path (${reason})`, cx);
      return;
    }
    const key = accepted.join("\0");
    const now = Date.now();
    if (key === this._lastDropKey && now - this._lastDropAt < 150) return;
    this._lastDropKey = key;
    this._lastDropAt = now;
    if (this.focusedBlockId != null) this.exitBlockMode(cx);
    this.promptSelAnchor = null;
    this.promptDrag = null;
    this.histOpen = false;
    this.filesOpen = false;
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.pushUndo();
    const insPos = this.viMode === "normal" && this.input.length > 0
      ? Math.min(this.input.length, this.cursor + 1)
      : this.cursor;
    const lead = (insPos > 0 && !/\s/.test(this.input[insPos - 1])) ? " " : "";
    const quoted = accepted.map(p => shellQuotePathLiteral(p)).join(" ");
    const ins = lead + quoted + " ";
    this.input = this.input.slice(0, insPos) + ins + this.input.slice(insPos);
    this.cursor = insPos + ins.length;
    this.viMode = "insert";
    this.viOp = null;
    this.upIdx = -1;
    if (refused > 0) {
      this.flashDropNotice(`ignored ${refused} dropped path${refused === 1 ? "" : "s"} (${reason})`, cx);
    }
    this.focusSelf(cx);
  },
};
