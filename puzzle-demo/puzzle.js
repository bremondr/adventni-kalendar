// Jigsaw-style puzzle on a single <canvas>, independent of calendar.js (no libraries).
//
//   const puzzle = mountPuzzle(container, {
//     pieces: [{ day: 1, src: "pieces/1.png" }, ...],   // any URL, also blob:/object URLs
//     boards: 4, cols: 3, rows: 2,                       // piece `day` belongs to board
//     year: 2026,                                        //   floor((day-1)/(cols*rows)), cell (day-1)%(cols*rows)
//     onSolved: ({ restored }) => {},
//   });
//   puzzle.reset();    // shuffle again, forget progress
//   puzzle.refresh();  // re-read the colours (after a theme change)
//   puzzle.destroy();
//
// Colours come from CSS custom properties on the container (see puzzle.css).
// Progress is kept in localStorage under "puzzle-<year>".
// Mouse, touch and pen use pointer events. Keyboard: focus the canvas, arrows choose a piece,
// Enter picks it up, arrows choose a cell, Enter puts it down, Escape cancels.
(function (global) {
  "use strict";

  const GAP = 14;        // px between boards and around the tray
  const LABEL_H = 20;    // px for the "Obrázek N" label above a board
  const MAX_CELL = 120;  // px, largest piece on screen
  const SNAP = 0.6;      // a drop within this many cells of the right place snaps

  function mountPuzzle(container, options) {
    const opts = Object.assign({ boards: 4, cols: 3, rows: 2, year: new Date().getFullYear(), ghost: 0.16 }, options);
    const perBoard = opts.cols * opts.rows;
    const total = opts.boards * perBoard;
    const storageKey = "puzzle-" + opts.year;
    const motion = global.matchMedia("(prefers-reduced-motion: reduce)");

    const canvas = document.createElement("canvas");
    canvas.className = "puzzle-canvas";
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "application");
    canvas.setAttribute("aria-label", "Puzzle: složte čtyři obrázky z dílků");
    canvas.setAttribute("aria-describedby", "puzzle-help-" + opts.year);
    const help = document.createElement("p");
    help.id = "puzzle-help-" + opts.year;
    help.className = "puzzle-help";
    help.textContent = "Dílky přetahujte myší nebo prstem. Z klávesnice: šipky vyberou dílek, Enter ho zvedne, " +
      "šipkami (PageUp/PageDown přeskočí desku) vyberete políčko, Enter dílek položí, Escape zruší výběr.";
    const status = document.createElement("div");
    status.className = "puzzle-status";
    status.setAttribute("aria-live", "polite");
    container.classList.add("puzzle");
    container.append(canvas, status, help);
    const ctx = canvas.getContext("2d");

    // ---- model --------------------------------------------------------------------------
    const items = new Map(); // day -> {day, img, board, col, row, placed, x, y, tx, ty}
    let trayOrder = [];      // days still loose, in tray order
    let solved = false;
    let layout = null;
    let drag = null;         // {item, dx, dy, pointerId}
    let kb = { mode: "tray", trayIdx: 0, cell: 0, holding: null };
    let colors = {};
    let raf = 0;
    let alive = true;

    const cellOf = (day) => ({ board: Math.floor((day - 1) / perBoard), idx: (day - 1) % perBoard });

    function say(text) { status.textContent = text; }

    // ---- storage ------------------------------------------------------------------------
    function load() {
      try {
        const data = JSON.parse(localStorage.getItem(storageKey) || "null");
        if (!data || data.v !== 1) return null;
        const all = new Set(items.keys());
        const ids = [].concat(data.tray, data.placed);
        if (ids.length !== total || !ids.every((d) => all.delete(d))) return null;
        return data;
      } catch (e) { return null; }
    }
    function save() {
      try {
        const placed = [...items.values()].filter((i) => i.placed).map((i) => i.day);
        localStorage.setItem(storageKey, JSON.stringify({ v: 1, tray: trayOrder, placed, solved }));
      } catch (e) { /* private mode, quota: the puzzle still works, just not saved */ }
    }
    function forget() { try { localStorage.removeItem(storageKey); } catch (e) { /* ignore */ } }

    function shuffle() {
      const days = [...items.keys()];
      for (let i = days.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [days[i], days[j]] = [days[j], days[i]];
      }
      return days;
    }

    // ---- layout (CSS pixels) -------------------------------------------------------------
    function computeLayout() {
      const width = Math.max(240, Math.floor(container.clientWidth));
      const perRow = width >= 880 ? opts.boards : Math.min(2, opts.boards);
      const cell = Math.max(24, Math.min(MAX_CELL, Math.floor((width - GAP * (perRow - 1)) / (perRow * opts.cols))));
      const boardW = cell * opts.cols, boardH = cell * opts.rows;
      const rowsOfBoards = Math.ceil(opts.boards / perRow);
      const used = perRow * boardW + (perRow - 1) * GAP;
      const left = Math.floor((width - used) / 2);
      const boards = [];
      for (let b = 0; b < opts.boards; b++) {
        const r = Math.floor(b / perRow), c = b % perRow;
        boards.push({ x: left + c * (boardW + GAP), y: r * (LABEL_H + boardH + GAP) + LABEL_H, w: boardW, h: boardH });
      }
      let y = rowsOfBoards * (LABEL_H + boardH + GAP);
      const slot = cell + 6;
      const trayCols = Math.max(1, Math.floor((width + 6) / slot));
      const trayLeft = Math.floor((width - (trayCols * slot - 6)) / 2);
      const trayRows = Math.ceil(total / trayCols);
      const tray = { x: trayLeft, y: y + 8, cols: trayCols, slot, h: trayRows * slot };
      layout = { width, cell, boards, tray, solved: false };
      layout.height = y + 8 + tray.h + 4;
      if (solved) {
        // All four pictures big, in a column grid, no tray.
        const per = width >= 880 ? 2 : 1;
        const bw = Math.min(width, Math.floor((width - GAP * (per - 1)) / per));
        const bh = Math.round(bw * (opts.rows / opts.cols));
        layout.boards = boards.map((_, b) => ({
          x: Math.floor((width - (per * bw + (per - 1) * GAP)) / 2) + (b % per) * (bw + GAP),
          y: Math.floor(b / per) * (bh + GAP + LABEL_H) + LABEL_H, w: bw, h: bh,
        }));
        layout.cell = bw / opts.cols;
        layout.height = Math.ceil(opts.boards / per) * (bh + GAP + LABEL_H);
        layout.solved = true;
      }
      return layout;
    }

    const trayPos = (i) => ({
      x: layout.tray.x + (i % layout.tray.cols) * layout.tray.slot,
      y: layout.tray.y + Math.floor(i / layout.tray.cols) * layout.tray.slot,
    });
    function cellRect(b, idx) {
      const bd = layout.boards[b];
      const cw = bd.w / opts.cols, ch = bd.h / opts.rows;
      return { x: bd.x + (idx % opts.cols) * cw, y: bd.y + Math.floor(idx / opts.cols) * ch, w: cw, h: ch };
    }

    function applyTargets(snap) {
      trayOrder.forEach((day, i) => {
        const it = items.get(day), p = trayPos(i);
        it.tx = p.x; it.ty = p.y;
      });
      items.forEach((it) => {
        if (it.placed) {
          const r = cellRect(it.board, it.idx);
          it.tx = r.x; it.ty = r.y;
        }
        if (snap || motion.matches || it.x === undefined) { it.x = it.tx; it.y = it.ty; }
      });
    }

    function resize() {
      if (!alive) return;
      computeLayout();
      const dpr = global.devicePixelRatio || 1;
      canvas.style.height = layout.height + "px";
      canvas.width = Math.round(layout.width * dpr);
      canvas.height = Math.round(layout.height * dpr);
      canvas.style.width = layout.width + "px";
      readColors();
      applyTargets(true);
      draw();
    }

    function readColors() {
      const cs = getComputedStyle(container);
      const get = (n, f) => cs.getPropertyValue(n).trim() || f;
      colors = {
        surface: get("--pz-surface", "#1a0c2a"),
        line: get("--pz-line", "rgba(255,255,255,.35)"),
        accent: get("--pz-accent", "#ffda70"),
        text: get("--pz-text", "#fff6ae"),
        muted: get("--pz-muted", "#c3b0f0"),
        ok: get("--pz-ok", "#8cffde"),
      };
    }

    // ---- drawing -------------------------------------------------------------------------
    function drawPiece(it, x, y, size, lifted) {
      ctx.save();
      if (lifted) { ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5; }
      roundRect(x, y, size, size, size * 0.06);
      ctx.clip();
      ctx.drawImage(it.img, x, y, size, size);
      ctx.restore();
      ctx.save();
      roundRect(x + 0.5, y + 0.5, size - 1, size - 1, size * 0.06);
      ctx.strokeStyle = colors.line;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    // Jigsaw knob along an edge from (x1,y1) to (x2,y2); `dir` is +1/-1 (which side it bulges).
    function knobEdge(x1, y1, x2, y2, dir) {
      const dx = x2 - x1, dy = y2 - y1, nx = -dy * dir, ny = dx * dir;
      const at = (t, o) => [x1 + dx * t + nx * o, y1 + dy * t + ny * o];
      ctx.lineTo(...at(0.34, 0));
      ctx.bezierCurveTo(...at(0.4, 0), ...at(0.28, 0.2), ...at(0.4, 0.22));
      ctx.bezierCurveTo(...at(0.5, 0.24), ...at(0.5, 0.3), ...at(0.5, 0.3));
      ctx.bezierCurveTo(...at(0.5, 0.3), ...at(0.5, 0.24), ...at(0.6, 0.22));
      ctx.bezierCurveTo(...at(0.72, 0.2), ...at(0.6, 0), ...at(0.66, 0));
      ctx.lineTo(x2, y2);
    }

    // Seams between placed neighbours, drawn as jigsaw outlines on top of the finished area.
    function drawSeams(b) {
      const bd = layout.boards[b];
      const cw = bd.w / opts.cols, ch = bd.h / opts.rows;
      const placedAt = (c, r) => {
        const it = items.get(b * perBoard + r * opts.cols + c + 1);
        return it && it.placed;
      };
      ctx.save();
      ctx.strokeStyle = "rgba(0,0,0,.35)";
      ctx.lineWidth = Math.max(1, cw / 60);
      ctx.beginPath();
      for (let r = 0; r < opts.rows; r++) {
        for (let c = 0; c < opts.cols; c++) {
          if (c + 1 < opts.cols && placedAt(c, r) && placedAt(c + 1, r)) {
            const x = bd.x + (c + 1) * cw, y = bd.y + r * ch;
            ctx.moveTo(x, y);
            knobEdge(x, y, x, y + ch, (b + r + c) % 2 ? 1 : -1);
          }
          if (r + 1 < opts.rows && placedAt(c, r) && placedAt(c, r + 1)) {
            const x = bd.x + c * cw, y = bd.y + (r + 1) * ch;
            ctx.moveTo(x, y);
            knobEdge(x, y, x + cw, y, (b + r + c) % 2 ? -1 : 1);
          }
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    function draw() {
      if (!alive || !layout) return;
      const dpr = global.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, layout.width, layout.height);
      ctx.font = "600 13px system-ui, sans-serif";
      ctx.textBaseline = "alphabetic";
      const cell = layout.cell;

      for (let b = 0; b < opts.boards; b++) {
        const bd = layout.boards[b];
        ctx.fillStyle = colors.muted;
        ctx.fillText("Obrázek " + (b + 1), bd.x, bd.y - 6);
        if (!layout.solved) {
          ctx.fillStyle = colors.surface;
          roundRect(bd.x, bd.y, bd.w, bd.h, 6);
          ctx.fill();
          // Faint ghost of the whole picture (pieces joined) as a placement aid.
          ctx.save();
          roundRect(bd.x, bd.y, bd.w, bd.h, 6);
          ctx.clip();
          ctx.globalAlpha = opts.ghost;
          for (let i = 0; i < perBoard; i++) {
            const it = items.get(b * perBoard + i + 1), r = cellRect(b, i);
            ctx.drawImage(it.img, r.x, r.y, r.w + 0.5, r.h + 0.5);
          }
          ctx.restore();
          for (let i = 0; i < perBoard; i++) {
            const r = cellRect(b, i);
            ctx.strokeStyle = colors.line;
            ctx.setLineDash([4, 4]);
            ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
            ctx.setLineDash([]);
          }
        }
        // Placed pieces are plain, seamless rectangles; seams are added on top.
        for (let i = 0; i < perBoard; i++) {
          const it = items.get(b * perBoard + i + 1);
          if (!it.placed) continue;
          const r = cellRect(b, i);
          ctx.drawImage(it.img, r.x, r.y, r.w + 0.5, r.h + 0.5);
        }
        if (!layout.solved) drawSeams(b);
        else {
          ctx.strokeStyle = colors.accent; ctx.lineWidth = 2;
          roundRect(bd.x - 1, bd.y - 1, bd.w + 2, bd.h + 2, 4); ctx.stroke(); ctx.lineWidth = 1;
        }
      }

      if (!layout.solved) {
        // Tray background.
        const t = layout.tray;
        ctx.fillStyle = colors.surface;
        ctx.globalAlpha = 0.5;
        roundRect(t.x - 4, t.y - 4, t.cols * t.slot - 2, t.h, 8);
        ctx.fill();
        ctx.globalAlpha = 1;
        // Loose pieces (the dragged / held one last).
        for (const day of trayOrder) {
          const it = items.get(day);
          if (drag && drag.item === it) continue;
          drawPiece(it, it.x, it.y, cell, false);
        }
        if (drag) drawPiece(drag.item, drag.item.x, drag.item.y, cell, true);
        drawKeyboardFocus();
      }
    }

    function drawKeyboardFocus() {
      if (document.activeElement !== canvas || !canvas.matches(":focus-visible")) return;
      ctx.save();
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 3;
      if (kb.mode === "tray" && trayOrder.length) {
        const p = trayPos(Math.min(kb.trayIdx, trayOrder.length - 1));
        ctx.strokeRect(p.x - 2, p.y - 2, layout.cell + 4, layout.cell + 4);
      } else if (kb.mode === "board") {
        const r = cellRect(Math.floor(kb.cell / perBoard), kb.cell % perBoard);
        ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
        const it = items.get(kb.holding);
        if (it) { ctx.globalAlpha = 0.85; drawPiece(it, r.x + r.w * 0.1, r.y + r.h * 0.1, r.w * 0.8, true); }
      }
      ctx.restore();
    }

    // ---- animation -----------------------------------------------------------------------
    function tick() {
      raf = 0;
      let moving = false;
      items.forEach((it) => {
        if (drag && drag.item === it) return;
        const dx = it.tx - it.x, dy = it.ty - it.y;
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) { it.x = it.tx; it.y = it.ty; return; }
        it.x += dx * 0.28; it.y += dy * 0.28;
        moving = true;
      });
      draw();
      if (moving) raf = requestAnimationFrame(tick);
    }
    function redraw() {
      if (motion.matches) { items.forEach((it) => { if (!(drag && drag.item === it)) { it.x = it.tx; it.y = it.ty; } }); draw(); return; }
      if (!raf) raf = requestAnimationFrame(tick);
    }

    // ---- game logic ----------------------------------------------------------------------
    function place(it) {
      it.placed = true;
      trayOrder = trayOrder.filter((d) => d !== it.day);
      const placedCount = total - trayOrder.length;
      if (placedCount === total) {
        solved = true;
        computeLayout();
        resizeCanvasOnly();
        say("Hotovo, všechny čtyři obrázky jsou složené.");
        save();
        applyTargets(true);
        draw();
        finish(false);
        return;
      }
      save();
      applyTargets(false);
      redraw();
    }

    function finish(restored) {
      if (typeof opts.onSolved === "function") {
        try { opts.onSolved({ restored }); } catch (e) { console.error(e); }
      }
    }

    function resizeCanvasOnly() {
      const dpr = global.devicePixelRatio || 1;
      canvas.style.height = layout.height + "px";
      canvas.width = Math.round(layout.width * dpr);
      canvas.height = Math.round(layout.height * dpr);
    }

    // Returns true when the piece was snapped, false when it goes back to the tray.
    function tryDrop(it, cx, cy) {
      const r = cellRect(it.board, it.idx);
      const mx = r.x + r.w / 2, my = r.y + r.h / 2;
      if (Math.hypot(cx - mx, cy - my) <= r.w * SNAP) { place(it); say("Dílek " + it.day + " sedí."); return true; }
      return false;
    }

    // ---- pointer input -------------------------------------------------------------------
    function pos(e) {
      const rect = canvas.getBoundingClientRect();
      return { x: (e.clientX - rect.left) * (layout.width / rect.width), y: (e.clientY - rect.top) * (layout.height / rect.height) };
    }
    function hitTray(p) {
      for (let i = trayOrder.length - 1; i >= 0; i--) {
        const it = items.get(trayOrder[i]);
        if (p.x >= it.x && p.x <= it.x + layout.cell && p.y >= it.y && p.y <= it.y + layout.cell) return it;
      }
      return null;
    }
    function onDown(e) {
      if (solved || drag || (e.pointerType === "mouse" && e.button !== 0)) return;
      const p = pos(e), it = hitTray(p);
      if (!it) return;
      e.preventDefault();
      canvas.focus({ preventScroll: true });
      drag = { item: it, dx: p.x - it.x, dy: p.y - it.y, pointerId: e.pointerId };
      kb.holding = null; kb.mode = "tray";
      canvas.setPointerCapture(e.pointerId);
      draw();
    }
    function onMove(e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const p = pos(e);
      drag.item.x = p.x - drag.dx; drag.item.y = p.y - drag.dy;
      draw();
    }
    function onUp(e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const it = drag.item;
      drag = null;
      const cx = it.x + layout.cell / 2, cy = it.y + layout.cell / 2;
      if (e.type === "pointercancel" || !tryDrop(it, cx, cy)) {
        // Back to its slot in the tray.
        applyTargets(false);
        redraw();
      }
    }

    // ---- keyboard input ------------------------------------------------------------------
    function onKey(e) {
      if (solved) return;
      const k = e.key;
      const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (kb.mode === "tray") {
        if (!trayOrder.length) return;
        let i = Math.min(kb.trayIdx, trayOrder.length - 1);
        if (arrows[k]) {
          const [dx, dy] = arrows[k];
          i = Math.max(0, Math.min(trayOrder.length - 1, i + dx + dy * layout.tray.cols));
        } else if (k === "Home") i = 0;
        else if (k === "End") i = trayOrder.length - 1;
        else if (k === "Enter" || k === " ") {
          kb.holding = trayOrder[i]; kb.mode = "board";
          const it = items.get(kb.holding);
          kb.cell = it.board * perBoard; // start on the first cell of its board
          e.preventDefault();
          say("Dílek " + it.day + " zvednut. Vyberte políčko šipkami a potvrďte Enterem.");
          redraw();
          return;
        } else return;
        e.preventDefault();
        kb.trayIdx = i;
        say("Dílek " + trayOrder[i] + ", " + (i + 1) + " z " + trayOrder.length + ".");
        redraw();
        return;
      }
      const cells = opts.boards * perBoard;
      if (arrows[k]) {
        const [dx, dy] = arrows[k];
        kb.cell = Math.max(0, Math.min(cells - 1, kb.cell + dx + dy * opts.cols));
      } else if (k === "PageUp") kb.cell = Math.max(0, kb.cell - perBoard);
      else if (k === "PageDown") kb.cell = Math.min(cells - 1, kb.cell + perBoard);
      else if (k === "Escape") { kb.mode = "tray"; kb.holding = null; say("Zrušeno."); redraw(); e.preventDefault(); return; }
      else if (k === "Enter" || k === " ") {
        e.preventDefault();
        const it = items.get(kb.holding);
        const target = Math.floor(kb.cell / perBoard) * 1000 + (kb.cell % perBoard);
        if (it && target === it.board * 1000 + it.idx) {
          kb.mode = "tray"; kb.holding = null;
          place(it);
          if (!solved) say("Dílek " + it.day + " sedí.");
        } else say("Sem dílek nepatří, zkuste jiné políčko.");
        return;
      } else return;
      e.preventDefault();
      say("Deska " + (Math.floor(kb.cell / perBoard) + 1) + ", políčko " + (kb.cell % perBoard + 1) + ".");
      redraw();
    }

    // ---- setup / teardown ----------------------------------------------------------------
    function reset() {
      forget();
      solved = false;
      items.forEach((it) => { it.placed = false; });
      trayOrder = shuffle();
      kb = { mode: "tray", trayIdx: 0, cell: 0, holding: null };
      save();
      resize();
    }

    function refresh() { readColors(); draw(); }

    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => resize()) : null;
    const onScheme = () => refresh();
    const dark = global.matchMedia("(prefers-color-scheme: dark)");

    function start() {
      const saved = load();
      if (saved) {
        saved.placed.forEach((d) => { items.get(d).placed = true; });
        trayOrder = saved.tray.slice();
        solved = !!saved.solved && trayOrder.length === 0;
      } else {
        trayOrder = shuffle();
      }
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointermove", onMove);
      canvas.addEventListener("pointerup", onUp);
      canvas.addEventListener("pointercancel", onUp);
      canvas.addEventListener("keydown", onKey);
      canvas.addEventListener("focus", draw);
      canvas.addEventListener("blur", draw);
      if (ro) ro.observe(container); else global.addEventListener("resize", resize);
      dark.addEventListener && dark.addEventListener("change", onScheme);
      resize();
      if (solved) finish(true);
    }

    // Load all images first; a failed one aborts with a message instead of a broken board.
    const byDay = new Map();
    (opts.pieces || []).forEach((p) => byDay.set(Number(p.day), p.src));
    status.textContent = "Načítám dílky…";
    Promise.all([...Array(total).keys()].map((n) => {
      const day = n + 1, src = byDay.get(day);
      return new Promise((resolve, reject) => {
        if (!src) { reject(new Error("missing piece for day " + day)); return; }
        const img = new Image();
        img.onload = () => resolve({ day, img });
        img.onerror = () => reject(new Error("cannot load piece " + day));
        img.src = src;
      });
    })).then((loaded) => {
      if (!alive) return;
      loaded.forEach(({ day, img }) => {
        const c = cellOf(day);
        items.set(day, { day, img, board: c.board, idx: c.idx, placed: false });
      });
      status.textContent = "";
      start();
    }).catch((err) => {
      console.error(err);
      status.textContent = "Puzzle se nepodařilo načíst.";
    });

    return {
      reset,
      refresh,
      destroy() {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        if (ro) ro.disconnect(); else global.removeEventListener("resize", resize);
        dark.removeEventListener && dark.removeEventListener("change", onScheme);
        canvas.remove(); status.remove(); help.remove();
        container.classList.remove("puzzle");
      },
    };
  }

  global.mountPuzzle = mountPuzzle;
})(window);
