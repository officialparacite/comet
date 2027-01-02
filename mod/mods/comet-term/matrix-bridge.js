// Matrix patcher open/done handoff, container stage tracking, and block-to-Files drag staging.
import { shared, setShared, run, exec, home, focused } from "herdr";
import { MATRIX_OPEN_KEY, MATRIX_DRAG_KEY, MATRIX_TERM_BLOCKS_KEY, coreBin } from "./theme.js";
import { blockHasEditedStage, blockFullCmd } from "./helpers.js";

export const matrixBridgeMethods = {
  notifyMatrixSyncVisibility() {
    // Signal Matrix via strictly monotonic shared state (never `run("matrix.ipc:...")`,
    // which Herdr rejects with an error toast while `ram-matrix` is hidden or mounting).
    try {
      const prev = Number(shared("matrix.vis.sync") || 0);
      setShared("matrix.vis.sync", Math.max(Date.now(), prev + 1));
    } catch (_) {}
  },

  pruneMatrixStages(tid, bid = null, minStage = 0) {
    if (!this.matrixStages || !tid) return;
    const prefix = bid == null ? `${tid}:` : `${tid}:${bid}:`;
    for (const k of Array.from(this.matrixStages.keys())) {
      if (!k.startsWith(prefix)) continue;
      if (bid == null || minStage <= 0) {
        this.matrixStages.delete(k);
      } else {
        const stNum = Number(k.slice(prefix.length));
        if (Number.isFinite(stNum) && stNum >= minStage) this.matrixStages.delete(k);
      }
    }
  },

  openBlockInMatrix(b, cx) {
    if (!b || !cx?.spawn) return;
    const tgt = this.currentTarget();
    const tid = tgt.terminal || this.lastTerm;
    const tab = tgt.tab || focused()?.tab || "";
    const cwd = this.frame?.cwd || tgt.cwd || home() || ".";
    const curStage = Number(b.pipe_stage || 0);
    const stageKey = `${tid || ""}:${b.id}:${curStage}`;
    const existingStage = this.matrixStages?.get(stageKey) || null;
    const cmd = blockFullCmd(b);
    const editedStage = blockHasEditedStage(b);
    this.publishTerminalBlocks(this.frame, tgt);
    this.flashBlock(b.id, "opening in Matrix...", cx);
    cx.spawn(async c => {
      if (existingStage) {
        const baseSt = existingStage.baseStage ?? Math.max(0, curStage - 1);
        let freshSpool = existingStage.baseSpoolPath || null;
        if (tid) {
          try {
            const res = await exec(coreBin(), ["block-snapshot", "--terminal", tid, "--id", String(b.id), "--stage", String(baseSt)], { timeout: 3000 });
            if (res?.code === 0 && res.stdout?.trim()) {
              const ans = JSON.parse(res.stdout.trim());
              if (ans?.kind === "block_snapshot" && ans.path) {
                freshSpool = ans.path;
                existingStage.baseSpoolPath = ans.path;
              }
            }
          } catch (_) {}
        }
        if (!this.alive) return;
        try {
          setShared(MATRIX_OPEN_KEY, {
            tab,
            terminal: tid || "",
            blockId: b.id,
            mode: "container",
            sessionId: existingStage.sessionId,
            cmd: existingStage.baseCmd || cmd,
            cwd,
            spoolPath: freshSpool,
            stage: baseSt,
            editStage: curStage,
            baseStage: baseSt,
            exitCode: b.exit_code ?? 0,
            totalLines: b.total_lines ?? 0,
            editedStage,
            startCollapsed: false,
            resume: true,
            at: Date.now(),
          });
        } catch (_) {}
        this.checkTarget(c);
        try { run("matrix.focus", {}); } catch (_) {}
        return;
      }

      let spoolPath = null;
      if (tid) {
        try {
          const res = await exec(coreBin(), ["block-snapshot", "--terminal", tid, "--id", String(b.id), "--stage", String(curStage)], { timeout: 3000 });
          if (res?.code === 0 && res.stdout?.trim()) {
            const ans = JSON.parse(res.stdout.trim());
            if (ans?.kind === "block_snapshot" && ans.path) spoolPath = ans.path;
          }
        } catch (_) {}
      }
      if (!this.alive) return;
      const sid = `cnt-${tid || "t"}-${b.id}-s${curStage}`;
      try {
        setShared(MATRIX_OPEN_KEY, {
          tab,
          terminal: tid || "",
          blockId: b.id,
          mode: "container",
          sessionId: sid,
          cmd,
          cwd,
          spoolPath,
          stage: curStage,
          editStage: null,
          baseStage: curStage,
          exitCode: b.exit_code ?? 0,
          totalLines: b.total_lines ?? 0,
          editedStage,
          startCollapsed: false,
          resume: false,
          at: Date.now(),
        });
      } catch (_) {}
      this.checkTarget(c);
      try { run("matrix.focus", {}); } catch (_) {}
    });
  },

  publishTerminalBlocks(frame, tgt) {
    if (this.standalone || !frame) return;
    const raw = (frame.blocks ?? []).filter(b => !b.running && String(b.cmd || "").trim());
    const recent = raw.slice(-16);
    const tid = tgt?.terminal || this.lastTerm || "";
    const tab = tgt?.tab || focused()?.tab || "";
    const cwd = frame.cwd || tgt?.cwd || home() || ".";
    const items = recent.map(b => ({
      id: b.id,
      cmd: blockFullCmd(b),
      cwd: b.cwd || cwd,
      exit_code: b.exit_code ?? 0,
      total_lines: b.total_lines ?? (b.body?.lines?.length || 0),
      total_bytes: b.total_bytes ?? 0,
      spool_path: b.spool_path || null,
      stage: Number(b.pipe_stage || 0),
      terminal: tid,
    }));
    const sig = `${tid}:${tab}:${items.map(x => `${x.id}:${x.stage}:${x.cmd.length}:${x.total_lines}`).join(",")}`;
    if (sig === this.lastBlocksSig) return;
    this.lastBlocksSig = sig;
    try {
      setShared(MATRIX_TERM_BLOCKS_KEY, { terminal: tid, tab, cwd, blocks: items, at: Date.now() });
    } catch (_) {}
  },

  startBlockDrag(b, e, cx) {
    if (!b || b.running) return;
    const px = Number(e?.position?.x ?? 0), py = Number(e?.position?.y ?? 0);
    const cmd = blockFullCmd(b);
    const firstWord = (cmd.trim().split(/\s+/)[0] || "block").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 18) || "block";
    const name = `${firstWord}-${b.id}.sh`;
    this.blockDrag = { b, cmd, name, startX: px, startY: py, moved: false, staging: false, path: null };
    cx.notify();
  },

  onBlockDragMove(e, cx) {
    const d = this.blockDrag;
    if (!d) return;
    if (e?.pressed_button !== "left") {
      this.endBlockDrag(e, cx, true);
      return;
    }
    const px = Number(e?.position?.x ?? 0), py = Number(e?.position?.y ?? 0);
    if (!d.moved && Math.hypot(px - d.startX, py - d.startY) >= 6) {
      d.moved = true;
      if (!d.staging) {
        d.staging = true;
        const safeName = d.name;
        const body = `#!/usr/bin/env bash\n${d.cmd.trim()}\n`;
        const fromX = d.startX, fromY = d.startY, bid = d.b.id;
        cx.spawn(async c => {
          const sh = 'dir="${XDG_RUNTIME_DIR:+$XDG_RUNTIME_DIR/comet-shell}"; dir="${dir:-/tmp/comet-shell-$(id -u)}"; mkdir -p "$dir" && chmod 0700 "$dir"; umask 077; out="$dir/drag-block-$1.sh"; printf "%s" "$2" > "$out" && chmod 0700 "$out" && printf "%s" "$out"';
          const r = await exec("bash", ["-c", sh, "_", String(bid), body], { timeout: 2500 });
          if (!this.alive || !this.blockDrag || this.blockDrag.b.id !== bid) return;
          if (r?.code === 0 && r.stdout?.trim()) {
            const path = r.stdout.trim();
            this.blockDrag.path = path;
            try {
              setShared(MATRIX_DRAG_KEY, {
                path,
                name: safeName,
                at: Date.now(),
                fromX,
                fromY,
                source: "comet-block",
              });
            } catch (_) {}
            c.notify();
          }
        });
      }
      cx.notify();
    }
  },

  endBlockDrag(_e, cx, cancelled = false) {
    const d = this.blockDrag;
    if (!d) return;
    this.blockDrag = null;
    if (!d.moved && !cancelled) {
      this.openBlockInMatrix(d.b, cx);
    } else {
      const at = shared(MATRIX_DRAG_KEY)?.at;
      if (at && shared(MATRIX_DRAG_KEY)?.source === "comet-block") {
        cx.timer?.after?.(80, () => {
          if (shared(MATRIX_DRAG_KEY)?.at === at) {
            try { setShared(MATRIX_DRAG_KEY, null); } catch (_) {}
          }
        });
      }
    }
    cx.notify();
  },

  applyMatrixDone(msg, cx, cxRun = null) {
    if (!this.alive || !msg) return;
    if (msg.tab) {
      try { run("tab.select", { id: msg.tab }); } catch (_) {}
    }
    const bash = String(msg.bash ?? "").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
    const tgt = this.currentTarget();
    this.lastMatrixOpen = false;
    if (tgt.terminal) this.syncLayout(tgt, this.frame, cx);
    this.syncHintBar();

    // Container mode: push (or atomically replace when re-editing) an H/L pipe stage right onto the origin Container!
    if (msg.mode === "container" && msg.blockId != null) {
      const tid = msg.terminal || tgt.terminal || this.lastTerm || "";
      const bid = Number(msg.blockId);
      if (bash && tid && Number.isFinite(bid)) {
        if (this.lastTerm === tid) {
          this.focusedBlockId = bid;
          this.flashBlock(bid, "applying Matrix stage...", cx);
        }
        const runner = cxRun || cx;
        if (runner?.spawn) {
          runner.spawn(async c => {
            try {
              const args = ["block-pipe", "--terminal", tid, "--id", String(bid), "--cmd", bash];
              if (msg.editStage != null && Number(msg.editStage) > 0) {
                args.push("--replace-stage", String(Number(msg.editStage)));
              } else if (msg.baseStage != null && Number.isFinite(Number(msg.baseStage))) {
                args.push("--expected-stage", String(Number(msg.baseStage)));
              }
              const res = await exec(coreBin(), args, { timeout: 12000 });
              if (!this.alive) return;
              const ans = res?.stdout?.trim() ? (() => { try { return JSON.parse(res.stdout.trim()); } catch (_) { return null; } })() : null;
              if (res?.code === 0 && ans?.kind === "pipe_stage") {
                const newStage = Number(ans.stage || 1);
                const totalStages = Number(ans.total || newStage);
                if (this.matrixStages) {
                  this.pruneMatrixStages(tid, bid, newStage);
                  if (this.matrixStages.size >= 64) {
                    const first = this.matrixStages.keys().next().value;
                    if (first !== undefined) this.matrixStages.delete(first);
                  }
                  this.matrixStages.set(`${tid}:${bid}:${newStage}`, {
                    sessionId: msg.sessionId || `cnt-${tid}-${bid}-s${msg.baseStage ?? 0}`,
                    baseSpoolPath: msg.baseSpoolPath || "",
                    baseCmd: msg.baseCmd || "",
                    baseStage: msg.baseStage ?? 0,
                  });
                }
                if (this.lastTerm === tid) {
                  this.bstate.onStageChanged(bid);
                  this.focusedBlockId = bid;
                  this.blockVisual = null;
                  this.nudge();
                  this.flashBlock(bid, `stage ${newStage}/${totalStages} · H/L`, c);
                  this.focusSelf(c);
                } else {
                  // Clear stale saved view snapshot for `bid` on origin tab and focus when user switches back
                  const dv = this.drafts[tid]?.view;
                  if (dv) {
                    if (Array.isArray(dv.diffs)) {
                      dv.diffs = dv.diffs.filter(x => Number(x) !== bid);
                      if (!dv.diffs.length) delete dv.diffs;
                    }
                    if (dv.filters && Object.prototype.hasOwnProperty.call(dv.filters, bid)) {
                      delete dv.filters[bid];
                      if (!Object.keys(dv.filters).length) delete dv.filters;
                    }
                    if (dv.cursors && Object.prototype.hasOwnProperty.call(dv.cursors, bid)) {
                      delete dv.cursors[bid];
                      if (!Object.keys(dv.cursors).length) delete dv.cursors;
                    }
                    dv.focusedBlockId = bid;
                  }
                  this.pendingFocusBlock = { tid, bid, jumpBottom: true };
                }
              } else if (this.lastTerm === tid) {
                this.flashBlock(bid, ans?.message || res?.stderr?.trim() || "stage failed", c);
                this.focusSelf(c);
              }
            } catch (err) {
              if (this.alive && this.lastTerm === tid) {
                this.flashBlock(bid, String(err?.message || "stage failed"), c);
                this.focusSelf(c);
              }
            }
            c.notify();
          });
        }
      }
      if (this.lastTerm === tid) this.focusSelf(cx);
      cx?.notify?.();
      return;
    }

    const originTid = msg.terminal || tgt.terminal || this.lastTerm || "";
    const curTid = tgt.terminal || this.lastTerm || "";
    if (originTid && curTid && originTid !== curTid) {
      // Tab selection hasn't settled onto originTid yet — store into originTid's draft so we never overwrite another tab's prompt
      const prevView = this.drafts[originTid]?.view;
      if (bash) {
        this.drafts[originTid] = { input: bash, cursor: bash.length, ...(prevView ? { view: prevView } : {}) };
      }
      if (msg.runNow && bash) {
        exec(coreBin(), ["exec", "--terminal", originTid, "--text", bash], { timeout: 3000 })
          .then(() => this.nudge())
          .catch(() => {});
      }
      cx?.notify?.();
      return;
    }

    if (bash) {
      this.pushUndo();
      this.input = bash;
      this.cursor = bash.length;
      this.pendingComplete = null;
      this.viMode = "insert";
      this.viOp = null;
      this.localSuggestions = [];
      this.localSuggestIdx = null;
      this.suggestLinePrefix = "";
      this.suggestTail = "";
      this.upIdx = -1;
    }
    this.focusedBlockId = null;
    this.blockVisual = null;
    this.focusSelf(cx);
    cx?.timer?.after?.(45, c2 => {
      if (this.alive && this.lastMode === "blocks" && !this.lastMatrixOpen && !shared(MATRIX_OPEN_KEY) && !shared("matrix.nvim.state") && !shared("matrix.runpty.state") && !this.isNavigating() && !this.sidebarHasFocus()) {
        this.focusSelf(c2);
      }
    });
    if (msg.runNow && bash) {
      this.runCommand(bash, cxRun || cx);
    }
    cx?.notify?.();
  },

  openScratchInMatrix(cx) {
    const tgt = this.currentTarget();
    const tab = tgt.tab || focused()?.tab || "";
    const cwd = this.frame?.cwd || tgt.cwd || home() || ".";
    this.publishTerminalBlocks(this.frame, tgt);
    try {
      setShared(MATRIX_OPEN_KEY, {
        tab,
        terminal: tgt.terminal || this.lastTerm || "",
        blockId: null,
        mode: "scratch",
        cmd: this.input.trim() || null,
        cwd,
        spoolPath: null,
        editedStage: false,
        startCollapsed: false,
        at: Date.now(),
      });
    } catch (_) {}
    this.checkTarget(cx);
    try { run("matrix.focus", {}); } catch (_) {}
  },
};
