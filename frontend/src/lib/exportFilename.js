// File name of an exported figure: <alignment name>_ColorBead[_pos<first>-<last>][_<dpi>dpi].<format>
export const figureFilename = ({ filename, format, dpi, selection = null }) => {
  const base = (filename || "alignment").replace(/\.[^.]+$/, "");
  const tag = selection ? `_pos${selection.c0 + 1}-${selection.c1 + 1}` : "";
  return `${base}_ColorBead${tag}${format === "png" ? `_${dpi}dpi` : ""}.${format}`;
};
