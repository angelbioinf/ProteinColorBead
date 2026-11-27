// Canvas drawing of the Property Barcode; segment fractions come from lib/composition (same rules as the export).
import { OTHER_FILL, OUTLINE_COLOR, TRACK_GAP, TRACK_H, TRACK_LABEL, TRACK_CATEGORIES, WHITE_OUTLINE_COLOR, WHITE_OUTLINE_PT, BAR_GAP_FRACTION, CORNER_FRACTION, SEAM_OVERLAP, columnSegments, roundedSegment, splitPolar } from "@/lib/composition";

const WHITE = TRACK_CATEGORIES[0].fills[0];

const LABEL_FONT = '"IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';

let pattern;
function hatch(ctx) {
  if (!pattern) {
    const c = document.createElement("canvas");
    c.width = c.height = 6;
    const g = c.getContext("2d");
    g.fillStyle = OTHER_FILL;
    g.fillRect(0, 0, 6, 6);
    g.strokeStyle = OUTLINE_COLOR;
    g.beginPath();
    g.moveTo(0, 6);
    g.lineTo(6, 0);
    g.moveTo(-1, 1);
    g.lineTo(1, -1);
    g.moveTo(5, 7);
    g.lineTo(7, 5);
    g.stroke();
    pattern = ctx.createPattern(c, "repeat");
  }
  return pattern;
}

// Pixel dimensions of the track at the current zoom (0 when disabled).
export const trackDims = (s, u) =>
  s.show_property_track ? { trackGap: Math.max(6, (TRACK_GAP + 0.25) * u), trackH: Math.max(10, TRACK_H * u) } : { trackGap: 0, trackH: 0 };

// Bars for local columns first..last (global column = offset + local) with their top edge at y.
// No frame or baseline: only white hydrophobic segments get a thin light-grey outline (0.25 pt at reference scale).
// Each bar's outer corners are softly rounded; joins between segments stay straight.
export function drawTrack(ctx, { counts, n, first, last, offset = 0, X, y, cellW, trackH, u, hoverC = null, cmap = null }) {
  const outlined = [];
  const bw = cellW * (1 - BAR_GAP_FRACTION); // centred under the column; pitch unchanged
  const r = CORNER_FRACTION * Math.min(bw, trackH);
  const trace = (pts) => {
    ctx.moveTo(pts[0][0], y + pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], y + pts[i][1]);
    ctx.closePath();
  };
  for (let cb = first; cb <= last; cb++) {
    const x0 = X(cb) - bw / 2;
    const segs = columnSegments(counts, offset + cb, n);
    segs.forEach((sg, i) => {
      // Fill extends slightly under the next segment (drawn on top) so anti-aliasing leaves no hairline seams.
      const end = i === segs.length - 1 ? sg.f1 : Math.min(1, sg.f1 + SEAM_OVERLAP);
      const col = (h) => (cmap && cmap[h]) || h;
      ctx.fillStyle = sg.hatch ? hatch(ctx) : sg.color === "polar" ? col("#0000FF") : col(sg.color);
      ctx.beginPath();
      trace(roundedSegment(x0, x0 + bw, sg.f0, end, trackH, r));
      ctx.fill();
      if (sg.color === "polar") {
        ctx.fillStyle = col("#FF0000");
        ctx.beginPath();
        trace(splitPolar(roundedSegment(x0, x0 + bw, sg.f0, sg.f1, trackH, r), x0, x0 + bw, sg.f0 * trackH, sg.f1 * trackH));
        ctx.fill();
      }
      if (sg.color === WHITE) outlined.push(roundedSegment(x0, x0 + bw, sg.f0, sg.f1, trackH, r));
    });
  }
  if (outlined.length) {
    ctx.strokeStyle = WHITE_OUTLINE_COLOR;
    ctx.lineWidth = Math.max(0.5, (WHITE_OUTLINE_PT / 36) * u);
    ctx.beginPath();
    outlined.forEach(trace);
    ctx.stroke();
  }
  if (hoverC !== null && hoverC >= offset + first && hoverC <= offset + last) {
    ctx.strokeStyle = "#1D4ED8";
    ctx.lineWidth = 2;
    const hx = X(hoverC - offset) - bw / 2;
    ctx.beginPath();
    trace(roundedSegment(hx, hx + bw, 0, 1, trackH, r));
    ctx.stroke();
  }
}

export function drawTrackLabel(ctx, y, trackH, px) {
  ctx.font = `${Math.min(px, 13)}px ${LABEL_FONT}`;
  ctx.fillStyle = "#475569";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(TRACK_LABEL, 12, y + trackH / 2);
}
