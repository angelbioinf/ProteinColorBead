import { letterColor } from "./composition";
// Canvas renderer for the Venn symbol spec served by /api/symbols (same geometry as the Matplotlib export).
const D2R = Math.PI / 180;

function addPart(ctx, part, x, y, k) {
  if (part.type === "circle") {
    ctx.moveTo(x + part.r * k, y);
    ctx.arc(x, y, part.r * k, 0, Math.PI * 2);
  } else if (part.type === "wedge") {
    ctx.moveTo(x, y);
    ctx.arc(x, y, part.r * k, -part.a1 * D2R, -part.a2 * D2R, true);
    ctx.closePath();
  } else {
    const p = part.points;
    ctx.moveTo(x + p[0][0] * k, y - p[0][1] * k);
    for (let i = 1; i < p.length; i++) ctx.lineTo(x + p[i][0] * k, y - p[i][1] * k);
    ctx.closePath();
  }
}

export const symbolFor = (spec, ch) => (ch === spec.gap_char ? spec.gap : spec.residues[ch]);

// groups: Map(char -> flat [x0, y0, x1, y1, ...]) in canvas pixels. u: pixels per data unit.
// Residues shown neutral (white fill, black outline/letter) for the hidden property colour groups.
export const neutralSet = (spec, hidden = []) => new Set(hidden.flatMap((g) => spec.color_groups?.[g] || []));

export function drawGroups(ctx, groups, spec, { u, scale = 1, fontPx, fontCss, letters = true, neutral, cmap = null }) {
  const k = u * scale;
  const chars = [...groups.keys()].sort((a, b) => (a === spec.gap_char ? -1 : b === spec.gap_char ? 1 : 0));
  for (const ch of chars) {
    const sym = symbolFor(spec, ch);
    if (!sym) continue;
    const xy = groups.get(ch);
    const parts = neutral?.has(ch) && sym.neutral_parts ? sym.neutral_parts : sym.parts;
    for (const part of parts) {
      const stroked = part.edge && part.lw > 0;
      // Inset the path by the stroke so the visible outer boundary equals outer_r * scale (same rule as render.py).
      const f = stroked ? 1 - (part.miter * (part.lw / spec.pt_per_unit)) / 2 / (part.outer_r * scale) : 1;
      ctx.beginPath();
      for (let i = 0; i < xy.length; i += 2) addPart(ctx, part, xy[i], xy[i + 1], k * f);
      ctx.fillStyle = (cmap && cmap[part.fill?.toUpperCase()]) || part.fill;
      ctx.fill();
      if (stroked) {
        ctx.lineWidth = (part.lw / spec.pt_per_unit) * u;
        ctx.lineJoin = "miter";
        ctx.strokeStyle = part.edge;
        ctx.stroke();
      }
    }
  }
  if (!letters || fontPx < 3.5) return;
  ctx.font = `${fontPx}px ${fontCss}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const ch of chars) {
    if (ch === spec.gap_char) continue;
    const sym = spec.residues[ch];
    ctx.fillStyle = !sym ? spec.unknown_font_color : neutral?.has(ch) && sym.neutral_parts ? spec.colors.black : letterColor(ch, sym.font_color, cmap);
    const xy = groups.get(ch);
    for (let i = 0; i < xy.length; i += 2) ctx.fillText(ch, xy[i], xy[i + 1] + fontPx * 0.04);
  }
}

export function pushPoint(groups, ch, x, y) {
  let arr = groups.get(ch);
  if (!arr) groups.set(ch, (arr = []));
  arr.push(x, y);
}

export function setupCanvas(canvas, w, h) {
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}
