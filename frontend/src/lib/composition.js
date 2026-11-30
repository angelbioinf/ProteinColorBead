// Physicochemical Property Barcode (Property Barcode): per-column composition by ProteinColorBead symbol category (mirrors backend msa_core/composition.py).
// Each sequence contributes one observation per column; polar uncharged residues count once, drawn as equal red/blue halves.
export const OTHER_FILL = "#D9D9D9";
export const OUTLINE_COLOR = "#4D4D4D"; // hatch lines of the "other" segment
export const WHITE_OUTLINE_COLOR = "#D9D9D9"; // only white (hydrophobic) segments are outlined
export const WHITE_OUTLINE_PT = 0.25;
export const BAR_BORDER_COLOR = "#000000"; // outer contour of each complete column bar (not of its segments)
export const BAR_BORDER_PT = 0.35;
export const TRACK_GAP = 0.25; // units, as in the exported figure
export const TRACK_H = 1.0;
export const TRACK_LABEL = "Property Barcode";

export const TRACK_CATEGORIES = [
  { key: "hydrophobic", label: "Hydrophobic", members: "AVILF", fills: ["#FFFFFF"] },
  { key: "negative", label: "Negatively ionizable", members: "DE", fills: ["#FF0000"] },
  { key: "positive", label: "Positively ionizable", members: "KRH", fills: ["#0000FF"] },
  { key: "sulfur", label: "Sulfur-containing", members: "CM", fills: ["#FFFF00"] },
  { key: "polar", label: "Polar uncharged", members: "NQSTYW", fills: ["#FF0000", "#0000FF"] },
  { key: "special", label: "Backbone-special", members: "PG", fills: ["#000000"] },
  { key: "gap", label: "Gaps", members: "-", fills: ["#808080"] },
  { key: "other", label: "Other / non-standard", members: "", fills: [OTHER_FILL], hatch: true },
];
export const NCAT = TRACK_CATEGORIES.length;
const OTHER = NCAT - 1;
const CODE = new Uint8Array(128).fill(OTHER);
TRACK_CATEGORIES.forEach((cat, i) => {
  for (const ch of cat.members) CODE[ch.charCodeAt(0)] = i;
});
const codeOf = (ch) => {
  const x = ch.charCodeAt(0);
  return x < 128 ? CODE[x] : OTHER;
};
export const categoryOf = (ch) => TRACK_CATEGORIES[codeOf(ch)].key;

// counts[c * NCAT + k] = number of sequences whose column c is in category k.
export function columnCounts(sequences, length) {
  const out = new Uint32Array(length * NCAT);
  for (const seq of sequences) for (let c = 0; c < length; c++) out[c * NCAT + codeOf(seq[c])] += 1;
  return out;
}

// Counts of an edited alignment derived from the counts of `baseAl`, touching only rows/columns that differ.
// Rows are matched by their original index (`order`), so reordering rows never changes the counts.
export function updateCounts(base, baseAl, al) {
  if (!base || !baseAl.order || !al.order || baseAl.length !== al.length || baseAl.num_sequences !== al.num_sequences) {
    return columnCounts(al.sequences, al.length);
  }
  const prevByKey = new Map(baseAl.order.map((k, i) => [k, baseAl.sequences[i]]));
  let out = null;
  for (let i = 0; i < al.sequences.length; i++) {
    const prev = prevByKey.get(al.order[i]);
    const seq = al.sequences[i];
    if (prev === undefined) return columnCounts(al.sequences, al.length);
    if (prev === seq) continue;
    out = out || base.slice();
    for (let c = 0; c < al.length; c++) {
      if (prev[c] === seq[c]) continue;
      out[c * NCAT + codeOf(prev[c])] -= 1;
      out[c * NCAT + codeOf(seq[c])] += 1;
    }
  }
  return out || base;
}

// Stacked segments of column c as exact fractions [f0, f1) of the bar. Ascending abundance from the top (least abundant
// first, most abundant at the bottom); ties keep the category order. Polar uncharged is one segment (color "polar").
function stackOrder(counts, c) {
  const ks = [];
  for (let k = 0; k < NCAT; k++) if (counts[c * NCAT + k]) ks.push(k);
  return ks.sort((p, q) => counts[c * NCAT + p] - counts[c * NCAT + q] || p - q);
}

// Fractions of the shared boundaries between the polar segment and an adjacent negatively or positively ionizable
// segment; decided by category identity, never by rendered colour. Mirrors backend polar_charge_boundaries().
export function polarChargeBoundaries(counts, c, n) {
  const ks = stackOrder(counts, c), out = [];
  let cum = 0;
  for (let i = 0; i + 1 < ks.length; i++) {
    cum += counts[c * NCAT + ks[i]];
    const pair = [TRACK_CATEGORIES[ks[i]].key, TRACK_CATEGORIES[ks[i + 1]].key];
    if (pair.includes("polar") && (pair.includes("negative") || pair.includes("positive"))) out.push(cum / n);
  }
  return out;
}

export function columnSegments(counts, c, n) {
  const ks = stackOrder(counts, c);
  const out = [];
  let cum = 0;
  for (const k of ks) {
    const v = counts[c * NCAT + k];
    const { fills, hatch } = TRACK_CATEGORIES[k];
    out.push({ f0: cum / n, f1: (cum + v) / n, color: fills.length === 2 ? "polar" : fills[0], hatch: !!hatch });
    cum += v;
  }
  return out;
}

export const formatPct = (count, n) => `${n ? Math.round((1000 * count) / n) / 10 : 0}%`;

export const columnStats = (counts, c, n) =>
  TRACK_CATEGORIES.map((cat, k) => ({ ...cat, count: counts[c * NCAT + k], pct: formatPct(counts[c * NCAT + k], n) }));

export const BAR_GAP_FRACTION = 0.03; // uniform gap between neighbouring bars, as a fraction of the column pitch
export const CORNER_FRACTION = 0.12; // outer-corner radius of each column bar, as a fraction of min(bar width, bar height)
const ARC_STEPS = 8;
export const SEAM_OVERLAP = 0.004; // fill overlap hidden under the next segment; visible boundaries are unchanged

export function inset(d, h, r) {
  const e = d < r ? r - d : d > h - r ? d - (h - r) : 0;
  return e > 0 ? r - Math.sqrt(Math.max(0, r * r - e * e)) : 0;
}

// Outline of band [f0, f1] of a bar spanning x0..x1 and depth 0..h whose four OUTER corners are rounded with radius r;
// joins between bands stay straight and flush. Returns [x, depth] vertices (depth downward). Mirrors the backend.
export function roundedSegment(x0, x1, f0, f1, h, r) {
  const d0 = f0 * h;
  const d1 = f1 * h;
  const ds = new Set([d0, d1]);
  for (let i = 0; i <= ARC_STEPS; i++) {
    const a = r - r * Math.sin((Math.PI / 2) * (i / ARC_STEPS));
    for (const d of [a, h - a]) if (d > d0 && d < d1) ds.add(d);
  }
  const sorted = [...ds].sort((p, q) => p - q);
  return [...sorted.map((d) => [x0 + inset(d, h, r), d]), ...sorted.reverse().map((d) => [x1 - inset(d, h, r), d])];
}

// ---- v3.3.4 colour settings (presentation only; mirrors backend msa_core/composition.py) ----------------------------
export const PALETTES = {
  original: { red: "#FF0000", blue: "#0000FF", yellow: "#FFFF00" },
  pastel: { red: "#F07A7A", blue: "#7A9CF0", yellow: "#FFF27A" },
  high_contrast: { red: "#D40000", blue: "#0030C8", yellow: "#FFD000" },
};
const WHITE_LETTER_ON_CHROMATIC = "HKRNQSTWY";
const hex2 = (v) => v.toString(16).toUpperCase().padStart(2, "0");
function adjust(hex, intensity, contrast) {
  let out = "#";
  for (const i of [1, 3, 5]) {
    let v = 255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * intensity;
    v = 128 + (v - 128) * contrast;
    out += hex2(Math.max(0, Math.min(255, Math.floor(v + 0.5))));
  }
  return out;
}
export function chromaticColors(palette = "original", intensity = 100, contrast = 100) {
  const base = PALETTES[palette] || PALETTES.original;
  return Object.fromEntries(Object.entries(base).map(([k, v]) => [k, adjust(v, intensity / 100, contrast / 100)]));
}
// Original hex -> effective hex for red/blue/yellow; white, black, grey and the "other" pattern never change.
export function colorMap(s) {
  const eff = chromaticColors(s.palette, s.color_intensity ?? 100, s.color_contrast ?? 100);
  return { "#FF0000": eff.red, "#0000FF": eff.blue, "#FFFF00": eff.yellow };
}
const lum = (h) => (0.2126 * parseInt(h.slice(1, 3), 16) + 0.7152 * parseInt(h.slice(3, 5), 16) + 0.0722 * parseInt(h.slice(5, 7), 16)) / 255;
export function letterColor(ch, base, cmap) {
  if (!cmap || base.toUpperCase() !== "#FFFFFF" || !WHITE_LETTER_ON_CHROMATIC.includes(ch)) return base;
  return Math.max(lum(cmap["#FF0000"]), lum(cmap["#0000FF"])) > 0.5 ? "#000000" : base;
}
// Red part of a polar band: polygon clipped to the upper-left side of the diagonal (x0, d1) -> (x1, d0).
export function splitPolar(poly, x0, x1, d0, d1) {
  const side = (x, d) => (x1 - x0) * (d - d1) - (d0 - d1) * (x - x0);
  const out = [];
  poly.forEach(([ax, ad], i) => {
    const [bx, bd] = poly[(i + 1) % poly.length];
    const sa = side(ax, ad);
    const sb = side(bx, bd);
    if (sa <= 0) out.push([ax, ad]);
    if (sa <= 0 !== sb <= 0) {
      const t = sa / (sa - sb);
      out.push([ax + t * (bx - ax), ad + t * (bd - ad)]);
    }
  });
  return out;
}
