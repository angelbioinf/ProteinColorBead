import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { colorMap } from "@/lib/composition";

// The visualizer legend follows the selected colour settings (the Methodology page keeps the original colours).
const VisualizerLegend = ({ spec }) => {
  const { settings } = useApp();
  return <LegendStrip spec={spec} size={36} cmap={colorMap(settings)} />;
};
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlignmentViewer } from "@/components/msa/AlignmentViewer";
import { UploadZone } from "@/components/msa/UploadZone";
import { SettingsPanel } from "@/components/msa/SettingsPanel";
import { ExportPanel } from "@/components/msa/ExportPanel";
import { WorkspaceToolbar } from "@/components/msa/WorkspaceToolbar";
import { LegendStrip } from "@/components/msa/LegendGrid";
import { PaddingNotice } from "@/components/msa/PaddingNotice";
import { EditBar } from "@/components/msa/EditBar";

function EmptyWorkspace({ spec }) {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16" data-testid="visualizer-empty-state">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-blue-700">Workspace</p>
      <h1 className="mt-3 font-serif-display text-4xl font-semibold tracking-tight text-slate-900">Load a protein alignment</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-600">
        Sequences must already be aligned. The file is parsed with Biopython, validated, and then deleted from the server.
      </p>
      <div className="mt-8"><UploadZone /></div>
      {spec && <div className="mt-12 border-t border-slate-200 pt-8"><VisualizerLegend spec={spec} /></div>}
    </div>
  );
}

function SidePanel({ children, className = "" }) {
  return <aside className={`shrink-0 overflow-y-auto border-slate-200 bg-white p-5 lg:h-full ${className}`}>{children}</aside>;
}

export default function Visualizer() {
  const { spec, specError, alignment, settings, selection, setSelection, editMode, applyEdit, dirty } = useApp();
  const viewerRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedRows, setSelectedRows] = useState([]);

  if (specError) return <p className="p-10 text-sm text-red-600" data-testid="spec-error">{specError}</p>;
  if (!spec) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-blue-600" /></div>;
  if (!alignment) return <EmptyWorkspace spec={spec} />;

  return (
    <div className="flex flex-col bg-slate-50 lg:h-[calc(100vh-3.5rem)]" data-testid="visualizer-workspace">
      <WorkspaceToolbar viewerRef={viewerRef} zoom={zoom} onNewUpload={() => setUploadOpen(true)} />
      {editMode && <EditBar selectedRows={selectedRows} onRowsDeleted={() => viewerRef.current?.clearRows()} />}
      <PaddingNotice />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <SidePanel className="order-2 border-t lg:order-1 lg:w-[290px] lg:border-r lg:border-t-0">
          <Tabs defaultValue="customize">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="customize" data-testid="tab-customize">Customize</TabsTrigger>
              <TabsTrigger value="export" data-testid="tab-export">Export</TabsTrigger>
            </TabsList>
            <TabsContent value="customize" className="pt-5"><SettingsPanel /></TabsContent>
            <TabsContent value="export" className="pt-5"><ExportPanel /></TabsContent>
          </Tabs>
        </SidePanel>
        <section className="order-1 h-[65vh] min-w-0 flex-none bg-white lg:order-2 lg:h-auto lg:flex-1" style={{ background: settings.background }}>
          <AlignmentViewer ref={viewerRef} alignment={alignment} spec={spec} settings={settings} selection={selection}
            onSelect={setSelection} zoom={zoom} onZoom={setZoom} editMode={editMode} onEdit={applyEdit} onRowSelection={setSelectedRows} />
        </section>
      </div>
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="max-w-2xl" data-testid="upload-dialog">
          <DialogHeader>
            <DialogTitle>Load a new alignment</DialogTitle>
            <DialogDescription>
              The current alignment will be replaced. Figure settings are kept.
              {dirty && <span className="mt-1 block font-medium text-amber-700" data-testid="upload-unsaved-warning">Your alignment edits have not been downloaded as FASTA and will be lost.</span>}
            </DialogDescription>
          </DialogHeader>
          <UploadZone compact onLoaded={() => { setUploadOpen(false); setZoom(1); }} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
