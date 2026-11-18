import { TRACK_GAP, TRACK_H } from "./composition";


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
  show_property_track: false,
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

// Mirrors backend render.py layout to estimate the plot-area size in inches.
export function estimateFigure(rows, cols, s) {
  const pad = Math.max(0.75, 0.65 * s.symbol_scale);
  const wu = (cols - 1) * s.h_spacing + 2 * pad;
  const hu = (rows - 1) * s.v_spacing + 2 * pad + (s.show_property_track ? TRACK_GAP + TRACK_H : 0);
  let unit = s.cell_inches;
  if (s.fig_width && s.fig_height) unit = Math.min(s.fig_width / wu, s.fig_height / hu);
  else if (s.fig_width) unit = s.fig_width / wu;
  else if (s.fig_height) unit = s.fig_height / hu;
  return { width: wu * unit, height: hu * unit };
}
