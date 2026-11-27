import { drawGroups, neutralSet, pushPoint } from "@/lib/renderer";
import { fontCss } from "@/lib/settings";
import { drawTrack, drawTrackLabel, trackDims } from "./propertyTrack";

export const BASE_UNIT_PX = 36; // 1 pt == 1 px at 100% zoom (cell = 36 pt in the reference figure)
export const CONNECTOR_COLORS = { gray: "#808080", black: "#000000" };
export const CONNECTOR_LINE_PT = 0.5;
export const LABEL_FONT = '"IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';
export const MONO = '"IBM Plex Mono", Menlo, monospace';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let measureCtx;

export function viewerLayout(al, s, zoom) {
  const u = BASE_UNIT_PX * zoom;
  const cellW = u * s.h_spacing;
  const cellH = u * s.v_spacing;
  const labelPx = s.label_size * 1.2;
  let labelW = 0;
  if (s.show_labels) {
    measureCtx = measureCtx || document.createElement("canvas").getContext("2d");
    measureCtx.font = `${labelPx}px ${LABEL_FONT}`;
    let m = 0;
    for (const id of al.ids) m = Math.max(m, measureCtx.measureText(id).width);
    labelW = Math.min(Math.ceil(m) + 28, 340);
  }
  const rulerH = s.show_numbering ? 30 : 0;
  const { trackGap, trackH } = trackDims(s, u);
  return { u, cellW, cellH, labelPx, labelW, rulerH, trackGap, trackH, contentW: labelW + al.length * cellW + 12,
    contentH: rulerH + al.num_sequences * cellH + (trackH ? trackGap + trackH : 0) + 12 };
}

export function hitTest(L, al, mx, my, sx, sy) {
  const c = Math.floor((mx - L.labelW + sx) / L.cellW);
  const r = Math.floor((my - L.rulerH + sy) / L.cellH);
  const yt = my - L.rulerH + sy - al.num_sequences * L.cellH - L.trackGap;
  if (L.trackH && my >= L.rulerH && yt >= 0 && yt < L.trackH) {
    const zone = mx >= L.labelW && c >= 0 && c < al.length ? "track" : "corner";
    return { zone, inside: false, mx, my, r: al.num_sequences - 1, c: clamp(c, 0, al.length - 1) };
  }
  const zone = mx < L.labelW ? (my < L.rulerH ? "corner" : "label") : my < L.rulerH ? "ruler" : "grid";
  const inside = c >= 0 && c < al.length && r >= 0 && r < al.num_sequences;
  return { zone, inside, mx, my, r: clamp(r, 0, al.num_sequences - 1), c: clamp(c, 0, al.length - 1) };
}

export function tickStep(interval, cellW) {
  const mults = [1, 2, 5, 10, 20, 50, 100, 200, 500];
  for (const m of mults) if (interval * m * cellW >= 42) return interval * m;
  return interval * 1000;
}

export function truncate(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

function drawRuler(ctx, o, c0, c1, X) {
  const { L, w, s, sel } = o;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(L.labelW, 0, w - L.labelW, L.rulerH);
  if (sel) {
    ctx.fillStyle = "#DBEAFE";
    ctx.fillRect(X(sel.c0) - L.cellW / 2, 0, (sel.c1 - sel.c0 + 1) * L.cellW, L.rulerH);
  }
  const step = tickStep(Math.max(1, s.numbering_interval), L.cellW);
  const start = Math.round(s.numbering_start ?? 1); // displayed label of column 0
  ctx.strokeStyle = "#94A3B8";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = c0; c <= c1; c++) {
    const major = (start + c) % step === 0 || c === 0;
    if (!major && L.cellW < 5) continue;
    const x = Math.round(X(c)) + 0.5;
    ctx.moveTo(x, L.rulerH - (major ? 9 : 4));
    ctx.lineTo(x, L.rulerH);
  }
  ctx.stroke();
  ctx.font = `10.5px ${MONO}`;
  ctx.fillStyle = "#334155";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let c = c0; c <= c1; c++) if ((start + c) % step === 0 || c === 0) ctx.fillText(String(start + c), X(c), 11);
  ctx.fillStyle = "#E2E8F0";
  ctx.fillRect(L.labelW, L.rulerH - 1, w - L.labelW, 1);
}

function drawLabels(ctx, o, r0, r1, Y) {
  const { L, h, al, sel } = o;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, L.rulerH, L.labelW, h - L.rulerH);
  const px = Math.min(L.labelPx, L.cellH * 0.85);
  if (px >= 5) {
    ctx.font = `${px}px ${LABEL_FONT}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (let r = r0; r <= r1; r++) {
      const isSel = sel && r >= sel.r0 && r <= sel.r1;
      if (isSel) {
        ctx.fillStyle = "#EFF6FF";
        ctx.fillRect(0, Y(r) - L.cellH / 2, L.labelW, L.cellH);
      }
      ctx.fillStyle = isSel ? "#1D4ED8" : "#1E293B";
      ctx.fillText(truncate(ctx, al.ids[r], L.labelW - 22), 12, Y(r));
    }
  }
  ctx.fillStyle = "#E2E8F0";
  ctx.fillRect(L.labelW - 1, L.rulerH, 1, h - L.rulerH);
}

export function drawViewer(ctx, o) {
  const { w, h, sx, sy, L, al, spec, s, sel, hover } = o;
  const { cellW, cellH, labelW, rulerH, u } = L;
  ctx.fillStyle = s.background;
  ctx.fillRect(0, 0, w, h);
  const c0 = Math.max(0, Math.floor(sx / cellW) - 1);
  const c1 = Math.min(al.length - 1, Math.ceil((sx + w - labelW) / cellW) + 1);
  const r0 = Math.max(0, Math.floor(sy / cellH) - 1);
  const r1 = Math.min(al.num_sequences - 1, Math.ceil((sy + h - rulerH) / cellH) + 1);
  const X = (c) => labelW + (c + 0.5) * cellW - sx;
  const Y = (r) => rulerH + (r + 0.5) * cellH - sy;

  ctx.save();
  ctx.beginPath();
  ctx.rect(labelW, rulerH, w - labelW, h - rulerH);
  ctx.clip();
  if (hover?.inside) {
    ctx.fillStyle = "rgba(37,99,235,0.07)";
    ctx.fillRect(X(hover.c) - cellW / 2, rulerH, cellW, h);
    ctx.fillRect(labelW, Y(hover.r) - cellH / 2, w, cellH);
  }
  const groups = new Map();
  for (let r = r0; r <= r1; r++) {
    const seq = al.sequences[r];
    const y = Y(r);
    for (let c = c0; c <= c1; c++) pushPoint(groups, seq[c], X(c), y);
  }
  if (s.connector_line !== "none" && al.length > 1) {
    // Sequence connector: thin line through symbol centres, behind all symbols (0.5 pt at reference scale).
    ctx.strokeStyle = CONNECTOR_COLORS[s.connector_line];
    ctx.lineWidth = (CONNECTOR_LINE_PT / spec.pt_per_unit) * u;
    ctx.lineCap = "butt";
    ctx.beginPath();
    for (let r = r0; r <= r1; r++) {
      ctx.moveTo(X(0), Y(r));
      ctx.lineTo(X(al.length - 1), Y(r));
    }
    ctx.stroke();
  }
  drawGroups(ctx, groups, spec, { u, scale: s.symbol_scale, fontPx: (s.font_size / spec.pt_per_unit) * u, fontCss: fontCss(s.font_family), neutral: neutralSet(spec, s.hidden_colors), cmap: o.cmap });
  if (sel) {
    const x = labelW + sel.c0 * cellW - sx;
    const y = rulerH + sel.r0 * cellH - sy;
    ctx.fillStyle = "rgba(37,99,235,0.10)";
    ctx.fillRect(x, y, (sel.c1 - sel.c0 + 1) * cellW, (sel.r1 - sel.r0 + 1) * cellH);
    ctx.strokeStyle = "#2563EB";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, (sel.c1 - sel.c0 + 1) * cellW, (sel.r1 - sel.r0 + 1) * cellH);
  }
  if (hover?.inside) {
    ctx.strokeStyle = "#1D4ED8";
    ctx.lineWidth = 1;
    ctx.strokeRect(X(hover.c) - cellW / 2 + 0.5, Y(hover.r) - cellH / 2 + 0.5, cellW - 1, cellH - 1);
  }
  const trackY = rulerH + al.num_sequences * cellH + L.trackGap - sy;
  const trackVisible = o.counts && L.trackH && trackY < h && trackY + L.trackH > rulerH;
  if (trackVisible) {
    drawTrack(ctx, { counts: o.counts, n: al.num_sequences, first: c0, last: c1, X, y: trackY, cellW, trackH: L.trackH, u, cmap: o.cmap, hoverC: hover?.zone === "track" ? hover.c : null });
  }
  ctx.restore();

  if (rulerH) drawRuler(ctx, o, c0, c1, X);
  if (labelW) drawLabels(ctx, o, r0, r1, Y);
  if (labelW && trackVisible && trackY + L.trackH / 2 > rulerH) drawTrackLabel(ctx, trackY, L.trackH, L.labelPx);
  if (labelW && rulerH) {
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, labelW, rulerH);
    ctx.font = `9px ${MONO}`;
    ctx.fillStyle = "#94A3B8";
    ctx.textAlign = "left";
    ctx.fillText("SEQUENCE / POSITION", 12, rulerH / 2);
  }
}
