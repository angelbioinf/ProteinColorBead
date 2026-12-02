import { TRACK_GAP, TRACK_H } from "./composition";
import LEGEND_METRICS from "./barcodeLegendMetrics.json";


export const DEFAULT_SETTINGS = {
  symbol_scale: 1,
  h_spacing: 0.95,
  v_spacing: 1,
  font_size: 14,
  font_family: "DejaVu Sans",
  label_size: 10,
  show_labels: true,
  show_numbering: true,
  numbering_interval: 10,
  numbering_start: 1,
  background: "#FFFFFF",
  transparent: false,
  connector_line: "gray",
  hidden_colors: [],
  cell_inches: 0.5,
  fig_width: null,
  fig_height: null,
  layout: "continuous",
  block_columns: 60,
  show_property_track: true,
  palette: "original",
  color_intensity: 100,
  color_contrast: 100,
  include_barcode_legend: true,
};

const FONT_CSS = {
  "DejaVu Sans": '"DejaVu Sans", Verdana, "Bitstream Vera Sans", sans-serif',
  "Liberation Sans": '"Liberation Sans", Arial, Helvetica, sans-serif',
  "DejaVu Serif": '"DejaVu Serif", Georgia, serif',
  "Liberation Serif": '"Liberation Serif", "Times New Roman", Times, serif',
  "DejaVu Sans Mono": '"DejaVu Sans Mono", Menlo, Consolas, monospace',
};

export const FONT_OPTIONS = Object.keys(FONT_CSS);
export const fontCss = (family) => FONT_CSS[family] || FONT_CSS["DejaVu Sans"];

// Mirrors backend render.py BARCODE_LEGEND / barcode_legend_layout; label widths are the renderer's own font metrics.
const BARCODE_LEGEND_LABELS = LEGEND_METRICS.labels;
const PT_PER_UNIT = 36;
const LEGEND_TEXT_X = 0.85; // swatch (0.6) + gap (0.25), figure units
const LEGEND_COLS = 4; // two rows of four, row-major

// Height and drawn width (figure units) of the Property Barcode legend; zero when it is not exported.
export function barcodeLegendSize(widthUnits, s) {
  if (!(s.show_property_track && s.include_barcode_legend)) return { height: 0, width: 0 };
  const char = (0.55 * s.label_size) / PT_PER_UNIT;
  const n = BARCODE_LEGEND_LABELS.length;
  const colW = [...Array(LEGEND_COLS).keys()].map((c) =>
    LEGEND_TEXT_X + Math.max(...BARCODE_LEGEND_LABELS.filter((_, i) => i % LEGEND_COLS === c).map((t) => t.length)) * char + 0.8);
  const colX = colW.map((_, c) => colW.slice(0, c).reduce((a, w) => a + w, 0));
  const rowH = Math.max(0.9, (1.8 * s.label_size) / PT_PER_UNIT);
  const widths = LEGEND_METRICS.widths_at_1pt[s.font_family] || LEGEND_METRICS.widths_at_1pt["DejaVu Sans"];
  const width = Math.max(...widths.map((w, i) => colX[i % LEGEND_COLS] + LEGEND_TEXT_X + (s.label_size * w) / PT_PER_UNIT));
  return { height: 0.6 + Math.ceil(n / LEGEND_COLS) * rowH, width };
}

// Mirrors backend render.py layout to estimate the plot-area size in inches.
export function estimateFigure(rows, cols, s) {
  const pad = Math.max(0.75, 0.65 * s.symbol_scale);
  const wu = (cols - 1) * s.h_spacing + 2 * pad;
  const legend = barcodeLegendSize(wu, s);
  const hu = (rows - 1) * s.v_spacing + 2 * pad + (s.show_property_track ? TRACK_GAP + TRACK_H : 0) + legend.height;
  let unit = s.cell_inches;
  if (s.fig_width && s.fig_height) unit = Math.min(s.fig_width / wu, s.fig_height / hu);
  else if (s.fig_width) unit = s.fig_width / wu;
  else if (s.fig_height) unit = s.fig_height / hu;
  return { width: Math.max(wu, legend.width) * unit, height: hu * unit };
}
