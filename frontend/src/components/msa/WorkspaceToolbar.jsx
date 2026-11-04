import { FileText, Maximize, Minus, PencilRuler, Plus, RotateCcw, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp } from "@/context/AppContext";
import { UnsavedBadge } from "./EditBar";

const IconBtn = ({ testId, title, onClick, children, disabled }) => (
  <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-600 hover:text-blue-700" title={title} onClick={onClick} disabled={disabled} data-testid={testId}>
    {children}
  </Button>
);

export const WorkspaceToolbar = ({ viewerRef, zoom, onNewUpload }) => {
  const { alignment, selection, setSelection, settings, updateSetting, editMode, setEditMode } = useApp();
  const sel = selection;
  return (
    <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-200 bg-white px-3 py-1.5 text-xs" data-testid="workspace-toolbar">
      <div className="flex min-w-0 items-center gap-2">
        <FileText className="h-4 w-4 shrink-0 text-blue-600" />
        <span className="truncate font-medium text-slate-800" data-testid="alignment-filename">{alignment.filename}</span>
        <span className="hidden font-mono text-slate-500 md:inline" data-testid="alignment-dimensions">
          {alignment.format} · {alignment.num_sequences} seq × {alignment.length} pos
        </span>
        <UnsavedBadge />
      </div>
      <div className="flex rounded-md border border-slate-200 p-0.5" role="group" data-testid="mode-switch">
        <button onClick={() => setEditMode(false)} data-testid="mode-view-button" aria-pressed={!editMode}
          className={`rounded px-2.5 py-1 font-medium transition-colors ${!editMode ? "bg-slate-800 text-white" : "text-slate-600 hover:bg-slate-100"}`}>View</button>
        <button onClick={() => setEditMode(true)} data-testid="mode-edit-button" aria-pressed={editMode}
          className={`flex items-center gap-1 rounded px-2.5 py-1 font-medium transition-colors ${editMode ? "bg-amber-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
          <PencilRuler className="h-3.5 w-3.5" /> Edit alignment
        </button>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-1">
        <IconBtn testId="zoom-out-button" title="Zoom out" onClick={() => viewerRef.current?.zoomBy(1 / 1.25)}><Minus className="h-4 w-4" /></IconBtn>
        <span className="w-12 text-center font-mono text-slate-700" data-testid="zoom-level">{Math.round(zoom * 100)}%</span>
        <IconBtn testId="zoom-in-button" title="Zoom in" onClick={() => viewerRef.current?.zoomBy(1.25)}><Plus className="h-4 w-4" /></IconBtn>
        <IconBtn testId="reset-view-button" title="Reset view" onClick={() => viewerRef.current?.reset()}><Maximize className="h-4 w-4" /></IconBtn>
        <div className="mx-2 h-5 w-px bg-slate-200" />
        <Button variant={settings.show_labels ? "secondary" : "ghost"} size="sm" className="h-8 text-xs" onClick={() => updateSetting("show_labels", !settings.show_labels)} data-testid="toggle-labels-button">IDs</Button>
        <Button variant={settings.show_numbering ? "secondary" : "ghost"} size="sm" className="h-8 text-xs" onClick={() => updateSetting("show_numbering", !settings.show_numbering)} data-testid="toggle-numbering-button">Ruler</Button>
        <div className="mx-2 h-5 w-px bg-slate-200" />
        {sel ? (
          <span className="flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 font-mono text-blue-700" data-testid="selection-info">
            rows {sel.r0 + 1}–{sel.r1 + 1} · pos {settings.numbering_start + sel.c0}–{settings.numbering_start + sel.c1}
            <button onClick={() => setSelection(null)} className="ml-1 rounded hover:bg-blue-100" title="Clear selection" data-testid="clear-selection-button"><X className="h-3.5 w-3.5" /></button>
          </span>
        ) : (
          <span className="hidden font-mono text-slate-400 lg:inline">{editMode ? "shift+drag to select" : "drag to select"} · ctrl+wheel to zoom</span>
        )}
        <div className="mx-2 h-5 w-px bg-slate-200" />
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onNewUpload} data-testid="new-upload-button">
          <Upload className="mr-1.5 h-3.5 w-3.5" /> New alignment
        </Button>
        <IconBtn testId="reset-zoom-100-button" title="Zoom 100%" onClick={() => viewerRef.current?.zoomBy(1 / zoom)}><RotateCcw className="h-4 w-4" /></IconBtn>
      </div>
    </div>
  );
};
