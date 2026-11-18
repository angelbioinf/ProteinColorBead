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
