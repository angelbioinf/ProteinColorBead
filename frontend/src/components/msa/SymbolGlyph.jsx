import { useEffect, useRef } from "react";
import { drawGroups, setupCanvas } from "@/lib/renderer";
import { fontCss } from "@/lib/settings";

export const SymbolGlyph = ({ spec, code, size = 44, testId, cmap = null }) => {
  const ref = useRef(null);
  useEffect(() => {
    if (!spec || !ref.current) return;
    const ctx = setupCanvas(ref.current, size, size);
    ctx.clearRect(0, 0, size, size);
    const u = size / 1.3;
    drawGroups(ctx, new Map([[code, [size / 2, size / 2]]]), spec, {
      u,
      fontPx: (spec.reference_font_pt / spec.pt_per_unit) * u,
      fontCss: fontCss("DejaVu Sans"),
      cmap,
    });
  }, [spec, code, size, cmap]);
  return <canvas ref={ref} width={size} height={size} data-testid={testId || `glyph-${code === "-" ? "gap" : code}`} aria-label={`Symbol for ${code}`} />;
};
