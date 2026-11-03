import { useEffect, useRef } from "react";
import { drawGroups, pushPoint, setupCanvas } from "@/lib/renderer";
import { fontCss } from "@/lib/settings";

const LABEL_FONT = '"IBM Plex Mono", Menlo, monospace';

// Non-interactive preview of the top-left block of an alignment.
export const StaticAlignment = ({ spec, alignment, rows = 10, cols = 30, u = 24, labelW = 120, testId = "static-alignment" }) => {
  const ref = useRef(null);
  const nr = alignment ? Math.min(rows, alignment.num_sequences) : rows;
  const nc = alignment ? Math.min(cols, alignment.length) : cols;
  const top = 22;
  const w = labelW + nc * u + 8;
  const h = top + nr * u + 8;

  useEffect(() => {
    if (!spec || !alignment || !ref.current) return;
    const ctx = setupCanvas(ref.current, w, h);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);
    const groups = new Map();
    for (let r = 0; r < nr; r++)
      for (let c = 0; c < nc; c++) pushPoint(groups, alignment.sequences[r][c], labelW + (c + 0.5) * u, top + (r + 0.5) * u);
    drawGroups(ctx, groups, spec, { u, fontPx: (10 / 36) * u, fontCss: fontCss("DejaVu Sans") });
    ctx.font = `10px ${LABEL_FONT}`;
    ctx.fillStyle = "#334155";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    for (let r = 0; r < nr; r++) ctx.fillText(alignment.ids[r], 4, top + (r + 0.5) * u);
    ctx.textAlign = "center";
    ctx.fillStyle = "#64748B";
    for (let c = 0; c < nc; c++) if ((c + 1) % 10 === 0 || c === 0) ctx.fillText(String(c + 1), labelW + (c + 0.5) * u, 10);
  }, [spec, alignment, nr, nc, u, labelW, w, h]);

  return <canvas ref={ref} data-testid={testId} className="block max-w-none" style={{ width: w, height: h }} />;
};
