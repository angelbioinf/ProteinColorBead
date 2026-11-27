import { useDownloadEditedFasta } from "./EditBar";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useApp } from "@/context/AppContext";
import { downloadBlob, exportFigure, extractError } from "@/lib/api";
import { estimateFigure } from "@/lib/settings";
import { estimateWrapped } from "@/lib/wrap";

const FORMATS = [
  { v: "png", label: "PNG", note: "Raster" },
  { v: "svg", label: "SVG", note: "Vector" },
  { v: "pdf", label: "PDF", note: "Vector" },
];
const DPIS = [150, 300, 600];
const MAX_MEGAPIXELS = 200;

const Choice = ({ value, label, note, group }) => (
  <Label htmlFor={`${group}-${value}`} className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs has-[:checked]:border-blue-500 has-[:checked]:bg-blue-50">
    <RadioGroupItem id={`${group}-${value}`} value={value} data-testid={`${group}-option-${value}`} />
    <span className="font-medium text-slate-800">{label}</span>
    {note && <span className="ml-auto font-mono text-[10px] text-slate-400">{note}</span>}
  </Label>
);

export const ExportPanel = () => {
  const { alignment, settings, selection, isEdited, updateSetting } = useApp();
  const [format, setFormat] = useState("png");
  const [dpi, setDpi] = useState(300);
  const [scope, setScope] = useState("full");
  const [dpiDraft, setDpiDraft] = useState("300");
  useEffect(() => setDpiDraft(String(dpi)), [dpi]);
  const commitDpi = () => {
    const v = Math.round(Math.max(50, Math.min(1200, Number(dpiDraft) || 300)));
    setDpi(v);
    setDpiDraft(String(v));
  };
  const [busy, setBusy] = useState(false);
  const useSel = scope === "selection" && selection;
  const rows = useSel ? selection.r1 - selection.r0 + 1 : alignment.num_sequences;
  const cols = useSel ? selection.c1 - selection.c0 + 1 : alignment.length;
  const wrapped = settings.layout === "wrapped";
  const est = wrapped ? estimateWrapped(rows, cols, settings) : estimateFigure(rows, cols, settings);
  const tooLarge = format === "png" && est.width * dpi * est.height * dpi > MAX_MEGAPIXELS * 1e6;
  const cellLimit = format === "svg" ? 100000 : 200000;
  const tooManyCells = rows * cols > cellLimit;

  const run = async () => {
    setBusy(true);
    try {
      const body = {
        ids: alignment.ids, sequences: alignment.sequences, format, dpi,
        region: useSel ? { row_start: selection.r0, row_end: selection.r1, col_start: selection.c0, col_end: selection.c1 } : null,
        settings,
      };
      const blob = await exportFigure(body);
      const base = (alignment.filename || "alignment").replace(/\.[^.]+$/, "");
      const tag = useSel ? `_pos${selection.c0 + 1}-${selection.c1 + 1}` : "";
      downloadBlob(blob, `${base}_venn${tag}${format === "png" ? `_${dpi}dpi` : ""}.${format}`);
      toast.success(`${format.toUpperCase()} figure exported`);
    } catch (e) {
      const err = await extractError(e);
      toast.error(err.message, { description: err.errors?.slice(0, 3).join(" ") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="export-panel">
      <div className="space-y-2">
        <h3 className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-slate-500">Format</h3>
        <RadioGroup value={format} onValueChange={setFormat} className="grid gap-1.5">
          {FORMATS.map((f) => <Choice key={f.v} group="export-format" value={f.v} label={f.label} note={f.note} />)}
        </RadioGroup>
      </div>
      {format === "png" && (
        <div className="space-y-2">
          <h3 className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-slate-500">Resolution</h3>
          <div className="grid grid-cols-3 gap-1.5">
            {DPIS.map((d) => (
              <button key={d} onClick={() => setDpi(d)} data-testid={`export-dpi-${d}`}
                className={`rounded-md border px-2 py-1.5 font-mono text-xs transition-colors ${dpi === d ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}>
                {d}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="custom-dpi" className="text-xs text-slate-600">Custom DPI</Label>
            <Input id="custom-dpi" type="number" min={50} max={1200} value={dpiDraft} onChange={(e) => setDpiDraft(e.target.value)} onBlur={commitDpi} onKeyDown={(e) => e.key === "Enter" && commitDpi()}
              className="h-8 w-24 font-mono text-xs" data-testid="export-dpi-input" />
          </div>
        </div>
      )}
      <div className="space-y-2">
        <h3 className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-slate-500">Region</h3>
        <RadioGroup value={scope} onValueChange={setScope} className="grid gap-1.5">
          <Choice group="export-scope" value="full" label="Complete alignment" note={`${alignment.num_sequences}×${alignment.length}`} />
          <Label htmlFor="export-scope-selection" className={`flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs has-[:checked]:border-blue-500 has-[:checked]:bg-blue-50 ${selection ? "cursor-pointer" : "opacity-50"}`}>
            <RadioGroupItem id="export-scope-selection" value="selection" disabled={!selection} data-testid="export-scope-option-selection" />
            <span className="font-medium text-slate-800">Selected region</span>
            <span className="ml-auto font-mono text-[10px] text-slate-400">{selection ? `${selection.r1 - selection.r0 + 1}×${selection.c1 - selection.c0 + 1}` : "none"}</span>
          </Label>
        </RadioGroup>
      </div>
      <div className="rounded-md border border-slate-200 bg-white p-3 font-mono text-[11px] text-slate-600" data-testid="export-estimate">
        <div>Plot area ≈ {est.width.toFixed(1)} × {est.height.toFixed(1)} in</div>
        {format === "png" && <div>≈ {Math.round(est.width * dpi).toLocaleString()} × {Math.round(est.height * dpi).toLocaleString()} px</div>}
        {settings.show_property_track && <div data-testid="export-track-info">Property Barcode: composition of the {rows} exported sequence{rows === 1 ? "" : "s"} × {cols} column{cols === 1 ? "" : "s"}</div>}
        {settings.show_property_track && (
          <label className="mt-1 flex items-center gap-2 text-slate-700" data-testid="include-barcode-legend-row">
            <input type="checkbox" checked={!!settings.include_barcode_legend} onChange={(e) => updateSetting("include_barcode_legend", e.target.checked)} data-testid="include-barcode-legend-checkbox" />
            Include Property Barcode legend
          </label>
        )}
        {wrapped && <div data-testid="export-wrapped-info">Wrapped: {est.blocks} block{est.blocks === 1 ? "" : "s"} of up to {Math.min(settings.block_columns, cols)} columns</div>}
        {wrapped && format === "pdf" && <div data-testid="export-pdf-pages">{est.pages === null ? "One block exceeds the 200 in PDF page limit" : est.pages === 1 ? "Single PDF page" : `${est.pages} PDF pages (whole blocks per page)`}</div>}
        <div className="mt-1 text-slate-400">+ labels</div>
      </div>
      {tooLarge && (
        <p className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-800" data-testid="export-size-warning">
          This PNG would exceed the {MAX_MEGAPIXELS} MP server limit. Reduce the cell size (Customize → Figure), lower the DPI, export a region, or use PDF/SVG.
        </p>
      )}
      {tooManyCells && (
        <p className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-800" data-testid="export-cells-warning">
          This region has {(rows * cols).toLocaleString()} residues; the {format.toUpperCase()} limit is {cellLimit.toLocaleString()}. Select a smaller region (rows or positions) and export it separately.
        </p>
      )}
      <Button className="w-full bg-blue-600 hover:bg-blue-700" onClick={run} disabled={busy || (scope === "selection" && !selection)} data-testid="export-figure-button">
        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
        {busy ? "Rendering figure…" : `Export ${format.toUpperCase()}`}
      </Button>
      <p className="text-[11px] leading-relaxed text-slate-500">Figures are rendered on the server with Matplotlib using the same symbol geometry as the viewer.</p>
      {isEdited && <EditedFastaSection />}
    </div>
  );
};

const EditedFastaSection = () => {
  const download = useDownloadEditedFasta();
  return (
    <div className="space-y-2 border-t border-slate-200 pt-4" data-testid="export-edited-fasta-section">
      <h3 className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-slate-500">Alignment data</h3>
      <p className="text-[11px] leading-relaxed text-slate-500">The figure above reflects your edited alignment. To keep the edited alignment itself, download it as aligned FASTA (your original file is not changed).</p>
      <Button variant="outline" className="w-full" onClick={download} data-testid="export-download-edited-fasta-button">
        <Download className="mr-2 h-4 w-4" /> Download edited FASTA
      </Button>
    </div>
  );
};
