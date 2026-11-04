// Edit-mode overlay drawn on top of the unchanged viewer rendering: mode frame, row grips and drag previews.
const EDIT = "#D97706";
const BLUE = "#2563EB";
const BLOCKED = "#DC2626";

export function drawEditOverlay(ctx, { w, h, sx, sy, L, al, preview, rows = [] }) {
  const { cellW, cellH, labelW, rulerH } = L;
  const r0 = Math.max(0, Math.floor(sy / cellH));
  const r1 = Math.min(al.num_sequences - 1, Math.ceil((sy + h - rulerH) / cellH));
  const top = (r) => rulerH + r * cellH - sy;

  for (const r of rows) {
    if (r < r0 || r > r1) continue;
    ctx.fillStyle = "rgba(37,99,235,0.16)";
    ctx.fillRect(0, top(r), labelW, cellH);
    ctx.fillStyle = "rgba(37,99,235,0.05)";
    ctx.fillRect(labelW, top(r), w - labelW, cellH);
    ctx.fillStyle = BLUE;
    ctx.fillRect(0, top(r), 3, cellH);
  }

  if (labelW && cellH >= 8) {
    ctx.fillStyle = "#94A3B8";
    for (let r = r0; r <= r1; r++) {
      const y = top(r) + cellH / 2;
      for (const dy of [-3, 0, 3]) for (const dx of [3, 6]) ctx.fillRect(dx, y + dy - 0.75, 1.5, 1.5);
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(labelW, rulerH, w - labelW, h - rulerH);
  ctx.clip();
  if (preview?.kind === "block") {
    const { block: b, d, blocked } = preview;
    const x = (c) => labelW + c * cellW - sx;
    const bw = (b.c1 - b.c0 + 1) * cellW;
    const bh = (b.r1 - b.r0 + 1) * cellH;
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = "rgba(100,116,139,0.6)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x(b.c0) + 0.5, top(b.r0) + 0.5, bw - 1, bh - 1);
    ctx.setLineDash([]);
    ctx.fillStyle = blocked ? "rgba(220,38,38,0.08)" : "rgba(37,99,235,0.08)";
    ctx.fillRect(x(b.c0 + d), top(b.r0), bw, bh);
    ctx.strokeStyle = blocked ? BLOCKED : BLUE;
    ctx.lineWidth = 2;
    ctx.strokeRect(x(b.c0 + d) + 1, top(b.r0) + 1, bw - 2, bh - 2);
  }
  ctx.restore();

  if (preview?.kind === "row") {
    for (const r of preview.rows) {
      ctx.fillStyle = "rgba(37,99,235,0.10)";
      ctx.fillRect(0, top(r), w, cellH);
      ctx.fillStyle = BLUE;
      if (!preview.rows.includes(r - 1)) ctx.fillRect(0, top(r), w, 2);
      if (!preview.rows.includes(r + 1)) ctx.fillRect(0, top(r) + cellH - 2, w, 2);
    }
  }

  ctx.strokeStyle = EDIT;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);
}
