// GPUI block cards, ANSI output viewport, pickers, suggestions, prompt bar, and agent HUD renderers.
import { div, svg, PathBuilder } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { BG, HEADER_BG, HEADER_LINE, CARD_BG, TILE_BG, RAISED, FRAME_STROKE, GRID_COLOR, STAR_COLOR, FG, MUTED, DIM, WHITE, AMBER, CYAN, GREEN, RED, SENS_BG, SENS_TEXT, VIOLET, SKY, PINK, ICON, BLOCK_PAD_L, BLOCK_PAD_R, GRID_PITCH, SUGGEST_MAX_ROWS, HIST_MAX_ROWS, MAX_PROMPT_LINES, col, alpha, mix, cachedPath, shortCwd, absPath, uiZoom, pill, iconBtn, formatBytes } from "./theme.js";
import { cursorLineCol, promptLineH, promptBoxHeight, suggestColsFor, suggestPanelHeight, historyPanelHeight } from "./helpers.js";

export const blockRenderMethods = {
  renderAnsiSpansWithSel(spans, m, selCols) {
    const out = [];
    let pos = 0;
    for (let k = 0; k < spans.length; k++) {
      const sp = spans[k];
      const txt = sp.text || "";
      const len = txt.length;
      const end = pos + len;
      if (!selCols || end <= selCols[0] || pos >= selCols[1]) {
        out.push(
          div().flex_none().text_size(m.bodyFs).font_weight(sp.bold ? 700 : 400)
            .text_color(sp.fg ? col(sp.fg) : (sp.dim ? DIM : FG))
            .child(txt)
        );
      } else {
        const s0 = Math.max(0, selCols[0] - pos);
        const s1 = Math.min(len, selCols[1] - pos);
        const baseCol = sp.fg ? col(sp.fg) : (sp.dim ? DIM : FG);
        if (s0 > 0) {
          out.push(div().flex_none().text_size(m.bodyFs).font_weight(sp.bold ? 700 : 400).text_color(baseCol).child(txt.slice(0, s0)));
        }
        if (s1 > s0) {
          out.push(
            div().flex_none().rounded(2).bg(alpha(CYAN, 0.36))
              .text_size(m.bodyFs).font_weight(sp.bold ? 700 : 500).text_color(WHITE)
              .child(txt.slice(s0, s1))
          );
        }
        if (s1 < len) {
          out.push(div().flex_none().text_size(m.bodyFs).font_weight(sp.bold ? 700 : 400).text_color(baseCol).child(txt.slice(s1)));
        }
      }
      pos = end;
    }
    return out;
  },

  dotGrid(w, h) {
    const rw = Math.max(64, Math.ceil(w / 32) * 32);
    const rh = Math.max(64, Math.ceil(h / 32) * 32);
    const d = 2.2, p = GRID_PITCH;
    const gridPath = cachedPath(`g:${rw}x${rh}`, () => {
      const span = Math.max(1, Math.ceil((rw + p) / p)) * p;
      let pb = PathBuilder.stroke(d).dash_array([d, p - d]);
      for (let y = 13; y < rh; y += p) {
        pb = pb.move_to(13 - d / 2, y).line_to(13 - d / 2 + span, y);
      }
      return pb.build();
    });
    const out = [
      window.paint_path(gridPath, GRID_COLOR).absolute().left(0).top(0).w(w).h(h),
    ];
    for (let layer = 0; layer < 2; layer++) {
      const starPath = cachedPath(`s${layer}:${rw}x${rh}`, () => {
        let pb = PathBuilder.stroke(2.4);
        let idx = 0;
        for (let y = 13 + layer * p; y < rh; y += p * 2) {
          for (let x = 13 + ((y * 7 + layer * 11) % 5) * p; x < rw; x += p * 5) {
            if (((idx + layer) % 3) === 0) {
              pb = pb.move_to(x - 1.2, y).line_to(x + 1.2, y);
            }
            idx++;
          }
        }
        return pb.build();
      });
      if (starPath) {
        out.push(
          div().id(`ct-stars-${layer}`).absolute().left(0).top(0).w(w).h(h)
            .loop("opacity", { from: layer === 0 ? 0.08 : 0.44, to: layer === 0 ? 0.44 : 0.08, period: layer === 0 ? 3400 : 4600, easing: "ease-in-out" })
            .child(window.paint_path(starPath, STAR_COLOR).absolute().left(0).top(0).w(w).h(h))
        );
      }
    }
    return out;
  },

  renderAnsi(b, m, innerScroll, viewH, hasInnerSb, visInfo, isFocused, c, cx) {
    const count = visInfo.count;
    const rawCount = visInfo.total;
    if (!count) {
      const emptyMsg = b.running
        ? "running..."
        : visInfo.loading
          ? (visInfo.isDiff ? "computing diff..." : "searching full output...")
          : visInfo.isDiff
            ? (visInfo.error ? `diff error: ${visInfo.error}` : "(no differences from previous stage)")
            : (rawCount > 0 && (this.bstate.getFilter(b.id) || this.filterEdit?.blockId === b.id))
              ? `no lines match /${this.filterEdit?.blockId === b.id ? this.filterEdit.query : this.bstate.getFilter(b.id)}/`
              : "(no output)";
      return [
        h_flex().w_full().h(m.rowH + 4).px(10).items_center().rounded(6).bg(BG).border(1).border_color(HEADER_LINE)
          .child(div().text_size(m.bodyFs).text_color(DIM).child(emptyMsg))
      ];
    }
    const step = m.lineH + 2;
    const pad = 8;
    const rightPad = hasInnerSb ? 18 : pad;
    const first = Math.max(0, Math.floor((innerScroll - pad) / step) - 1);
    const last = Math.min(count, Math.ceil((innerScroll + viewH) / step) + 1);
    if (visInfo.virtual && first < visInfo.tailStart) {
      this.ensureWindowFor(b, first, last, cx, isFocused);
    }
    const cur = isFocused
      ? Math.max(0, Math.min(count - 1, this.bstate.getCursor(b.id) ?? (count - 1)))
      : -1;
    const visSel = (isFocused && this.blockVisual && this.blockVisual.blockId === b.id)
      ? [Math.min(this.blockVisual.anchor, cur), Math.max(this.blockVisual.anchor, cur)]
      : null;
    const marks = this.bstate.getMarks(b.id);
    const outBnd = (this.outSel && this.outSel.blockId === b.id && this.outSel.moved)
      ? this.outSelBounds()
      : null;

    const els = [];
    for (let i = first; i < last; i++) {
      const entry = visInfo.get(i);
      const line = entry?.line ?? null;
      const origIdx = entry?.origIdx ?? i;
      const isCur = isFocused && i === cur;
      const isVis = Boolean(visSel && i >= visSel[0] && i <= visSel[1]);
      const isMark = Boolean(marks && marks.has(origIdx));
      let diffBg = null;
      if (visInfo.isDiff && line) {
        const firstCh = line.spans?.[0]?.text?.[0];
        if (firstCh === "+") diffBg = alpha(GREEN, 0.08);
        else if (firstCh === "-") diffBg = alpha(RED, 0.09);
      }
      const rowBg = isCur
        ? alpha(c, 0.22)
        : (isVis || isMark)
          ? alpha(AMBER, 0.16)
          : diffBg;
      const barCol = isCur ? c : ((isVis || isMark) ? AMBER : null);
      let selCols = null;
      if (outBnd && i >= outBnd.r0 && i <= outBnd.r1) {
        const lo = i === outBnd.r0 ? outBnd.c0 : 0;
        const hi = i === outBnd.r1 ? outBnd.c1 : 999999;
        if (hi > lo) selCols = [lo, hi];
      }
      els.push(
        h_flex().id(`ct-al-${b.id}-${i}`).absolute().left(pad - 4).right(rightPad - 4).top(pad + i * step - innerScroll)
          .h(m.lineH + 2).px(4).rounded(3).whitespace_nowrap().overflow_hidden().items_center().cursor_text()
          .when(Boolean(rowBg), el => el.bg(rowBg))
          .when(!rowBg, el => el.hover(st => st.bg(alpha(WHITE, 0.04))))
          .on_mouse_down("left", (e, cx) => {
            cx.stop_propagation();
            if (e?.modifiers?.shift && this.focusedBlockId === b.id) return;
            this.startOutSel(e, b, i, step, count, m, cx);
          })
          .on_click((e, cx) => {
            cx.stop_propagation();
            if (this.outSel?.moved) return;
            this.outSel = null;
            if (e?.modifiers?.shift && this.focusedBlockId === b.id) {
              const prev = Math.max(0, Math.min(count - 1, this.bstate.getCursor(b.id) ?? i));
              this.blockVisual = { blockId: b.id, anchor: prev };
              this.bstate.setCursor(b.id, i);
              this.ensureLineVisible(b.id, cx);
              this.focusSelf(cx);
              return;
            }
            this.enterBlockMode(b.id, cx, i);
          })
          .when(Boolean(barCol), el => el.child(div().absolute().left(0).top(1).bottom(1).w(2.5).rounded(1).bg(barCol)))
          .when(!line, el => el.child(div().flex_none().text_size(m.bodyFs).text_color(DIM).child("...")))
          .when(Boolean(line), el => el.children(this.renderAnsiSpansWithSel(line.spans ?? [], m, selCols)))
      );
    }
    return els;
  },

  renderRefusals(b, m) {
    if (!b.refused?.length) return null;
    return v_flex().w_full().gap(4).flex_none().children(b.refused.map((r, i) =>
      h_flex().id(`ct-ref-${b.id}-${i}`).h(m.rowH + 4).px(10).gap(8).rounded(6).items_center().overflow_hidden()
        .bg(SENS_BG).border(1).border_color(alpha(RED, 0.8))
        .child(svg(ICON.alert).flex_none().size(Math.round(m.bodyFs)).text_color(RED))
        .child(pill(`ct-err-${b.id}-${i}`, r.code, RED, m))
        .child(div().flex_1().min_w(0).truncate().text_size(m.bodyFs).font_weight(600).text_color(SENS_TEXT).child(r.path))
        .child(div().flex_none().text_size(m.metaFs).text_color(alpha(RED, 0.85)).child("refused by kernel"))
    ));
  },

  renderBlock(it, m, cx) {
    const b = it.b;
    const c = col(b.accent);
    const isFocused = this.focusedBlockId === b.id;
    const visInfo = it.visInfo ?? this.blockVisibleLines(b);
    const isFiltering = Boolean(this.filterEdit && this.filterEdit.blockId === b.id);
    const activeFilter = isFiltering ? this.filterEdit.query : this.bstate.getFilter(b.id);
    const hasFilterBar = isFiltering || Boolean(activeFilter);
    const isPiping = Boolean(this.pipeEdit && this.pipeEdit.blockId === b.id);
    const pipeStage = Number(b.pipe_stage || 0);
    const pipeTotal = Number(b.pipe_total || 0);
    const hasPipeBar = isPiping || pipeTotal > 0;

    const maxInner = Math.max(0, it.contentH - it.bodyH);
    // Default to tail-follow (0 = pinned to bottom/last line); >0 = scrolled up by N px
    const fromBottom = Math.max(0, Math.min(maxInner, this.bstate.getScroll(b.id)));
    this.bstate.setScroll(b.id, fromBottom);
    const innerScroll = Math.max(0, maxInner - fromBottom);

    const exitLabel = b.running ? "running" : String(b.exit_code ?? 0);
    const exitColor = b.running ? c : ((b.exit_code === 0 || b.exit_code == null) ? GREEN : RED);
    const bodyKids = this.renderAnsi(b, m, innerScroll, it.bodyH, maxInner > 0, visInfo, isFocused, c, cx);
    const markCount = this.bstate.getMarks(b.id)?.size || 0;
    const isVisual = Boolean(isFocused && this.blockVisual && this.blockVisual.blockId === b.id);
    const flash = (this.blockFlash && this.blockFlash.blockId === b.id && Date.now() < this.blockFlash.until)
      ? this.blockFlash.text
      : null;

    let innerSb = null;
    if (maxInner > 0) {
      const sbKey = String(b.id);
      const isDragging = this.sbDrag?.kind === "inner" && this.sbDrag.blockId === b.id;
      const sbActive = isDragging || this.hoveredSb === sbKey;
      const trackTop = 4;
      const trackH = Math.max(24, it.bodyH - 8);
      const thumbH = Math.max(22, Math.round((it.bodyH / Math.max(it.bodyH, it.contentH)) * trackH));
      const travel = Math.max(1, trackH - thumbH);
      const thumbTop = Math.round((innerScroll / maxInner) * travel);
      const barW = sbActive ? 9 : 4;
      const barRight = sbActive ? 2 : 3;
      const thumbCol = isDragging ? mix(c, WHITE, 0.35) : (sbActive ? alpha(c, 0.92) : alpha(c, isFocused ? 0.72 : 0.48));
      innerSb = div().id(`ct-isb-${b.id}`).absolute().right(0).top(trackTop).w(15).h(trackH).bg("#00000001").cursor_pointer()
        .on_hover((on, cx) => {
          const next = on ? sbKey : (this.hoveredSb === sbKey ? null : this.hoveredSb);
          if (next !== this.hoveredSb) { this.hoveredSb = next; cx.notify(); }
        })
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          if (!this.handle?.is_focused?.()) this.focusSelf(cx);
          this.focusedBlockId = b.id;
          const z = uiZoom();
          const localY = Number(e?.local_position?.y ?? 0) / z;
          const mouseY = Number(e?.position?.y ?? e?.local_position?.y ?? 0) / z;
          let startScroll = innerScroll;
          if (localY < thumbTop || localY > thumbTop + thumbH) {
            const targetThumb = Math.max(0, Math.min(travel, localY - thumbH / 2));
            startScroll = (targetThumb / travel) * maxInner;
            const fb = Math.max(0, Math.min(maxInner, maxInner - startScroll));
            this.bstate.setScroll(b.id, fb);
          }
          this.sbDrag = { kind: "inner", blockId: b.id, startMouseY: mouseY, startScroll, maxScroll: maxInner, travel };
          cx.notify();
        })
        .on_click((_e, cx) => { cx.stop_propagation(); })
        .child(
          div().absolute().right(barRight).top(0).w(barW).h(trackH).rounded_full()
            .bg(sbActive ? alpha(WHITE, 0.14) : alpha(WHITE, 0.05))
            .child(div().absolute().left(0).top(thumbTop).w(barW).h(thumbH).rounded_full().bg(thumbCol))
        );
    }

    const refusals = this.renderRefusals(b, m);
    let filterBarEl = null;
    if (hasFilterBar) {
      const qPre = isFiltering ? this.filterEdit.query.slice(0, this.filterEdit.at) : activeFilter;
      const qPost = isFiltering ? this.filterEdit.query.slice(this.filterEdit.at) : "";
      const hasErr = Boolean(visInfo.error);
      const matchCount = visInfo.remote ? (visInfo.matched ?? visInfo.count) : visInfo.count;
      const countText = hasErr
        ? "invalid regex"
        : visInfo.loading
          ? "searching..."
          : `${matchCount}/${visInfo.total} lines`;
      filterBarEl = h_flex().id(`ct-flt-${b.id}`).w_full().h(m.rowH + 4).px(8).gap(8).rounded(6).items_center().flex_none()
        .bg(BG).border(1).border_color(hasErr ? alpha(RED, 0.85) : (isFiltering ? alpha(AMBER, 0.85) : alpha(c, 0.45)))
        .on_click((_e, cx) => { cx.stop_propagation(); this.openBlockFilter(b.id, cx); })
        .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(hasErr ? RED : AMBER).child("/"))
        .child(
          h_flex().flex_1().min_w(0).items_center().whitespace_nowrap().overflow_hidden().text_size(m.bodyFs)
            .child(div().text_color(WHITE).child(qPre))
            .when(isFiltering, el => el.child(div().w(2).h(Math.round(m.bodyFs * 1.15)).bg(AMBER)))
            .child(div().text_color(WHITE).child(qPost))
            .when(isFiltering && !activeFilter, el => el.child(div().pl(4).text_color(DIM).child("regex filter...")))
        )
        .child(div().flex_none().text_size(m.metaFs).text_color(hasErr ? RED : MUTED).child(countText))
        .child(pill(`ct-fltc-${b.id}`, "×", MUTED, m, (_e, cx) => {
          cx.stop_propagation();
          this.bstate.clearFilter(b.id);
          if (this.filterEdit?.blockId === b.id) this.filterEdit = null;
          this.clampBlockCursor(b.id, true);
          cx.notify();
        }));
    }

    const isEditedStage = pipeStage > 0 && Boolean(b.pipe_edited?.[pipeStage - 1]);
    const diffState = this.bstate.getDiff(b.id);
    const diffActive = Boolean(diffState?.active);
    const diffWanted = this.bstate.isDiffWanted(b.id);
    const isExpanded = this.expandedBlockId === b.id;

    let pipeBarEl = null;
    if (hasPipeBar) {
      if (isPiping) {
        const pe = this.pipeEdit;
        const pPre = pe.query.slice(0, pe.at);
        const pPost = pe.query.slice(pe.at);
        const fromFlt = Boolean(!diffActive && activeFilter && !visInfo.error);
        const stageHint = fromFlt
          ? `from /${activeFilter.slice(0, 18)}/ → stage ${pipeStage + 2} · Enter run · Esc cancel`
          : `stage ${pipeStage + 1} · Enter run · Esc cancel`;
        const rightMsg = pe.running ? "running..." : (pe.error ? pe.error : stageHint);
        pipeBarEl = h_flex().id(`ct-pipe-${b.id}`).w_full().h(m.rowH + 4).px(8).gap(8).rounded(6).items_center().flex_none()
          .bg(BG).border(1).border_color(pe.error ? alpha(RED, 0.85) : alpha(VIOLET, 0.9))
          .on_click((_e, cx) => { cx.stop_propagation(); this.focusSelf(cx); })
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(pe.error ? RED : VIOLET).child("|"))
          .child(
            h_flex().flex_1().min_w(0).items_center().whitespace_nowrap().overflow_hidden().text_size(m.bodyFs)
              .child(div().text_color(WHITE).child(pPre))
              .when(!pe.running, el => el.child(div().w(2).h(Math.round(m.bodyFs * 1.15)).bg(VIOLET)))
              .child(div().text_color(WHITE).child(pPost))
              .when(!pe.query && !pe.running, el => el.child(div().pl(4).text_color(DIM).child("pipe command (e.g. awk, jq, rg, sort, wc -l)...")))
          )
          .child(div().flex_none().text_size(m.metaFs).text_color(pe.error ? RED : (pe.running ? AMBER : DIM)).child(rightMsg));
      } else {
        const barCol = isEditedStage ? AMBER : VIOLET;
        const stageCmd = pipeStage > 0
          ? (isEditedStage ? "edited in $EDITOR" : (b.pipe_cmds?.[pipeStage - 1] ?? ""))
          : "original output";
        const canBack = pipeStage > 0;
        const canFwd = pipeStage < pipeTotal;
        const pRc = b.pipe_exit_code;
        const addCnt = diffActive ? (diffState.added ?? 0) : (isEditedStage ? (b.pipe_added || 0) : 0);
        const remCnt = diffActive ? (diffState.removed ?? 0) : (isEditedStage ? (b.pipe_removed || 0) : 0);
        pipeBarEl = h_flex().id(`ct-pipe-${b.id}`).w_full().h(m.rowH + 4).px(8).gap(6).rounded(6).items_center().flex_none()
          .bg(mix(BG, barCol, 0.08)).border(1).border_color(alpha(barCol, pipeStage > 0 ? 0.58 : 0.32))
          .on_click((_e, cx) => { cx.stop_propagation(); this.openBlockPipe(b.id, cx); })
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(barCol).child(isEditedStage ? "\u270e" : "|"))
          .child(div().flex_1().min_w(0).truncate().text_size(m.bodyFs).font_weight(pipeStage > 0 ? 600 : 400)
            .text_color(pipeStage > 0 ? (isEditedStage ? AMBER : WHITE) : MUTED).child(stageCmd))
          .when((isEditedStage || (diffActive && !diffState.loading)) && (addCnt > 0 || remCnt > 0), el =>
            el.child(
              h_flex().flex_none().gap(4).items_center().text_size(m.metaFs).font_weight(700)
                .when(addCnt > 0, e2 => e2.child(div().text_color(GREEN).child(`+${addCnt}`)))
                .when(remCnt > 0, e2 => e2.child(div().text_color(RED).child(`-${remCnt}`)))
            )
          )
          .when(diffActive && !diffState.loading && (diffState.inputCapped || diffState.truncated), el =>
            el.child(pill(`ct-dcap-${b.id}`, diffState.inputCapped ? "8 MiB cap" : "diff capped", AMBER, m))
          )
          .when(pipeStage > 0 && !isEditedStage && pRc != null && pRc !== 0, el => el.child(pill(`ct-prc-${b.id}`, `exit ${pRc}`, RED, m)))
          .child(pill(
            `ct-pdiff-${b.id}`,
            diffActive ? "diff ●" : (diffWanted ? "diff ○" : "diff"),
            diffActive ? CYAN : (diffWanted ? alpha(CYAN, 0.72) : (canBack ? MUTED : DIM)),
            m,
            (canBack || diffWanted) ? (_e, cx) => { cx.stop_propagation(); this.toggleBlockDiff(b.id, cx); } : null,
          ))
          .child(pill(`ct-ph-${b.id}`, "‹ H", canBack ? barCol : DIM, m, canBack ? (_e, cx) => { cx.stop_propagation(); this.stepBlockPipe(b.id, -1, cx); } : null))
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(barCol).child(`${pipeStage}/${pipeTotal}`))
          .child(pill(`ct-pl-${b.id}`, "L ›", canFwd ? barCol : DIM, m, canFwd ? (_e, cx) => { cx.stop_propagation(); this.stepBlockPipe(b.id, 1, cx); } : null))
          .child(pill(`ct-px-${b.id}`, "×", MUTED, m, (_e, cx) => { cx.stop_propagation(); this.clearBlockPipe(b.id, true, cx); }));
      }
    }

    const bodyBox = div().id(`ct-bdy-${b.id}`).relative().w_full().h(it.bodyH).overflow_hidden()
      .when(visInfo.count > 0, el => el.rounded(6).bg(BG).border(1).border_color(isFocused ? alpha(c, 0.55) : HEADER_LINE))
      .when(isExpanded, el => el.on_click((_e, cx) => { cx.stop_propagation(); this.focusSelf(cx); }))
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        this.openBlockFilter(b.id, cx);
      })
      .on_scroll_wheel((e, cx) => {
        if (!isFocused || maxInner <= 0) return;
        // Strictly trap wheel scrolling inside the focused block (never leak to outer view)
        cx.stop_propagation();
        const dy = Number(e?.delta?.y ?? 0);
        if (dy === 0) return;
        const step = Math.abs(dy) < 4 ? dy * 36 : dy;
        // On Linux GPUI, dy > 0 scrolls up (increase fromBottom); dy < 0 scrolls down (decrease fromBottom)
        const nextFb = Math.max(0, Math.min(maxInner, fromBottom + step));
        if (nextFb !== fromBottom) {
          this.bstate.setScroll(b.id, nextFb);
          cx.notify();
        }
      })
      .children(bodyKids)
      .when(Boolean(innerSb), el => el.child(innerSb));

    return div().id(`ct-blk-${b.id}`).absolute().left(BLOCK_PAD_L).right(BLOCK_PAD_R).top(it.y).h(it.h)
      .rounded(10).overflow_hidden().bg(mix(CARD_BG, c, isFocused ? 0.095 : 0.048))
      .border(isFocused ? 1.8 : 1.3).border_color(alpha(c, (isFocused || b.running) ? 0.96 : 0.56))
      .cursor_pointer()
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        this.openBlockFilter(b.id, cx);
      })
      .on_click((_e, cx) => {
        cx.stop_propagation();
        if (this.outSel?.moved) return;
        if (isFocused) this.exitBlockMode(cx);
        else this.enterBlockMode(b.id, cx);
      })
      .child(div().absolute().left(0).top(8).bottom(8).w(isFocused ? 4 : 3).rounded(2).bg(alpha(c, isFocused ? 1.0 : 0.85)))
      .child(
        v_flex().size_full()
          .child(
            h_flex().id(`ct-hdr-${b.id}`).w_full().h(m.headerH).pl(14).pr(12).gap(8).items_center().flex_none().overflow_hidden()
              .border_b(1).border_color(isFocused ? alpha(c, 0.35) : HEADER_LINE)
              .child(div().flex_none().text_size(m.fs).font_weight(700).text_color(c).child("$"))
              .child(div().flex_1().min_w(0).truncate().text_size(m.fs).font_weight(700).text_color(FG).child(String(b.cmd ?? "").replace(/\n+/g, " \u21b5 ")))
              .when(Boolean(flash), el => el.child(pill(`ct-fl-${b.id}`, flash, GREEN, m)))
              .when(pipeTotal > 0, el => el.child(pill(
                `ct-pst-${b.id}`,
                isEditedStage ? `\u270e edited ${pipeStage}/${pipeTotal}` : `| ${pipeStage}/${pipeTotal}`,
                isEditedStage ? AMBER : VIOLET,
                m,
                (_e, cx) => { cx.stop_propagation(); this.openBlockPipe(b.id, cx); },
              )))
              .when(Boolean(b.spool_path), el => el.child(pill(`ct-sp-${b.id}`, `spooled ${formatBytes(b.total_bytes)} · e`, AMBER, m, (_e, cx) => { cx.stop_propagation(); this.openBlockInEditor(b, cx); })))
              .when(!b.spool_path && !diffActive && visInfo.virtual, el =>
                el.child(pill(`ct-tr-${b.id}`, `${visInfo.count} lines`, MUTED, m, (_e, cx) => { cx.stop_propagation(); this.toggleBlockFullscreen(b.id, cx); }))
              )
              .when(isVisual, el => el.child(pill(`ct-vis-${b.id}`, "VISUAL", AMBER, m)))
              .when(!isVisual && markCount > 0, el => el.child(pill(`ct-mk-${b.id}`, `${markCount} marked`, AMBER, m)))
              .when(isFocused && !isVisual && markCount === 0, el => {
                const clampedCur = visInfo.count > 0
                  ? Math.max(0, Math.min(visInfo.count - 1, this.bstate.getCursor(b.id) ?? (visInfo.count - 1)))
                  : 0;
                return el.child(pill(`ct-foc-${b.id}`, visInfo.count > 0 ? `${clampedCur + 1}/${visInfo.count}` : "BLOCK", c, m));
              })
              .when(b.running, el => el.child(pill(`ct-stop-${b.id}`, "■ Stop", RED, m, (_e, cx) => { cx.stop_propagation(); this.stopBlock(b); })))
              .when(!b.running && !this.standalone, el => el.child(
                h_flex().id(`ct-mx-${b.id}`).flex_none().size(m.pillH).rounded(5).items_center().justify_center()
                  .bg(mix(CARD_BG, CYAN, 0.14)).border(1).border_color(alpha(CYAN, 0.45))
                  .cursor_grab().hover(st => st.bg(mix(CARD_BG, CYAN, 0.28)).border_color(alpha(CYAN, 0.85)))
                  .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.startBlockDrag(b, e, cx); })
                  .on_click((_e, cx) => { cx.stop_propagation(); })
                  .child(svg(ICON.matrix).size(Math.round(m.bodyFs * 0.9)).text_color(CYAN))
              ))
              .child(iconBtn(`ct-exp-${b.id}`, ICON.expand, isExpanded ? CYAN : MUTED, CYAN, m, (_e, cx) => { cx.stop_propagation(); this.toggleBlockFullscreen(b.id, cx); }))
              .when(!b.running, el => {
                const done = this.copiedId === b.id;
                const ic = done ? GREEN : MUTED;
                return el.child(
                  h_flex().id(`ct-cp-${b.id}`).flex_none().size(m.pillH).rounded(5).items_center().justify_center()
                    .bg(mix(CARD_BG, ic, 0.16)).border(1).border_color(alpha(ic, done ? 0.72 : 0.45))
                    .cursor_pointer().hover(st => st.bg(mix(CARD_BG, CYAN, 0.28)).border_color(alpha(CYAN, 0.72)))
                    .on_click((_e, cx) => { cx.stop_propagation(); this.copyBlock(b, cx); })
                    .child(svg(done ? ICON.check : ICON.clipboard).size(Math.round(m.bodyFs * 0.92)).text_color(ic))
                );
              })
              .child(pill(`ct-st-${b.id}`, exitLabel, exitColor, m))
          )
          .child(
            v_flex().w_full().flex_1().min_h(0).p(8).gap(6).overflow_hidden()
              .when(Boolean(refusals), el => el.child(refusals))
              .when(Boolean(pipeBarEl), el => el.child(pipeBarEl))
              .when(Boolean(filterBarEl), el => el.child(filterBarEl))
              .child(bodyBox)
          )
      );
  },

  renderHistoryPicker(m, cx) {
    if (!this.histOpen) return null;
    const items = this.histItems ?? [];
    const visCount = Math.min(HIST_MAX_ROWS, items.length);
    const panelH = historyPanelHeight(items.length, m);
    const rows = [];

    for (let r = 0; r < visCount; r++) {
      const i = this.histScroll + r;
      if (i >= items.length) break;
      const cmd = items[i];
      const isSel = i === this.histCursor;
      rows.push(
        h_flex().id(`ct-hr-${i}`).w_full().h(m.rowH).px(10).gap(8).rounded(5).items_center().cursor_pointer()
          .bg(isSel ? mix(RAISED, AMBER, 0.26) : alpha(TILE_BG, 0.45))
          .border(1).border_color(isSel ? AMBER : HEADER_LINE)
          .hover(st => st.bg(mix(RAISED, AMBER, 0.16)))
          .on_click((_e, cx) => {
            cx.stop_propagation();
            this.pushUndo();
            this.input = cmd;
            this.cursor = cmd.length;
            this.viMode = "insert";
            this.viOp = null;
            this.histOpen = false;
            this.focusSelf(cx);
          })
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(isSel ? AMBER : DIM).child("❯"))
          .child(div().flex_1().min_w(0).truncate().text_size(m.bodyFs).font_weight(isSel ? 700 : 400).text_color(isSel ? WHITE : FG).child(cmd))
      );
    }

    if (!rows.length) {
      rows.push(
        h_flex().w_full().h(m.rowH).px(10).items_center()
          .child(div().text_size(m.bodyFs).text_color(DIM).child("No matching commands in history"))
      );
    }

    const qPre = this.histQuery.slice(0, this.histAt);
    const qPost = this.histQuery.slice(this.histAt);

    return v_flex().id("ct-hist").absolute().left(BLOCK_PAD_L).right(BLOCK_PAD_R).bottom(8).h(panelH)
      .px(10).py(8).gap(4).rounded(10).bg(mix(HEADER_BG, AMBER, 0.06))
      .border(1.4).border_color(alpha(AMBER, 0.78)).overflow_hidden()
      .on_scroll_wheel((e, cx) => {
        cx.stop_propagation();
        const dy = Number(e?.delta?.y ?? 0);
        const maxS = Math.max(0, items.length - HIST_MAX_ROWS);
        if (dy !== 0 && maxS > 0) {
          this.histScroll = Math.max(0, Math.min(maxS, this.histScroll + (dy < 0 ? 1 : -1)));
          cx.notify();
        }
      })
      .child(
        h_flex().w_full().h(Math.round(m.rowH * 1.1)).px(8).gap(8).rounded(6).items_center().flex_none()
          .bg(BG).border(1).border_color(alpha(AMBER, 0.55))
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(AMBER).child("HISTORY"))
          .child(
            h_flex().flex_1().min_w(0).items_center().whitespace_nowrap().overflow_hidden().text_size(m.bodyFs)
              .child(div().text_color(WHITE).child(qPre))
              .child(div().w(2).h(Math.round(m.bodyFs * 1.15)).bg(AMBER))
              .child(div().text_color(WHITE).child(qPost))
              .when(!this.histQuery, el => el.child(div().pl(4).text_color(DIM).child("type to search history...")))
          )
          .child(div().flex_none().text_size(m.metaFs).text_color(DIM).child(`${items.length} · Enter select · Esc close`))
      )
      .children(rows);
  },

  renderFilesPicker(m, cx) {
    if (!this.filesOpen) return null;
    const items = this.filesItems ?? [];
    const visCount = Math.min(HIST_MAX_ROWS, items.length);
    const panelH = historyPanelHeight(items.length, m);
    const rows = [];

    for (let r = 0; r < visCount; r++) {
      const i = this.filesScroll + r;
      if (i >= items.length) break;
      const rel = items[i];
      const isDir = rel.endsWith("/");
      const isSel = i === this.filesCursor;
      rows.push(
        h_flex().id(`ct-fr-${i}`).w_full().h(m.rowH).px(10).gap(8).rounded(5).items_center().cursor_pointer()
          .bg(isSel ? mix(RAISED, CYAN, 0.26) : alpha(TILE_BG, 0.45))
          .border(1).border_color(isSel ? CYAN : HEADER_LINE)
          .hover(st => st.bg(mix(RAISED, CYAN, 0.16)))
          .on_click((_e, cx) => {
            cx.stop_propagation();
            this.filesOpen = false;
            const full = absPath(this.filesCwd, rel, isDir);
            this.insertTextDirect(full, false, cx);
          })
          .child(svg(isDir ? ICON.folder : ICON.file).flex_none().size(Math.round(m.bodyFs * 0.9)).text_color(isSel ? WHITE : (isDir ? CYAN : SKY)))
          .child(div().flex_1().min_w(0).truncate().text_size(m.bodyFs).font_weight(isSel ? 700 : 400).text_color(isSel ? WHITE : FG).child(rel))
      );
    }

    if (!rows.length) {
      rows.push(
        h_flex().w_full().h(m.rowH).px(10).items_center()
          .child(div().text_size(m.bodyFs).text_color(DIM).child("No matching files"))
      );
    }

    const qPre = this.filesQuery.slice(0, this.filesAt);
    const qPost = this.filesQuery.slice(this.filesAt);

    return v_flex().id("ct-files").absolute().left(BLOCK_PAD_L).right(BLOCK_PAD_R).bottom(8).h(panelH)
      .px(10).py(8).gap(4).rounded(10).bg(mix(HEADER_BG, CYAN, 0.06))
      .border(1.4).border_color(alpha(CYAN, 0.78)).overflow_hidden()
      .on_scroll_wheel((e, cx) => {
        cx.stop_propagation();
        const dy = Number(e?.delta?.y ?? 0);
        const maxS = Math.max(0, items.length - HIST_MAX_ROWS);
        if (dy !== 0 && maxS > 0) {
          this.filesScroll = Math.max(0, Math.min(maxS, this.filesScroll + (dy < 0 ? 1 : -1)));
          cx.notify();
        }
      })
      .child(
        h_flex().w_full().h(Math.round(m.rowH * 1.1)).px(8).gap(8).rounded(6).items_center().flex_none()
          .bg(BG).border(1).border_color(alpha(CYAN, 0.55))
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(CYAN).child("FILES"))
          .child(
            h_flex().flex_1().min_w(0).items_center().whitespace_nowrap().overflow_hidden().text_size(m.bodyFs)
              .child(div().text_color(WHITE).child(qPre))
              .child(div().w(2).h(Math.round(m.bodyFs * 1.15)).bg(CYAN))
              .child(div().text_color(WHITE).child(qPost))
              .when(!this.filesQuery, el => el.child(div().pl(4).text_color(DIM).child("fuzzy find file to insert path...")))
          )
          .child(div().flex_none().text_size(m.metaFs).text_color(DIM).child(`${items.length} · Enter insert · Esc close`))
      )
      .children(rows);
  },

  renderSuggestions(items, selectedIdx, m, stageW, cx) {
    if (!items?.length || this.histOpen || this.filesOpen) return null;
    const cols = suggestColsFor(stageW, m, items);
    const totalRows = Math.ceil(items.length / cols);
    const maxOffset = Math.max(0, totalRows - SUGGEST_MAX_ROWS);
    this.suggestRowOffset = Math.max(0, Math.min(maxOffset, this.suggestRowOffset));

    const visRows = Math.min(SUGGEST_MAX_ROWS, totalRows);
    const panelH = suggestPanelHeight(items.length, m, cols);
    const innerW = Math.max(180, stageW - BLOCK_PAD_L - BLOCK_PAD_R - 22);
    const colW = Math.max(80, Math.floor((innerW - (cols - 1) * 6) / cols));
    const rowEls = [];
    for (let r = 0; r < visRows; r++) {
      const rowIdx = this.suggestRowOffset + r;
      const cells = [];
      for (let colIdx = 0; colIdx < cols; colIdx++) {
        const i = rowIdx * cols + colIdx;
        if (i >= items.length) break;
        const item = items[i];
        const isDir = item.endsWith("/");
        const isSel = selectedIdx === i;
        const c = isSel ? AMBER : (isDir ? CYAN : FG);
        cells.push(
          h_flex().id(`ct-sg-${i}`).w(colW).flex_none().h(m.rowH).px(8).gap(5).rounded(5).items_center().overflow_hidden()
            .bg(isSel ? mix(RAISED, AMBER, 0.28) : mix(TILE_BG, c, 0.06))
            .border(isSel ? 1.5 : 1)
            .border_color(isSel ? AMBER : alpha(isDir ? CYAN : FRAME_STROKE, 0.55))
            .cursor_pointer().hover(st => st.bg(RAISED).border_color(alpha(AMBER, 0.85)))
            .on_click((_e, cx) => { cx.stop_propagation(); this.insertTextDirect(item, true, cx); })
            .when(isDir, el => el.child(svg(ICON.folder).flex_none().size(Math.round(m.metaFs)).text_color(c)))
            .child(div().flex_1().min_w(0).truncate()
              .text_size(m.bodyFs).font_weight(isSel || isDir ? 700 : 400).text_color(isSel ? WHITE : c).child(item))
        );
      }
      rowEls.push(h_flex().w_full().gap(6).overflow_hidden().children(cells));
    }

    const rangeStart = this.suggestRowOffset * cols + 1;
    const rangeEnd = Math.min(items.length, (this.suggestRowOffset + visRows) * cols);
    const selLabel = typeof selectedIdx === "number" ? `${selectedIdx + 1}/${items.length}` : `${rangeStart}-${rangeEnd} of ${items.length}`;

    return v_flex().id("ct-suggest").absolute().left(BLOCK_PAD_L).right(BLOCK_PAD_R).bottom(8).h(panelH)
      .px(10).py(6).gap(4).rounded(9).bg(mix(HEADER_BG, CYAN, 0.07))
      .border(1.2).border_color(alpha(typeof selectedIdx === "number" ? AMBER : CYAN, 0.65)).overflow_hidden()
      .on_scroll_wheel((e, cx) => {
        cx.stop_propagation();
        const dy = Number(e?.delta?.y ?? 0);
        if (dy !== 0 && maxOffset > 0) {
          this.suggestRowOffset = Math.max(0, Math.min(maxOffset, this.suggestRowOffset + (dy < 0 ? 1 : -1)));
          cx.notify();
        }
      })
      .child(
        h_flex().w_full().h(Math.round(m.barFs * 1.7)).gap(8).items_center().flex_none()
          .child(div().text_size(m.metaFs).font_weight(700).text_color(CYAN).child(`TAB (${items.length})`))
          .child(div().text_size(m.metaFs).text_color(typeof selectedIdx === "number" ? AMBER : MUTED).child(selLabel))
      )
      .children(rowEls);
  },

  renderPromptBar(tgt, m, anyRunning, cx) {
    const isFocused = Boolean(this.handle?.is_focused?.());
    const isNormal = this.viMode === "normal";
    const cwdText = shortCwd(this.frame?.cwd || tgt.cwd);
    const branchText = tgt.branch || "";
    const borderCol = this.fileDragOver
      ? CYAN
      : !isFocused ? FRAME_STROKE : (isNormal ? alpha(CYAN, 0.88) : alpha(AMBER, 0.88));
    const ghost = this.ghostSuggestion();

    const lc = cursorLineCol(this.input, this.cursor);
    const lines = lc.lines;
    const isMulti = lines.length > 1;
    const visCount = Math.min(MAX_PROMPT_LINES, lines.length);
    const maxLineOff = Math.max(0, lines.length - visCount);
    const cursorOrLenChanged = this.cursor !== this._lastPromptCursor || this.input.length !== this._lastPromptLen;
    if (cursorOrLenChanged) {
      if (lc.lineIdx < this.promptScrollLine) this.promptScrollLine = lc.lineIdx;
      else if (lc.lineIdx >= this.promptScrollLine + visCount) this.promptScrollLine = lc.lineIdx - visCount + 1;
      this._lastPromptCursor = this.cursor;
      this._lastPromptLen = this.input.length;
    }
    this.promptScrollLine = Math.max(0, Math.min(maxLineOff, this.promptScrollLine));

    const pLineH = promptLineH(m);
    const boxH = promptBoxHeight(this.input, m);
    const psel = this.promptSelRange();
    const lineOffsets = [];
    {
      let acc = 0;
      for (let i = 0; i < lines.length; i++) {
        lineOffsets.push(acc);
        acc += lines[i].length + 1;
      }
    }
    const gutterW = isMulti ? 22 : 18;
    const promptRows = [];
    for (let r = 0; r < visCount; r++) {
      const li = this.promptScrollLine + r;
      const lineText = lines[li] ?? "";
      const isCurLine = li === lc.lineIdx;
      const lStart = lineOffsets[li] ?? 0;
      const lEnd = lStart + lineText.length;
      const selInLine = psel && psel[1] > lStart && psel[0] < lEnd
        ? [Math.max(0, psel[0] - lStart), Math.min(lineText.length, psel[1] - lStart)]
        : null;
      const gutter = li === 0
        ? div().flex_none().w(gutterW).text_size(m.fs).font_weight(700).text_color(anyRunning ? VIOLET : (isNormal ? CYAN : AMBER)).child("❯")
        : div().flex_none().w(22).text_size(m.metaFs).font_weight(500).text_color(isCurLine ? alpha(isNormal ? CYAN : AMBER, 0.85) : DIM).child(String(li + 1));

      let lineKids;
      if (selInLine) {
        const [s0, s1] = selInLine;
        const caret = isCurLine
          ? div().flex_none().w(2.5).h(Math.round(m.fs * 1.18)).rounded(2).bg(isFocused ? CYAN : alpha(DIM, 0.5))
          : null;
        const caretAtStart = isCurLine && lc.col <= s0;
        lineKids = [
          gutter,
          div().text_size(m.fs).font_weight(500).text_color(FG).child(lineText.slice(0, s0)),
          ...(caret && caretAtStart ? [caret] : []),
          div().rounded(2).bg(alpha(CYAN, 0.34)).text_size(m.fs).font_weight(600).text_color(WHITE).child(lineText.slice(s0, s1)),
          ...(caret && !caretAtStart ? [caret] : []),
          div().text_size(m.fs).font_weight(500).text_color(FG).child(lineText.slice(s1)),
        ];
      } else if (!isCurLine) {
        lineKids = [
          gutter,
          div().text_size(m.fs).font_weight(500).text_color(FG).child(lineText || " "),
        ];
      } else if (isNormal && lineText.length > 0) {
        const col = Math.max(0, Math.min(lc.col, lineText.length - 1));
        const pre = lineText.slice(0, col);
        const under = lineText[col];
        const post = lineText.slice(col + 1);
        lineKids = [
          gutter,
          div().text_size(m.fs).font_weight(500).text_color(FG).child(pre),
          div().flex_none().px(1).rounded(2).bg(CYAN).text_size(m.fs).font_weight(700).text_color(BG).child(under),
          div().text_size(m.fs).font_weight(500).text_color(FG).child(post),
        ];
      } else {
        const col = Math.max(0, Math.min(lc.col, lineText.length));
        const pre = lineText.slice(0, col);
        const post = lineText.slice(col);
        lineKids = [
          gutter,
          div().text_size(m.fs).font_weight(500).text_color(FG).child(pre),
          div().flex_none().w(isNormal ? Math.max(8, Math.round(m.fs * 0.55)) : 2.5).h(Math.round(m.fs * 1.18)).rounded(2)
            .bg(isFocused ? (isNormal ? CYAN : AMBER) : alpha(DIM, 0.5)),
          div().text_size(m.fs).font_weight(500).text_color(FG).child(post),
        ];
        if (!isMulti && ghost) {
          lineKids.push(div().text_size(m.fs).font_weight(400).text_color(alpha(DIM, 0.72)).child(ghost));
        }
      }
      promptRows.push(
        h_flex().id(`ct-pl-${li}`).w_full().h(pLineH).items_center().whitespace_nowrap().overflow_hidden().cursor_text()
          .when(isMulti && isCurLine, el => el.rounded(4).bg(alpha(isNormal ? CYAN : AMBER, 0.06)))
          .on_mouse_down("left", (e, cx) => {
            cx.stop_propagation();
            this.startPromptDrag(e, r, li === 0 ? gutterW : 22, pLineH, lines, m, cx);
          })
          .children(lineKids)
      );
    }

    return v_flex().id("ct-prompt").flex_none().mx(BLOCK_PAD_L).mr(BLOCK_PAD_R).mb(10).mt(4)
      .h(boxH).px(14).py(8).gap(4).rounded(9)
      .bg(HEADER_BG).border(1.4).border_color(borderCol)
      .cursor_text()
      .on_click((_e, cx) => { cx.stop_propagation(); this.exitBlockMode(cx); })
      .on_scroll_wheel((e, cx) => {
        if (!isMulti || maxLineOff <= 0) return;
        cx.stop_propagation();
        const dy = Number(e?.delta?.y ?? 0);
        if (dy !== 0) {
          this.promptScrollLine = Math.max(0, Math.min(maxLineOff, this.promptScrollLine + (dy < 0 ? 1 : -1)));
          cx.notify();
        }
      })
      .child(
        h_flex().w_full().items_center().gap(8).flex_none()
          .child(div().text_size(m.metaFs).font_weight(700).text_color(CYAN).child(cwdText))
          .when(Boolean(branchText), el => el.child(div().text_size(m.metaFs).text_color(PINK).child(branchText)))
          .child(div().flex_1())
          .when(this.fileDragOver, el => el.child(pill("ct-drop-hint", "drop to insert path", CYAN, m)))
          .when(isMulti, el => el.child(pill("ct-ml-badge", `${lines.length}L`, AMBER, m)))
          .when(isNormal, el => el.child(pill("ct-vi-mode", this.viOp ? `NORMAL · ${this.viOp}` : "NORMAL", CYAN, m)))
          .when(anyRunning, el => el.child(div().text_size(m.metaFs).text_color(AMBER).child("running · ^c stop")))
          .when(!this.standalone, el =>
            el.child(
              div().id("ct-prompt-matrix").px(5).py(2).rounded(4)
                .bg(alpha(CYAN, 0.1)).border(1).border_color(alpha(CYAN, 0.34))
                .flex().items_center().justify_center().cursor_pointer()
                .on_mouse_down("left", (e, cx) => { e?.stop_propagation?.(); cx.stop_propagation(); this.openScratchInMatrix(cx); })
                .on_click((_e, cx) => { cx.stop_propagation(); })
                .child(svg(ICON.matrix).size(Math.max(12, Math.round(m.bodyFs * 0.9))).text_color(CYAN))
            )
          )
      )
      .child(
        v_flex().w_full().flex_1().min_h(0).justify_center().overflow_hidden()
          .children(promptRows)
      );
  },

  renderAgentHud(hud, m) {
    if (!hud) return div().w(0).h(0);
    return v_flex().id("ct-agent-hud").w_full().flex_1().min_h(0).rounded(10).overflow_hidden()
      .bg(mix(CARD_BG, VIOLET, 0.05)).border(1.3).border_color(alpha(VIOLET, 0.85))
      .child(
        h_flex().w_full().h(m.headerH).px(12).gap(8).items_center().border_b(1).border_color(HEADER_LINE)
          .child(div().size(8).rounded_full().bg(VIOLET))
          .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(m.fs).font_weight(700).text_color(FG).child(hud.title))
          .child(pill("ct-hud-tag", "AGENT", VIOLET, m))
          .child(iconBtn("ct-hud-clr", ICON.clear, MUTED, CYAN, m, (_e, cx) => { cx.stop_propagation(); this.clearBlocks(); }))
      );
  },
};
