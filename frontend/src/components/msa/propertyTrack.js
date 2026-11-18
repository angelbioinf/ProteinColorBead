// Canvas drawing of the Property Barcode; segment fractions come from lib/composition (same rules as the export).
import { OTHER_FILL, OUTLINE_COLOR, TRACK_GAP, TRACK_H, TRACK_LABEL, TRACK_CATEGORIES, WHITE_OUTLINE_COLOR, WHITE_OUTLINE_PT, columnSegments } from "@/lib/composition";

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
export function drawTrack(ctx, { counts, n, first, last, offset = 0, X, y, cellW, trackH, u, hoverC = null }) {
  const outlined = [];
  for (let cb = first; cb <= last; cb++) {
    const x0 = X(cb) - cellW / 2;
    for (const sg of columnSegments(counts, offset + cb, n)) {
      ctx.fillStyle = sg.hatch ? hatch(ctx) : sg.color;
      ctx.fillRect(x0, y + sg.f0 * trackH, cellW, (sg.f1 - sg.f0) * trackH);
      if (sg.color === WHITE) outlined.push([x0, y + sg.f0 * trackH, cellW, (sg.f1 - sg.f0) * trackH]);
    }
  }
  if (outlined.length) {
    ctx.strokeStyle = WHITE_OUTLINE_COLOR;
    ctx.lineWidth = Math.max(0.5, (WHITE_OUTLINE_PT / 36) * u);
    ctx.beginPath();
    for (const [x, yy, w, hh] of outlined) ctx.rect(x, yy, w, hh);
    ctx.stroke();
  }
  if (hoverC !== null && hoverC >= offset + first && hoverC <= offset + last) {
    ctx.strokeStyle = "#1D4ED8";
    ctx.lineWidth = 2;
    ctx.strokeRect(X(hoverC - offset) - cellW / 2, y - 1, cellW, trackH + 2);
  }
}

export function drawTrackLabel(ctx, y, trackH, px) {
  ctx.font = `${Math.min(px, 13)}px ${LABEL_FONT}`;
  ctx.fillStyle = "#475569";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(TRACK_LABEL, 12, y + trackH / 2);
}
