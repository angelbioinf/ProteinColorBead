import { SymbolGlyph } from "./SymbolGlyph";

export const LegendStrip = ({ spec, size = 40, cmap = null }) => (
  <div className="flex flex-wrap gap-x-1 gap-y-3" data-testid="legend-strip">
    {[...spec.legend_order, "-"].map((c) => (
      <div key={c} className="flex w-12 flex-col items-center">
        <SymbolGlyph spec={spec} code={c} size={size} cmap={cmap} testId={`legend-strip-${c === "-" ? "gap" : c}`} />
        <span className="mt-0.5 font-mono text-[10px] text-slate-500">{c === "-" ? "gap" : spec.residues[c].three}</span>
      </div>
    ))}
  </div>
);

export const LegendTable = ({ spec }) => (
  <div className="overflow-x-auto rounded-lg border border-slate-200">
    <table className="w-full text-left text-sm" data-testid="legend-table">
      <thead className="bg-slate-50 font-mono text-[10.5px] uppercase tracking-wider text-slate-500">
        <tr>
          <th className="px-4 py-2.5">Symbol</th>
          <th className="px-4 py-2.5">Residue</th>
          <th className="px-4 py-2.5">Script class</th>
          <th className="px-4 py-2.5">Representation</th>
          <th className="px-4 py-2.5">Physicochemical properties</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {spec.legend_order.map((c) => {
          const r = spec.residues[c];
          return (
            <tr key={c} data-testid={`legend-row-${c}`} className="hover:bg-slate-50/60">
              <td className="px-4 py-1.5"><SymbolGlyph spec={spec} code={c} size={46} testId={`legend-table-glyph-${c}`} /></td>
              <td className="px-4 py-1.5"><span className="font-semibold text-slate-900">{r.name}</span> <span className="font-mono text-xs text-slate-500">{r.three} · {c}</span></td>
              <td className="px-4 py-1.5 font-mono text-xs text-slate-600">{r.script_category}</td>
              <td className="px-4 py-1.5 text-slate-700">{r.description}</td>
              <td className="px-4 py-1.5 text-xs text-slate-600">{r.properties.join(" · ")}</td>
            </tr>
          );
        })}
        <tr data-testid="legend-row-gap">
          <td className="px-4 py-1.5"><SymbolGlyph spec={spec} code="-" size={46} testId="legend-table-glyph-gap" /></td>
          <td className="px-4 py-1.5"><span className="font-semibold text-slate-900">Gap</span> <span className="font-mono text-xs text-slate-500">- or .</span></td>
          <td className="px-4 py-1.5 font-mono text-xs text-slate-600">gap</td>
          <td className="px-4 py-1.5 text-slate-700">Small black dot</td>
          <td className="px-4 py-1.5 text-xs text-slate-600">Alignment gap (insertion/deletion)</td>
        </tr>
      </tbody>
    </table>
  </div>
);
