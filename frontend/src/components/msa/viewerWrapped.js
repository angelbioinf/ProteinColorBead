// Wrapped View-mode layout: the alignment is split into consecutive column blocks stacked vertically.
// Symbols are drawn by the same drawGroups() as the continuous viewer; only positions change.
import { drawGroups, neutralSet, pushPoint } from "@/lib/renderer";
import { fontCss } from "@/lib/settings";
import { blockHeader, clampBlockColumns, wrapBlocks } from "@/lib/wrap";
import { CONNECTOR_COLORS, CONNECTOR_LINE_PT, LABEL_FONT, MONO, tickStep, truncate } from "./viewerDraw";
import { drawTrack, drawTrackLabel } from "./propertyTrack";

const HEADER_H = 26;
const RULER_H = 22;
const GAP_H = 18;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function wrappedLayout(base, al, s) {
  const B = Math.min(clampBlockColumns(s.block_columns), al.length);
  const blocks = wrapBlocks(al.length, B);
  const bRulerH = s.show_numbering ? RULER_H : 0;
  const gridTop = HEADER_H + bRulerH;
  const blockH = gridTop + al.num_sequences * base.cellH + (base.trackH ? base.trackGap + base.trackH : 0) + GAP_H;
  return { ...base, wrapped: true, rulerH: 0, B, blocks, bRulerH, gridTop, blockH,
    contentW: base.labelW + B * base.cellW + 12, contentH: blocks.length * blockH + 12 - GAP_H };
}

// Pointer -> original alignment coordinates. Header/ruler band of a block = "ruler", gaps between blocks are outside.
export function hitTestWrapped(L, al, mx, my, sx, sy) {
  const y = my + sy;
  const b = clamp(Math.floor(y / L.blockH), 0, L.blocks.length - 1);
  const [a, e] = L.blocks[b];
  const yb = y - b * L.blockH - L.gridTop;
  const cb = Math.floor((mx - L.labelW + sx) / L.cellW);
  const rr = Math.floor(yb / L.cellH);
  const zone = mx < L.labelW ? (yb < 0 ? "corner" : "label") : yb < 0 ? "ruler" : "grid";
  const yt = yb - al.num_sequences * L.cellH - L.trackGap;
  if (L.trackH && yt >= 0 && yt < L.trackH) {
    return { zone: mx >= L.labelW && cb >= 0 && a + cb < e ? "track" : "corner", inside: false, mx, my, b, r: al.num_sequences - 1, c: clamp(a + cb, a, e - 1) };
  }
  if (yb >= al.num_sequences * L.cellH) return { zone: "corner", inside: false, mx, my, b, r: al.num_sequences - 1, c: clamp(a + cb, a, e - 1) };
  const inside = cb >= 0 && a + cb < e && rr >= 0 && rr < al.num_sequences;
  return { zone, inside, mx, my, b, r: clamp(rr, 0, al.num_sequences - 1), c: clamp(a + cb, a, e - 1) };
}

function drawBlockChrome(ctx, o, b, top, cb0, cb1, X) {
  const { L, w, s, sel } = o;
  const [a, e] = L.blocks[b];
  const start = Math.round(s.numbering_start ?? 1);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, top, w, L.gridTop);
  ctx.font = `600 12px ${LABEL_FONT}`;
  ctx.fillStyle = "#0F172A";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(blockHeader([a, e], start), 12, top + HEADER_H / 2 + 2);
  if (!L.bRulerH) return;
  const y0 = top + HEADER_H;
  ctx.save();
  ctx.beginPath();
  ctx.rect(L.labelW, y0, w - L.labelW, L.bRulerH);
  ctx.clip();
  if (sel && sel.c1 >= a && sel.c0 < e) {
    const lo = Math.max(sel.c0, a) - a;
    const hi = Math.min(sel.c1, e - 1) - a;
    ctx.fillStyle = "#DBEAFE";
    ctx.fillRect(X(lo) - L.cellW / 2, y0, (hi - lo + 1) * L.cellW, L.bRulerH);
  }
  const step = tickStep(Math.max(1, s.numbering_interval), L.cellW);
  ctx.strokeStyle = "#94A3B8";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.font = `10.5px ${MONO}`;
  ctx.fillStyle = "#334155";
  ctx.textAlign = "center";
  for (let cb = cb0; cb <= Math.min(cb1, e - a - 1); cb++) {
    const n = start + a + cb;
    const major = n % step === 0 || cb === 0;
    if (!major && L.cellW < 5) continue;
    const x = Math.round(X(cb)) + 0.5;
    ctx.moveTo(x, y0 + L.bRulerH - (major ? 8 : 4));
    ctx.lineTo(x, y0 + L.bRulerH);
    if (major) ctx.fillText(String(n), X(cb), y0 + 8);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBlockLabels(ctx, o, top, r0, r1, Y) {
  const { L, al, sel } = o;
  const px = Math.min(L.labelPx, L.cellH * 0.85);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, top + L.gridTop, L.labelW, al.num_sequences * L.cellH);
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
  ctx.fillRect(L.labelW - 1, top + L.gridTop, 1, al.num_sequences * L.cellH);
  if (o.counts && L.trackH) drawTrackLabel(ctx, top + L.gridTop + al.num_sequences * L.cellH + L.trackGap, L.trackH, L.labelPx);
}

export function drawWrapped(ctx, o) {
  const { w, h, sx, sy, L, al, spec, s, sel, hover } = o;
  const { cellW, cellH, labelW, u, blocks, blockH, gridTop } = L;
  ctx.fillStyle = s.background;
  ctx.fillRect(0, 0, w, h);
  const b0 = clamp(Math.floor(sy / blockH), 0, blocks.length - 1);
  const b1 = clamp(Math.floor((sy + h) / blockH), 0, blocks.length - 1);
  const cb0 = Math.max(0, Math.floor(sx / cellW) - 1);
  const cb1 = Math.min(L.B - 1, Math.ceil((sx + w - labelW) / cellW) + 1);
  const X = (cb) => labelW + (cb + 0.5) * cellW - sx;
  const visible = [];
  for (let b = b0; b <= b1; b++) {
    const top = b * blockH - sy;
    const gy = top + gridTop;
    const r0 = Math.max(0, Math.floor(-gy / cellH) - 1);
    const r1 = Math.min(al.num_sequences - 1, Math.ceil((h - gy) / cellH) + 1);
    visible.push({ b, top, r0, r1, Y: (r) => gy + (r + 0.5) * cellH });
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(labelW, 0, w - labelW, h);
  ctx.clip();
  const groups = new Map();
  if (s.connector_line !== "none") {
    ctx.strokeStyle = CONNECTOR_COLORS[s.connector_line];
    ctx.lineWidth = (CONNECTOR_LINE_PT / spec.pt_per_unit) * u;
    ctx.lineCap = "butt";
  }
  for (const { b, r0, r1, Y } of visible) {
    const [a, e] = blocks[b];
    if (hover?.inside && hover.b === b) {
      ctx.fillStyle = "rgba(37,99,235,0.07)";
      ctx.fillRect(X(hover.c - a) - cellW / 2, Y(0) - cellH / 2, cellW, al.num_sequences * cellH);
      ctx.fillRect(labelW, Y(hover.r) - cellH / 2, w, cellH);
    }
    if (s.connector_line !== "none" && e - a > 1) {
      ctx.beginPath();
      for (let r = r0; r <= r1; r++) {
        ctx.moveTo(X(0), Y(r));
        ctx.lineTo(X(e - a - 1), Y(r));
      }
      ctx.stroke();
    }
    const last = Math.min(cb1, e - a - 1);
    for (let r = r0; r <= r1; r++) {
      const seq = al.sequences[r];
      for (let cb = cb0; cb <= last; cb++) pushPoint(groups, seq[a + cb], X(cb), Y(r));
    }
  }
  drawGroups(ctx, groups, spec, { u, scale: s.symbol_scale, fontPx: (s.font_size / spec.pt_per_unit) * u, fontCss: fontCss(s.font_family), neutral: neutralSet(spec, s.hidden_colors), cmap: o.cmap });
  if (o.counts && L.trackH) {
    for (const { b, top } of visible) {
      const [a, e] = blocks[b];
      const y = top + gridTop + al.num_sequences * cellH + L.trackGap;
      if (y > h || y + L.trackH < 0) continue;
      drawTrack(ctx, { counts: o.counts, n: al.num_sequences, first: cb0, last: Math.min(cb1, e - a - 1), offset: a, X, y, cellW, trackH: L.trackH, u, cmap: o.cmap,
        hoverC: hover?.zone === "track" && hover.b === b ? hover.c : null });
    }
  }
  for (const { b, Y } of visible) {
    const [a, e] = blocks[b];
    if (sel && sel.c1 >= a && sel.c0 < e) {
      const lo = Math.max(sel.c0, a) - a;
      const x = X(lo) - cellW / 2;
      const y = Y(sel.r0) - cellH / 2;
      const bw = (Math.min(sel.c1, e - 1) - a - lo + 1) * cellW;
      const bh = (sel.r1 - sel.r0 + 1) * cellH;
      ctx.fillStyle = "rgba(37,99,235,0.10)";
      ctx.fillRect(x, y, bw, bh);
      ctx.strokeStyle = "#2563EB";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, bw, bh);
    }
    if (hover?.inside && hover.b === b) {
      ctx.strokeStyle = "#1D4ED8";
      ctx.lineWidth = 1;
      ctx.strokeRect(X(hover.c - a) - cellW / 2 + 0.5, Y(hover.r) - cellH / 2 + 0.5, cellW - 1, cellH - 1);
    }
  }
  ctx.restore();

  for (const { b, top, r0, r1, Y } of visible) {
    drawBlockChrome(ctx, o, b, top, cb0, cb1, X);
    if (labelW) drawBlockLabels(ctx, o, top, r0, r1, Y);
  }
  // Sticky header: keep the current block's column range visible while scrolling through a tall block.
  const cur = visible[0];
  if (cur.top < 0) {
    const sticky = Math.min(0, cur.top + blockH - GAP_H - gridTop);
    drawBlockChrome(ctx, o, cur.b, sticky, cb0, cb1, X);
  }
}
