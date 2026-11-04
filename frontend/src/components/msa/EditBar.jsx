import { useEffect } from "react";
import { Download, Redo2, RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useApp } from "@/context/AppContext";
import { editedFilename, toFasta } from "@/lib/alignmentEditor";

export function useDownloadEditedFasta() {
  const { alignment, markSaved } = useApp();
  return () => {
    const blob = new Blob([toFasta(alignment)], { type: "text/x-fasta" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = editedFilename(alignment.filename);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    markSaved();
  };
}

export const UnsavedBadge = () => {
  const { isEdited, dirty } = useApp();
  if (!isEdited && !dirty) return null;
  return (
    <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide ${dirty ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}
      data-testid="alignment-edited-indicator" title={dirty ? "The edited alignment has not been downloaded as FASTA" : "Edited alignment, downloaded as FASTA"}>
      {dirty ? "Edited · unsaved" : "Edited · saved"}
    </span>
  );
};

const RestoreButton = ({ disabled }) => {
  const { restoreOriginal } = useApp();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 text-xs" disabled={disabled} data-testid="restore-original-button">
          <RotateCcw className="mr-1 h-3.5 w-3.5" /> Restore original
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent data-testid="restore-original-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>Restore the original alignment?</AlertDialogTitle>
          <AlertDialogDescription>All edits are replaced by the alignment as it was loaded. You can still undo this step.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="restore-original-cancel">Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={restoreOriginal} data-testid="restore-original-confirm">Restore original</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

function useUndoShortcuts(undoEdit, redoEdit) {
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable=true]")) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undoEdit(); }
      else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); redoEdit(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undoEdit, redoEdit]);
}

export const EditBar = () => {
  const { undoEdit, redoEdit, canUndo, canRedo, alignment, original, settings } = useApp();
  const download = useDownloadEditedFasta();
  useUndoShortcuts(undoEdit, redoEdit);
  const rowHint = settings.show_labels ? "Ctrl/⌘+click or Shift+click identifiers to select rows, drag one to move them" : "turn on IDs to reorder rows";
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-xs" data-testid="edit-bar">
      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-800">Edit alignment</span>
      <span className="hidden text-amber-900/80 xl:inline" data-testid="edit-help">
        Drag a residue to move it through gaps · Shift+drag to select a block · drag a selected residue to move the block · {rowHint} · Esc cancels
      </span>
      <span className="text-amber-900/80 xl:hidden" data-testid="edit-help-compact">Drag residue · Shift+drag block · {settings.show_labels ? "drag ID: reorder" : "IDs on to reorder"}</span>
      <div className="ml-auto flex items-center gap-1">
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={undoEdit} disabled={!canUndo} title="Undo (Ctrl+Z)" data-testid="undo-edit-button">
          <Undo2 className="mr-1 h-3.5 w-3.5" /> Undo
        </Button>
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={redoEdit} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" data-testid="redo-edit-button">
          <Redo2 className="mr-1 h-3.5 w-3.5" /> Redo
        </Button>
        <RestoreButton disabled={alignment === original} />
        <Button variant="outline" size="sm" className="h-7 border-amber-300 bg-white text-xs" onClick={download} data-testid="download-edited-fasta-button">
          <Download className="mr-1 h-3.5 w-3.5" /> Download edited FASTA
        </Button>
      </div>
    </div>
  );
};
