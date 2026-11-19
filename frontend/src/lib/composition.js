// Physicochemical Property Barcode (Property Barcode): per-column composition by ProteinColorBead symbol category (mirrors backend msa_core/composition.py).
// Each sequence contributes one observation per column; polar uncharged residues count once, drawn as equal red/blue halves.
export const OTHER_FILL = "#D9D9D9";
export const OUTLINE_COLOR = "#4D4D4D"; // hatch lines of the "other" segment
export const WHITE_OUTLINE_COLOR = "#D9D9D9"; // only white (hydrophobic) segments are outlined
export const WHITE_OUTLINE_PT = 0.25;
export const TRACK_GAP = 0.25; // units, as in the exported figure
export const TRACK_H = 1.0;
export const TRACK_LABEL = "Property barcode";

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

// Stacked segments of column c as exact fractions [f0, f1) of the bar, top to bottom in category order.
export function columnSegments(counts, c, n) {
  const out = [];
  let cum = 0;
  for (let k = 0; k < NCAT; k++) {
    const v = counts[c * NCAT + k];
    if (!v || !n) continue;
    const { fills, hatch } = TRACK_CATEGORIES[k];
    if (fills.length === 2) {
      out.push({ f0: cum / n, f1: (cum + v / 2) / n, color: fills[0] });
      out.push({ f0: (cum + v / 2) / n, f1: (cum + v) / n, color: fills[1] });
    } else out.push({ f0: cum / n, f1: (cum + v) / n, color: fills[0], hatch: !!hatch });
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

function inset(d, h, r) {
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
