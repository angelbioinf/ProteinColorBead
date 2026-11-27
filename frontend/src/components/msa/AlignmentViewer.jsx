import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { setupCanvas } from "@/lib/renderer";
import { drawViewer, hitTest, viewerLayout } from "./viewerDraw";
import { drawWrapped, hitTestWrapped, wrappedLayout } from "./viewerWrapped";
import { drawEditOverlay } from "./editOverlay";
import { useEditInteractions } from "./editInteractions";
import { ViewerTooltip } from "./ViewerTooltip";
import { TrackTooltip } from "./TrackTooltip";
import { colorMap, columnCounts, updateCounts } from "@/lib/composition";

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
const clampZoom = (z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));

function selectionFrom(a, b, al) {
  if (a.zone === "ruler") return { r0: 0, r1: al.num_sequences - 1, c0: Math.min(a.c, b.c), c1: Math.max(a.c, b.c) };
  if (a.zone === "label") return { r0: Math.min(a.r, b.r), r1: Math.max(a.r, b.r), c0: 0, c1: al.length - 1 };
  return { r0: Math.min(a.r, b.r), r1: Math.max(a.r, b.r), c0: Math.min(a.c, b.c), c1: Math.max(a.c, b.c) };
}

export const AlignmentViewer = forwardRef(function AlignmentViewer({ alignment, spec, settings, selection, onSelect, zoom, onZoom, editMode = false, onEdit, onRowSelection }, ref) {
  const scrollRef = useRef(null);
  const canvasRef = useRef(null);
  const anchorRef = useRef(null);
  const dragRef = useRef(null);
  const rafRef = useRef(0);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState(null);
  // Edit mode always uses the continuous layout; the wrapped preference in settings is kept for View mode.
  const wrapped = !editMode && settings.layout === "wrapped";
  const layout = useMemo(() => {
    const base = viewerLayout(alignment, settings, zoom);
    return wrapped ? wrappedLayout(base, alignment, settings) : base;
  }, [alignment, settings, zoom, wrapped]);
  const locate = (e) => {
    const sc = scrollRef.current;
    const rect = sc.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    if (mx > sc.clientWidth || my > sc.clientHeight) return null;
    return (layout.wrapped ? hitTestWrapped : hitTest)(layout, alignment, mx, my, sc.scrollLeft, sc.scrollTop);
  };
  const edit = useEditInteractions({ alignment, layout, selection, onSelect, onEdit, locate, scrollRef });
  const preview = editMode ? edit.preview : null;
  // Property Barcode counts always follow the displayed alignment; drag previews update only the rows that changed.
  const trackOn = !!settings.show_property_track;
  const baseCounts = useMemo(() => (trackOn ? columnCounts(alignment.sequences, alignment.length) : null), [trackOn, alignment]);
  const counts = useMemo(() => (baseCounts && preview?.al && preview.al !== alignment ? updateCounts(baseCounts, alignment, preview.al) : baseCounts),
    [baseCounts, preview, alignment]);
  const stateRef = useRef({});
  stateRef.current = { counts, layout, alignment: preview?.al || alignment, spec, settings, selection: preview?.kind === "block" ? null : selection, hover, size, zoom, editMode, preview, rows: preview?.kind === "row" ? preview.rows : edit.selectedRows };

  const draw = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const st = stateRef.current;
      const sc = scrollRef.current;
      if (!sc || !canvasRef.current || !st.size.w) return;
      const ctx = setupCanvas(canvasRef.current, st.size.w, st.size.h);
      const o = { w: sc.clientWidth, h: sc.clientHeight, sx: sc.scrollLeft, sy: sc.scrollTop, L: st.layout, al: st.alignment, spec: st.spec, s: st.settings, sel: st.selection, hover: st.hover, counts: st.counts, cmap: colorMap(st.settings) };
      (st.layout.wrapped ? drawWrapped : drawViewer)(ctx, o);
      if (st.editMode) drawEditOverlay(ctx, { ...o, preview: st.preview, rows: st.rows });
    });
  }, []);

  useEffect(() => {
    const sc = scrollRef.current;
    const ro = new ResizeObserver(() => setSize({ w: sc.clientWidth, h: sc.clientHeight }));
    ro.observe(sc);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const a = anchorRef.current;
    const sc = scrollRef.current;
    if (a && sc) {
      sc.scrollLeft = a.col * layout.cellW - (a.mx - layout.labelW);
      sc.scrollTop = a.fy !== undefined ? a.fy * layout.contentH - a.my : a.row * layout.cellH - (a.my - layout.rulerH);
      anchorRef.current = null;
    }
  }, [layout]);

  useEffect(draw, [draw, layout, alignment, spec, settings, selection, hover, size, editMode, preview, edit.selectedRows, counts]);
  useEffect(() => { if (!editMode) { edit.cancel(); edit.clearRows(); } }, [editMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomAt = useCallback((factor, mx, my) => {
    const { layout: L, zoom: z } = stateRef.current;
    const sc = scrollRef.current;
    const next = clampZoom(z * factor);
    if (next === z) return;
    anchorRef.current = { col: (sc.scrollLeft + mx - L.labelW) / L.cellW, row: (sc.scrollTop + my - L.rulerH) / L.cellH, mx, my,
      fy: L.wrapped ? (sc.scrollTop + my) / L.contentH : undefined };
    onZoom(next);
  }, [onZoom]);

  useEffect(() => {
    const sc = scrollRef.current;
    const onWheel = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const rect = sc.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0025), e.clientX - rect.left, e.clientY - rect.top);
    };
    sc.addEventListener("wheel", onWheel, { passive: false });
    return () => sc.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  useEffect(() => { onRowSelection?.(edit.selectedRows); }, [edit.selectedRows, onRowSelection]);
  useImperativeHandle(ref, () => ({
    clearRows: edit.clearRows,
    zoomBy: (f) => {
      const sc = scrollRef.current;
      const L = stateRef.current.layout;
      zoomAt(f, L.labelW + (sc.clientWidth - L.labelW) / 2, L.rulerH + (sc.clientHeight - L.rulerH) / 2);
    },
    reset: () => {
      onZoom(1);
      onSelect(null);
      scrollRef.current.scrollTo({ left: 0, top: 0 });
    },
  }), [zoomAt, onZoom, onSelect, edit.clearRows]);

  const onMouseDown = (e) => {
    if (e.button !== 0) return;
    const h = locate(e);
    if (!h || h.zone === "corner" || h.zone === "track" || (h.zone === "grid" && !h.inside)) return;
    dragRef.current = h;
    onSelect(selectionFrom(h, h, alignment));
  };
  const onMouseMove = (e) => {
    const h = locate(e);
    setHover(h && (h.zone === "grid" || h.zone === "track") && !dragRef.current ? h : null);
    if (dragRef.current && h && e.buttons & 1) onSelect(selectionFrom(dragRef.current, h, alignment));
  };
  const endDrag = () => (dragRef.current = null);

  const [cursor, setCursor] = useState("default");
  const onEditMove = (e) => {
    if (edit.onPointerMove(e)) {
      setHover(null);
      return;
    }
    const h = locate(e);
    setHover(h && ((h.zone === "grid" && h.inside) || h.zone === "track") ? h : null);
    const residue = h && h.zone === "grid" && h.inside && alignment.sequences[h.r][h.c] !== "-";
    setCursor(h?.zone === "label" ? "ns-resize" : e.shiftKey ? "crosshair" : residue ? "grab" : "default");
  };
  const onKeyDown = (e) => {
    if (e.key !== "Escape") return;
    if (editMode && edit.dragging()) edit.cancel();
    else {
      onSelect(null);
      edit.clearRows();
    }
  };
  useEffect(() => {
    if (!editMode) return undefined;
    const onEsc = (e) => {
      if (e.key !== "Escape" || scrollRef.current?.parentElement?.contains(document.activeElement)) return;
      if (edit.dragging()) edit.cancel();
      else {
        onSelect(null);
        edit.clearRows();
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [editMode, edit, onSelect]);
  const handlers = editMode
    ? { onPointerDown: edit.onPointerDown, onPointerMove: onEditMove, onPointerUp: edit.onPointerUp, onPointerCancel: edit.cancel, onContextMenu: (e) => e.preventDefault(), onMouseLeave: () => setHover(null) }
    : { onMouseDown, onMouseMove, onMouseUp: endDrag, onMouseLeave: () => { endDrag(); setHover(null); } };

  return (
    <div className="relative h-full w-full overflow-hidden" data-testid="alignment-viewer" data-mode={editMode ? "edit" : "view"} data-layout={layout.wrapped ? "wrapped" : "continuous"}
      data-blocks={layout.wrapped ? layout.blocks.length : 1}
      data-selected-rows={editMode ? edit.selectedRows.map((i) => alignment.ids[i]).join(",") : ""}
      tabIndex={0} onKeyDown={onKeyDown}>
      <canvas ref={canvasRef} className="absolute left-0 top-0" data-testid="alignment-canvas" />
      <div ref={scrollRef} className="viewer-scroll absolute inset-0 overflow-auto" data-testid="alignment-scroll-container"
        style={editMode ? { cursor: edit.dragging() ? "grabbing" : cursor, touchAction: "none" } : undefined}
        onScroll={draw} {...handlers}>
        <div style={{ width: layout.contentW, height: layout.contentH }} />
      </div>
      {!preview && <TrackTooltip hover={hover} counts={counts} n={alignment.num_sequences} width={size.w} numberingStart={Math.round(settings.numbering_start ?? 1)} length={alignment.length} />}
      {!preview && <ViewerTooltip hover={hover} alignment={alignment} spec={spec} width={size.w} numberingStart={Math.round(settings.numbering_start ?? 1)} />}
    </div>
  );
});
