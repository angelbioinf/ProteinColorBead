import { SymbolGlyph } from "./SymbolGlyph";

function residueIndex(seq, c) {
  let n = 0;
  for (let i = 0; i <= c; i++) if (seq[i] !== "-") n++;
  return n;
}

export const ViewerTooltip = ({ hover, alignment, spec, width, numberingStart = 1 }) => {
  if (!hover?.inside) return null;
  const seq = alignment.sequences[hover.r];
  const ch = seq[hover.c];
  const isGap = ch === "-";
  const res = spec.residues[ch];
  const left = hover.mx + 260 > width ? hover.mx - 250 : hover.mx + 16;
  return (
    <div
      data-testid="viewer-tooltip"
      className="pointer-events-none absolute z-20 w-[236px] rounded-md border border-slate-200 bg-white/95 p-3 text-xs shadow-lg backdrop-blur"
      style={{ left, top: hover.my + 16 }}
    >
      <div className="flex items-center gap-3">
        <SymbolGlyph spec={spec} code={ch} size={40} testId="tooltip-glyph" />
        <div>
          <div className="font-semibold text-slate-900" data-testid="tooltip-residue">
            {isGap ? "Gap" : res ? `${res.name} (${res.three}, ${ch})` : `Non-standard residue ${ch}`}
          </div>
          <div className="font-mono text-[11px] text-slate-500">{isGap ? "No residue" : res?.description || "No physicochemical symbol"}</div>
        </div>
      </div>
      <dl className="mt-2 grid grid-cols-[80px_1fr] gap-y-0.5 font-mono text-[11px]">
        <dt className="text-slate-500">Sequence</dt>
        <dd className="truncate text-slate-800" data-testid="tooltip-sequence">{alignment.ids[hover.r]}</dd>
        <dt className="text-slate-500">Position</dt>
        <dd className="text-slate-800" data-testid="tooltip-position">{numberingStart + hover.c}{numberingStart !== 1 ? <span className="text-slate-400"> (column {hover.c + 1}/{alignment.length})</span> : <> / {alignment.length}</>}</dd>
        {!isGap && (
          <>
            <dt className="text-slate-500">Residue #</dt>
            <dd className="text-slate-800">{residueIndex(seq, hover.c)}</dd>
          </>
        )}
        {res && (
          <>
            <dt className="text-slate-500">Class</dt>
            <dd className="text-slate-800">{res.script_category}</dd>
          </>
        )}
      </dl>
      {res && (
        <ul className="mt-2 space-y-0.5 border-t border-slate-100 pt-2 text-[11px] text-slate-600" data-testid="tooltip-properties">
          {res.properties.map((p) => (
            <li key={p}>· {p}</li>
          ))}
        </ul>
      )}
    </div>
  );
};
