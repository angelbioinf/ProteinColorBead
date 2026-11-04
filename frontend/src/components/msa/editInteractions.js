import { useCallback, useMemo, useRef, useState } from "react";
import { GAP, clampOffset, moveBlock, moveRange, moveRows } from "@/lib/alignmentEditor";

const insideSel = (sel, r, c) => sel && r >= sel.r0 && r <= sel.r1 && c >= sel.c0 && c <= sel.c1;
const rectSelection = (a, b, al) =>
  a.zone === "ruler"
    ? { r0: 0, r1: al.num_sequences - 1, c0: Math.min(a.c, b.c), c1: Math.max(a.c, b.c) }
    : { r0: Math.min(a.r, b.r), r1: Math.max(a.r, b.r), c0: Math.min(a.c, b.c), c1: Math.max(a.c, b.c) };

// Edit-mode pointer handling. Plain drag on a residue moves it (or the whole selected block when the
// residue is selected); Shift+drag draws a rectangle; dragging an identifier reorders rows.
// On identifiers/row handles only: Ctrl/Cmd+click toggles a row, Shift+click selects a consecutive range.
export function useEditInteractions({ alignment, layout, selection, onSelect, onEdit, locate, scrollRef }) {
  const dragRef = useRef(null);
  const rafRef = useRef(0);
  const [preview, setPreview] = useState(null);
  // Selected rows are stored by original row index (`order` value), so they survive reorders and undo/redo.
  const [rowKeys, setRowKeys] = useState([]);
  const rowAnchor = useRef(null);
  const selectedRows = useMemo(() => {
    const keys = new Set(rowKeys);
    return (alignment.order || []).reduce((acc, k, i) => (keys.has(k) ? [...acc, i] : acc), []);
  }, [alignment, rowKeys]);
  const clearRows = useCallback(() => setRowKeys([]), []);

  const contentX = (clientX) => clientX - scrollRef.current.getBoundingClientRect().left + scrollRef.current.scrollLeft;
  const pointerX = (e) => contentX(e.clientX);
  const pointerRow = (e) => {
    const sc = scrollRef.current;
    const y = e.clientY - sc.getBoundingClientRect().top + sc.scrollTop - layout.rulerH;
    return Math.max(0, Math.min(alignment.num_sequences - 1, Math.floor(y / layout.cellH)));
  };

  // Snap the block offset to whole columns from the pointer position in content coordinates.
  const updateBlock = (g) => {
    const raw = Math.round((contentX(g.clientX) - g.x0) / layout.cellW);
    const d = clampOffset(raw, g.range);
    const blocked = raw !== d;
    if (d !== g.d || blocked !== g.blocked) {
      Object.assign(g, { d, blocked });
      setPreview({ kind: "block", block: g.block, d, blocked, al: moveBlock(alignment, g.block, d) });
    }
  };

  // Velocity in [-1, 1] when the pointer is inside an edge zone and has been dragged towards that edge (>= 4 px).
  const EDGE = 48;
  const edgeV = (pos, lo, hi, moved) => {
    if (pos < lo + EDGE && moved <= -4) return -Math.min(1, (lo + EDGE - pos) / EDGE);
    if (pos > hi - EDGE && moved >= 4) return Math.min(1, (pos - (hi - EDGE)) / EDGE);
    return 0;
  };
  const step = (v) => (Math.round(v * 22) || Math.sign(v));

  // Rectangle selection follows the pointer, clamped to the visible grid so it extends while auto-scrolling.
  const updateRect = (g) => {
    const sc = scrollRef.current;
    const rect = sc.getBoundingClientRect();
    const cx = Math.max(rect.left + layout.labelW + 1, Math.min(rect.left + sc.clientWidth - 1, g.clientX));
    const cy = Math.max(rect.top + (g.anchor.zone === "ruler" ? 1 : layout.rulerH + 1), Math.min(rect.top + sc.clientHeight - 1, g.clientY));
    const h = locate({ clientX: cx, clientY: cy });
    if (h && (h.zone === "grid" || h.zone === "ruler")) onSelect(rectSelection(g.anchor, h, alignment));
  };
  // The group follows the grabbed row; nothing moves until the pointer leaves the starting row.
  const updateRow = (g) => {
    const p = pointerRow(g);
    const k = g.rows.length;
    const to = p === g.start ? null : Math.max(0, Math.min(alignment.num_sequences - k, p - g.grab));
    if (to !== g.to) {
      g.to = to;
      const dest = to === null ? g.rows : g.rows.map((_, i) => to + i);
      setPreview({ kind: "row", rows: dest, al: to === null ? alignment : moveRows(alignment, g.rows, to) });
    }
  };

  // Drag Auto-Scroll. Blocks: horizontal while they can still move that way. Rectangle selection: both directions.
  // Row reordering: vertical. Armed only after a deliberate drag towards the edge, so a press never scrolls.
  const autoScroll = () => {
    const g = dragRef.current;
    const sc = scrollRef.current;
    if (!g || !sc) return;
    const rect = sc.getBoundingClientRect();
    const left = rect.left + layout.labelW;
    const right = rect.left + sc.clientWidth;
    if (g.kind === "rect" || g.kind === "row") {
      const vx = g.kind === "rect" ? edgeV(g.clientX, left, right, g.clientX - g.clientX0) : 0;
      const vy = g.kind === "row" || g.anchor.zone !== "ruler" ? edgeV(g.clientY, rect.top + layout.rulerH, rect.top + sc.clientHeight, g.clientY - g.clientY0) : 0;
      const bx = sc.scrollLeft;
      const by = sc.scrollTop;
      if (vx) sc.scrollLeft = bx + step(vx);
      if (vy) sc.scrollTop = by + step(vy);
      if (sc.scrollLeft !== bx || sc.scrollTop !== by) (g.kind === "rect" ? updateRect : updateRow)(g);
      rafRef.current = requestAnimationFrame(autoScroll);
      return;
    }
    const towards = g.clientX - g.clientX0;
    let v = 0;
    let atLimit = false;
    if (g.clientX < left + EDGE && towards <= -4) {
      if (g.d > g.range.lo) v = -Math.min(1, (left + EDGE - g.clientX) / EDGE);
      else atLimit = true;
    } else if (g.clientX > right - EDGE && towards >= 4) {
      if (g.d < g.range.hi) v = Math.min(1, (g.clientX - (right - EDGE)) / EDGE);
      else atLimit = true;
    }
    if (v) {
      const before = sc.scrollLeft;
      sc.scrollLeft = before + step(v);
      if (sc.scrollLeft !== before) updateBlock(g);
    } else if (atLimit) {
      // Keep the blocked destination fully visible.
      const c0 = g.block.c0 + g.d;
      const c1 = g.block.c1 + g.d;
      const minS = layout.labelW + (c1 + 1) * layout.cellW - sc.clientWidth;
      const maxS = c0 * layout.cellW;
      if (sc.scrollLeft < minS) sc.scrollLeft = Math.min(maxS, Math.ceil(minS));
      else if (sc.scrollLeft > maxS) sc.scrollLeft = Math.max(minS, Math.floor(maxS));
      updateBlock(g);
    }
    rafRef.current = requestAnimationFrame(autoScroll);
  };

  const cancel = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    dragRef.current = null;
    setPreview(null);
  }, []);

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const h = locate(e);
    if (!h || h.zone === "corner") return;
    scrollRef.current.setPointerCapture?.(e.pointerId);
    const startLoop = () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(autoScroll);
    };
    const pos = { clientX: e.clientX, clientY: e.clientY, clientX0: e.clientX, clientY0: e.clientY };
    if (h.zone === "label") {
      const key = alignment.order[h.r];
      if (e.ctrlKey || e.metaKey) {
        setRowKeys((ks) => (ks.includes(key) ? ks.filter((x) => x !== key) : [...ks, key]));
        rowAnchor.current = key;
        return;
      }
      if (e.shiftKey) {
        const a = alignment.order.indexOf(rowAnchor.current);
        const from = a < 0 ? h.r : a;
        const [lo, hi] = from < h.r ? [from, h.r] : [h.r, from];
        setRowKeys(alignment.order.slice(lo, hi + 1));
        if (a < 0) rowAnchor.current = key;
        return;
      }
      const inGroup = rowKeys.includes(key);
      const rows = inGroup ? selectedRows : [h.r];
      if (!inGroup) setRowKeys([key]);
      onSelect(null);
      rowAnchor.current = key;
      dragRef.current = { kind: "row", rows, grab: rows.indexOf(h.r), start: h.r, to: null, collapse: inGroup && rows.length > 1 ? key : null, ...pos };
      setPreview({ kind: "row", rows, al: alignment });
      startLoop();
      return;
    }
    setRowKeys([]);
    if (e.shiftKey && (h.zone === "ruler" || (h.zone === "grid" && h.inside))) {
      dragRef.current = { kind: "rect", anchor: h, ...pos };
      onSelect(rectSelection(h, h, alignment));
      startLoop();
      return;
    }
    if (h.zone !== "grid" || !h.inside) return;
    const residue = alignment.sequences[h.r][h.c] !== GAP;
    if (!residue) {
      onSelect(null);
      return;
    }
    const fromSel = insideSel(selection, h.r, h.c);
    const block = fromSel ? selection : { r0: h.r, r1: h.r, c0: h.c, c1: h.c };
    if (!fromSel) onSelect(null);
    dragRef.current = { kind: "block", block, fromSel, range: moveRange(alignment, block), x0: pointerX(e), clientX: e.clientX, clientX0: e.clientX, d: 0, blocked: false };
    setPreview({ kind: "block", block, d: 0, blocked: false, al: alignment });
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(autoScroll);
  };

  const onPointerMove = (e) => {
    const g = dragRef.current;
    if (!g) return false;
    g.clientX = e.clientX;
    g.clientY = e.clientY;
    if (g.kind === "rect") updateRect(g);
    else if (g.kind === "block") updateBlock(g);
    else if (g.kind === "row") updateRow(g);
    return true;
  };

  const onPointerUp = () => {
    const g = dragRef.current;
    cancel();
    if (!g) return;
    if (g.kind === "block" && g.d !== 0) {
      const b = g.block;
      onEdit(moveBlock(alignment, b, g.d), g.fromSel ? { ...b, c0: b.c0 + g.d, c1: b.c1 + g.d } : null);
    } else if (g.kind === "row" && g.to !== null) {
      const next = moveRows(alignment, g.rows, g.to);
      if (next !== alignment) onEdit(next, null);
    } else if (g.kind === "row" && g.collapse !== null) {
      setRowKeys([g.collapse]);
    }
  };

  return { preview, selectedRows, clearRows, onPointerDown, onPointerMove, onPointerUp, cancel, dragging: () => !!dragRef.current };
}
