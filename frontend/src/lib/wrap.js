// Wrapped alignment layout helpers; mirror backend msa_core/render.py (wrap_blocks, wrapped_geometry).
import { TRACK_GAP, TRACK_H } from "./composition";
import { barcodeLegendSize } from "./settings";
export const BLOCK_COLUMNS_MIN = 5;
export const BLOCK_COLUMNS_MAX = 1000;
const PT_PER_UNIT = 36;
const WRAP_GAP = 0.5;
export const PDF_MAX_PAGE_IN = 200;

export const clampBlockColumns = (v) =>
  Number.isFinite(v) ? Math.max(BLOCK_COLUMNS_MIN, Math.min(BLOCK_COLUMNS_MAX, Math.round(v))) : 60;

// Consecutive, non-overlapping 0-based [start, end) column intervals covering the alignment.
export function wrapBlocks(length, width) {
  const w = Math.max(1, Math.floor(width));
  const out = [];
  for (let a = 0; a < length; a += w) out.push([a, Math.min(a + w, length)]);
  return out;
}

// One-based header text of a block, honouring the numbering start and an export region offset.
export const blockHeader = ([a, e], first = 1) => `Columns ${first + a}–${first + e - 1}`;

// Plot-area estimate (inches) of a wrapped figure, plus block count and PDF page count.
export function estimateWrapped(rows, cols, s) {
  const pad = Math.max(0.75, 0.65 * s.symbol_scale);
  const bw = Math.min(Math.max(1, Math.floor(s.block_columns)), cols);
  const nb = Math.ceil(cols / bw);
  const header = (1.6 * s.label_size) / PT_PER_UNIT;
  const ruler = s.show_numbering ? (0.85 * s.label_size * 1.3 + 5) / PT_PER_UNIT : 0;
  const blockH = header + ruler + (rows - 1) * s.v_spacing + 2 * pad + (s.show_property_track ? TRACK_GAP + TRACK_H : 0);
  const wu = (bw - 1) * s.h_spacing + 2 * pad;
  const hu = nb * blockH + (nb - 1) * WRAP_GAP;
  let unit = s.cell_inches;
  if (s.fig_width && s.fig_height) unit = Math.min(s.fig_width / wu, s.fig_height / hu);
  else if (s.fig_width) unit = s.fig_width / wu;
  else if (s.fig_height) unit = s.fig_height / hu;
  const height = hu * unit;
  const legend = barcodeLegendSize(wu, s); // drawn once, below the final block; not part of size scaling or paging
  const perPage = Math.floor(((PDF_MAX_PAGE_IN - 0.4) / unit + WRAP_GAP) / (blockH + WRAP_GAP));
  const pages = height + 0.4 <= PDF_MAX_PAGE_IN ? 1 : perPage >= 1 ? Math.ceil(nb / perPage) : null;
  return { width: Math.max(wu, legend.width) * unit, height: height + legend.height * unit, blocks: nb, pages };
}
