import { useRef, useState } from "react";
import { toast } from "sonner";
import { FileUp, Loader2, AlertTriangle, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { extractError, fetchSample, uploadAlignment } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { DEFAULT_SETTINGS } from "@/lib/settings";

const ACCEPT = ".fasta,.fa,.faa,.pir,.msa,.aln,.sto,.msf";
const MAX_MB = 30;
const MAX_BYTES = MAX_MB * 1024 * 1024;

export const UploadZone = ({ compact = false, onLoaded }) => {
  const { setAlignment, updateSetting } = useApp();
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const done = (a, file = null) => {
    setAlignment(a, file);
    updateSetting("connector_line", DEFAULT_SETTINGS.connector_line);
    updateSetting("font_size", DEFAULT_SETTINGS.font_size);
    setError(null);
    toast.success(`Loaded ${a.num_sequences} sequences × ${a.length} positions (${a.format})`);
    a.warnings?.forEach((w) => toast.warning(w));
    onLoaded?.(a);
  };

  const handle = async (file) => {
    if (!file) return;
    if (file.size > MAX_BYTES)
      return setError({
        message: `File exceeds the ${MAX_MB} MB upload limit.`,
        errors: [`"${file.name}" is ${file.size.toLocaleString()} bytes; the maximum is ${MAX_BYTES.toLocaleString()} bytes (${MAX_MB} MB). Split the alignment or remove sequences.`],
      });
    setBusy(true);
    try {
      done(await uploadAlignment(file), file);
    } catch (e) {
      setError(await extractError(e));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const loadSample = async (name) => {
    setBusy(true);
    try {
      done(await fetchSample(name));
    } catch (e) {
      setError(await extractError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full" data-testid="upload-zone">
      <div
        data-testid="upload-dropzone"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files?.[0]); }}
        className={`group cursor-pointer rounded-lg border-2 border-dashed text-center transition-colors ${compact ? "p-6" : "p-12"} ${
          drag ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/40"
        }`}
      >
        <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" data-testid="upload-file-input" onChange={(e) => handle(e.target.files?.[0])} />
        {busy ? <Loader2 className="mx-auto h-8 w-8 animate-spin text-blue-600" /> : <FileUp className="mx-auto h-8 w-8 text-blue-600 transition-transform group-hover:-translate-y-0.5" />}
        <p className="mt-3 text-sm font-medium text-slate-800">Drop a pre-aligned protein file here, or click to browse</p>
        <p className="mt-1 font-mono text-xs text-slate-500">FASTA (.fasta .fa .faa) · PIR (.pir) · Clustal (.aln) · Stockholm (.sto) · MSF (.msf) · any of these (.msa) · max {MAX_MB} MB</p>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500">Or try a synthetic demo:</span>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => loadSample("small")} data-testid="load-sample-small-button">
          <FlaskConical className="mr-1.5 h-3.5 w-3.5" /> 24 × 109 demo
        </Button>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => loadSample("large")} data-testid="load-sample-large-button">
          <FlaskConical className="mr-1.5 h-3.5 w-3.5" /> 200 × 2000 stress test
        </Button>
      </div>
      {error && (
        <Alert variant="destructive" className="mt-4 text-left" data-testid="upload-error-alert">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle data-testid="upload-error-message">{error.message}</AlertTitle>
          {error.errors?.length > 0 && (
            <AlertDescription>
              <ul className="mt-1 max-h-40 list-disc space-y-0.5 overflow-auto pl-4 font-mono text-xs" data-testid="upload-error-list">
                {error.errors.map((m, i) => <li key={i}>{m}</li>)}
              </ul>
            </AlertDescription>
          )}
        </Alert>
      )}
    </div>
  );
};
