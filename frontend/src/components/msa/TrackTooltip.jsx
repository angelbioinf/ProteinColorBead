import { columnStats } from "@/lib/composition";

// Composition of one alignment column (hover over a Property Barcode bar).
export const TrackTooltip = ({ hover, counts, n, width, numberingStart = 1, length }) => {
  if (hover?.zone !== "track" || !counts) return null;
  const left = hover.mx + 290 > width ? hover.mx - 280 : hover.mx + 16;
  const stats = columnStats(counts, hover.c, n);
  return (
    <div data-testid="track-tooltip" style={{ left, top: Math.max(8, hover.my - 230) }}
      className="pointer-events-none absolute z-20 w-[266px] rounded-md border border-slate-200 bg-white/95 p-3 text-xs shadow-lg backdrop-blur">
      <div className="font-semibold text-slate-900" data-testid="track-tooltip-column">
        Column {numberingStart + hover.c}{numberingStart !== 1 && <span className="font-normal text-slate-400"> (column {hover.c + 1}/{length})</span>}
      </div>
      <div className="font-mono text-[11px] text-slate-500" data-testid="track-tooltip-total">{n} sequences (all displayed rows)</div>
      <dl className="mt-2 grid grid-cols-[1fr_auto_52px] gap-x-2 gap-y-0.5 font-mono text-[11px]" data-testid="track-tooltip-stats">
        {stats.map((st) => (
          <div key={st.key} className="contents" data-testid={`track-stat-${st.key}`}>
            <dt className="truncate text-slate-600">{st.label}</dt>
            <dd className="text-right text-slate-800">{st.count}</dd>
            <dd className="text-right text-slate-800">{st.pct}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
