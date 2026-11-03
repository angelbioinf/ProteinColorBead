import { useState } from "react";
import { toast } from "sonner";
import { Info, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp } from "@/context/AppContext";
import { extractError, uploadAlignment } from "@/lib/api";

const LABEL = { c_terminal: "C-terminal (end)", n_terminal: "N-terminal (start)" };

export const PaddingNotice = () => {
  const { alignment, setAlignment, sourceFile } = useApp();
  const [hidden, setHidden] = useState(null);
  const [busy, setBusy] = useState(false);
  const p = alignment?.padding;
  if (!p?.applied || hidden === alignment) return null;

  const other = p.mode === "c_terminal" ? "n_terminal" : "c_terminal";
  const implicit = p.sequences.filter((s) => !s.explicit).length;
  const explicit = p.sequences.length - implicit;

  const repad = async () => {
    setBusy(true);
    try {
      const a = await uploadAlignment(sourceFile, other);
      setAlignment(a, sourceFile);
      toast.success(`Missing positions now padded as ${LABEL[other]} gaps`);
    } catch (e) {
      toast.error((await extractError(e)).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900" data-testid="padding-notice">
      <Info className="h-4 w-4 shrink-0 text-amber-600" />
      <span className="min-w-0 flex-1" data-testid="padding-notice-message">
        {p.sequences.length} sequence(s) were shorter than the alignment length ({p.length}) and were completed with terminal gaps.{" "}
        {implicit > 0 && (
          <>
            For {implicit} of them the missing positions were added as <b>{LABEL[p.mode]}</b> gaps
            {p.assumed ? ". The file does not say where they are missing, so this is a default assumption." : "."}
          </>
        )}
        {explicit > 0 && <> {explicit} used the explicit <code className="font-mono">nterm_gaps=</code> annotation.</>}
      </span>
      {implicit > 0 && sourceFile && (
        <Button size="sm" variant="outline" className="h-7 border-amber-300 bg-white text-xs" onClick={repad} disabled={busy} data-testid="padding-switch-button">
          {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Pad at {LABEL[other]} instead
        </Button>
      )}
      <button onClick={() => setHidden(alignment)} className="rounded p-1 hover:bg-amber-100" title="Dismiss" data-testid="padding-notice-dismiss">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
