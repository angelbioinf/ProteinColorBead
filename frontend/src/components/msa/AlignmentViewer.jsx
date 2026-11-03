import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { setupCanvas } from "@/lib/renderer";
import { drawViewer, hitTest, viewerLayout } from "./viewerDraw";
import { ViewerTooltip } from "./ViewerTooltip";

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
const clampZoom = (z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));

function selectionFrom(a, b, al) {
  if (a.zone === "ruler") return { r0: 0, r1: al.num_sequences - 1, c0: Math.min(a.c, b.c), c1: Math.max(a.c, b.c) };
  if (a.zone === "label") return { r0: Math.min(a.r, b.r), r1: Math.max(a.r, b.r), c0: 0, c1: al.length - 1 };
  return { r0: Math.min(a.r, b.r), r1: Math.max(a.r, b.r), c0: Math.min(a.c, b.c), c1: Math.max(a.c, b.c) };
}

export const AlignmentViewer = forwardRef(function AlignmentViewer({ alignment, spec, settings, selection, onSelect, zoom, onZoom }, ref) {
  const scrollRef = useRef(null);
  const canvasRef = useRef(null);
  const anchorRef = useRef(null);
  const dragRef = useRef(null);
  const rafRef = useRef(0);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState(null);
  const layout = useMemo(() => viewerLayout(alignment, settings, zoom), [alignment, settings, zoom]);
  const stateRef = useRef({});
  stateRef.current = { layout, alignment, spec, settings, selection, hover, size, zoom };

  const draw = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const st = stateRef.current;
      const sc = scrollRef.current;
      if (!sc || !canvasRef.current || !st.size.w) return;
      const ctx = setupCanvas(canvasRef.current, st.size.w, st.size.h);
      drawViewer(ctx, { w: sc.clientWidth, h: sc.clientHeight, sx: sc.scrollLeft, sy: sc.scrollTop, L: st.layout, al: st.alignment, spec: st.spec, s: st.settings, sel: st.selection, hover: st.hover });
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
      sc.scrollTop = a.row * layout.cellH - (a.my - layout.rulerH);
      anchorRef.current = null;
    }
  }, [layout]);

  useEffect(draw, [draw, layout, alignment, spec, settings, selection, hover, size]);

  const zoomAt = useCallback((factor, mx, my) => {
    const { layout: L, zoom: z } = stateRef.current;
    const sc = scrollRef.current;
    const next = clampZoom(z * factor);
    if (next === z) return;
    anchorRef.current = { col: (sc.scrollLeft + mx - L.labelW) / L.cellW, row: (sc.scrollTop + my - L.rulerH) / L.cellH, mx, my };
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

  useImperativeHandle(ref, () => ({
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
  }), [zoomAt, onZoom, onSelect]);

  const locate = (e) => {
    const sc = scrollRef.current;
    const rect = sc.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    if (mx > sc.clientWidth || my > sc.clientHeight) return null;
    return hitTest(layout, alignment, mx, my, sc.scrollLeft, sc.scrollTop);
  };

  const onMouseDown = (e) => {
    if (e.button !== 0) return;
    const h = locate(e);
    if (!h || h.zone === "corner" || (h.zone === "grid" && !h.inside)) return;
    dragRef.current = h;
    onSelect(selectionFrom(h, h, alignment));
  };
  const onMouseMove = (e) => {
    const h = locate(e);
    setHover(h && h.zone === "grid" && !dragRef.current ? h : null);
    if (dragRef.current && h && e.buttons & 1) onSelect(selectionFrom(dragRef.current, h, alignment));
  };
  const endDrag = () => (dragRef.current = null);

  return (
    <div className="relative h-full w-full overflow-hidden" data-testid="alignment-viewer"
      tabIndex={0} onKeyDown={(e) => e.key === "Escape" && onSelect(null)}>
      <canvas ref={canvasRef} className="absolute left-0 top-0" data-testid="alignment-canvas" />
      <div ref={scrollRef} className="viewer-scroll absolute inset-0 overflow-auto" data-testid="alignment-scroll-container"
        onScroll={draw} onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseUp={endDrag}
        onMouseLeave={() => { endDrag(); setHover(null); }}>
        <div style={{ width: layout.contentW, height: layout.contentH }} />
      </div>
      <ViewerTooltip hover={hover} alignment={alignment} spec={spec} width={size.w} numberingStart={Math.round(settings.numbering_start ?? 1)} />
    </div>
  );
});
