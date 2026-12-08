import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { PageShell, Block } from "@/components/layout/PageShell";
import { VideoOverview } from "@/components/intro/IntroVideo";
import { API } from "@/lib/api";

const FASTA_EX = `>seq1 Homo sapiens
GDVEKGKKIFIMKCSQCHTVEKGG--KTGPNLHG
>seq2 Equus caballus
GDVEKGKKIFVQKCAQCHTVEKGGKHKTGPNLHG`;

const PIR_EX = `>P1;seq1
Cytochrome c, human
GDVEKGKKIFIMKCSQCHTVEKGG--KTGPNLHG*
>P1;seq2
Cytochrome c, horse
GDVEKGKKIFVQKCAQCHTVEKGGKHKTGPNLHG*`;

const ERRORS = [
  ["Sequences were completed with terminal gaps (notice)", "Shorter FASTA/PIR sequences are padded at the C-terminus by default. Use the notice button to pad at the N-terminus, or add nterm_gaps=K to headers. Unequal lengths are only rejected in block formats (Clustal/Stockholm/MSF)."],
  ["nterm_gaps=K exceeds its missing positions", "The header annotation asks for more N-terminal gaps than the sequence is short by. Correct K."],
  ["Unsupported character 'x' at alignment position N", "Only the 20 standard residues, ambiguity codes (B, Z, X, J, U, O), '-' and '.' gaps and a trailing '*' are allowed. Remove digits, spaces inside names or other symbols."],
  ["The sequences appear to be nucleotides", "Only A/C/G/T/U/N were found. Translate the sequences to protein before visualising."],
  ["Unrecognised alignment format", "The file must start with '>' (FASTA/PIR), 'CLUSTAL', '# STOCKHOLM' or contain an MSF header."],
  ["Malformed PIR file", "PIR records need a '>P1;ID' header, a description line, and a sequence ending in '*'."],
  ["Unsupported file extension", "Rename the file to .fasta, .fa, .faa, .pir, .aln, .sto, .msf or .msa."],
  ["File exceeds the 30 MB upload limit", "Split the alignment or remove unneeded sequences."],
  ["Export region contains too many residues / PNG too large", "Select a smaller region, lower the DPI or cell size, or export as PDF."],
];

const Code = ({ children }) => <pre className="overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">{children}</pre>;
const Row = ({ k, v }) => <tr className="border-b border-slate-100"><td className="w-56 py-2 pr-4 align-top font-mono text-xs text-slate-900">{k}</td><td className="py-2 text-slate-700">{v}</td></tr>;

export default function Documentation() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  }, [hash]);
  return (
    <PageShell testId="documentation-page" eyebrow="Documentation" title="Using the visualizer"
      intro="Supported formats, alignment requirements, viewer and edit controls, export options and common errors.">
      <VideoOverview />
      <Block title="1. Supported input formats" id="formats">
        <table className="w-full text-sm"><tbody>
          <Row k=".fasta  .fa  .faa" v="Aligned FASTA. Headers start with '>'; the first word is the sequence identifier." />
          <Row k=".pir" v="PIR/NBRF (>P1;ID, description line, sequence terminated by '*'). Parsed with Bio.SeqIO 'pir'." />
          <Row k=".aln" v="Clustal alignment (Bio.AlignIO 'clustal')." />
          <Row k=".sto" v="Stockholm alignment (Bio.AlignIO 'stockholm')." />
          <Row k=".msf" v="GCG MSF alignment (Bio.AlignIO 'msf')." />
          <Row k=".msa" v="Generic extension for any of the formats above." />
        </tbody></table>
        <p>The format is always detected from the file content (FASTA, PIR, Clustal, Stockholm or MSF), also for pasted text; the extension only has to be one of those listed.</p>
        <div className="grid gap-4 md:grid-cols-2"><Code>{FASTA_EX}</Code><Code>{PIR_EX}</Code></div>
        <p>Download a synthetic test file: <a className="text-blue-700 hover:underline" href={`${API}/samples/small/download`} data-testid="download-sample-small">demo_small.fasta</a></p>
      </Block>
      <Block title="2. Alignment requirements" id="requirements">
        <ul className="list-disc space-y-1 pl-5">
          <li>Sequences must be <b>pre-aligned</b>. ProteinColorBead does not automatically realign sequences or insert gaps during alignment loading. However, users can manually adjust residue positions and gap placement in Edit Alignment mode. Editing operations preserve amino acid identities and sequence order, and do not automatically introduce new alignment columns.</li>
          <li><b>Unequal lengths</b> (FASTA/PIR): shorter sequences are completed with <b>terminal gaps</b>. By default the missing positions are added at the C-terminus, and the workspace shows a notice offering N-terminal padding instead. To set N-terminal gaps per sequence explicitly, add <code className="font-mono text-xs">nterm_gaps=K</code> to the header (e.g. <code className="font-mono text-xs">&gt;seq2 nterm_gaps=3</code>). The remaining missing positions are then added at the C-terminus. Block formats (Clustal, Stockholm, MSF) must already have equal lengths.</li>
          <li>Protein alphabet only. Lowercase letters are converted to uppercase, '.' is treated as a gap, and a trailing '*' is removed.</li>
          <li>Recommended scale: 20–200 sequences and up to 2,000 positions. Hard limits: 30 MB per file, 20,000 sequences, 100,000 positions, 40 million alignment characters in total. Export size limits are separate (see Export).</li>
        </ul>
      </Block>
      <Block title="3. Viewer controls" id="controls">
        <table className="w-full text-sm"><tbody>
          <Row k="Scroll / Shift + scroll" v="Vertical / horizontal scrolling. Sequence identifiers and the position ruler stay fixed." />
          <Row k="Ctrl (⌘) + wheel" v="Smooth zoom centred on the cursor (10%–400%). The toolbar +/− buttons zoom around the centre." />
          <Row k="Drag on the grid" v="Select a rectangular region (sequences × positions). Click a single residue to select that position." />
          <Row k="Click / drag on the ruler" v="Select one or more alignment columns across all sequences." />
          <Row k="Click / drag on identifiers" v="Select whole sequences." />
          <Row k="Esc / ✕" v="Clear the selection." />
          <Row k="Reset view" v="Return to 100% zoom, scroll to the origin and clear the selection." />
          <Row k="Hover" v="Tooltip with residue identity, sequence name, alignment position, residue number and properties." />
        </tbody></table>
        <p>Only the residues visible in the viewport are drawn, so 200 × 2,000 alignments stay responsive.</p>
        <p>These controls describe View mode. In Edit Alignment mode, dragging moves residues and rows instead, and Shift + drag selects a block (see <a className="text-blue-700 hover:underline" href="#edit-controls" data-testid="docs-edit-controls-link">Edit controls</a>).</p>
      </Block>
      <Block title="4. Edit controls" id="edit-controls">
        <table className="w-full text-sm" data-testid="edit-controls-table"><tbody>
          <Row k="Edit alignment" v="Switch from viewing to manually editing the alignment." />
          <Row k="Drag residue" v="Drag an amino acid symbol horizontally across available gaps to adjust its alignment position. It cannot cross another residue and stops at the last valid position." />
          <Row k="Shift + drag" v="Draw a rectangular selection around residues and gaps, including regions spanning multiple sequences." />
          <Row k="Drag selected block" v="Move selected residues together while preserving their relative positions and internal gaps. All selected rows move by the same number of columns, or not at all." />
          <Row k="Reorder rows" v="Drag a sequence identifier or row handle vertically to change the sequence display order without modifying its residues." />
          <Row k="Select rows" v="On sequence identifiers or row handles: Ctrl + click (⌘ + click on macOS) adds or removes a row; Shift + click selects a consecutive range of rows. Esc clears the row selection." />
          <Row k="Move selected rows" v="Drag any selected identifier or row handle vertically to move all selected complete rows together. Their relative order, residues and gap patterns are preserved; non-consecutive rows are grouped together at the drop position. Residues are never transferred between sequences." />
          <Row k="Auto-scroll" v="Automatically scroll the alignment when dragging or extending a selection near the viewport edges." />
          <Row k="Undo / Redo" v="Undo or restore previous manual editing operations (Ctrl + Z / Ctrl + Shift + Z)." />
          <Row k="Delete selected sequences" v="Remove the sequence rows selected by their identifiers (Ctrl/Cmd + click or Shift + click). Alignment length, column numbering and gap-only columns are kept, at least one sequence always remains, and Undo or Restore original brings deleted sequences back." />
          <Row k="Restore original" v="Discard manual alignment edits and restore the original uploaded alignment." />
          <Row k="Download edited FASTA" v="Download the manually edited alignment, preserving residue identities, gap positions, sequence identifiers, and row order." />
          <Row k="View" v="Return to the standard visualizer to inspect and export the edited alignment." />
        </tbody></table>
        <p>Gaps are passive positions and are not dragged themselves. No alignment columns are inserted automatically, and amino acid identities and the residue order within each sequence never change. ProteinColorBead does not realign or optimize alignments automatically.</p>
      </Block>
      <Block title="5. Figure customization" id="customization">
        <p>Symbol size, horizontal and vertical spacing, residue letter size, font family, label size, numbering interval, background colour, and cell size or figure dimensions all apply to both the viewer and the export. Colours and shapes are fixed by the method and cannot be changed. <b>Reset to scientific defaults</b> restores the reference parameters.</p>
        <table className="w-full text-sm" data-testid="customization-table"><tbody>
          <Row k="Alignment layout" v="Choose Continuous or Wrapped visualization. Wrapped mode displays the alignment as vertically stacked blocks, with a configurable number of columns per block and a column-range header for each block." />
          <Row k="Columns per block" v="Set the number of alignment columns displayed in each wrapped block, including gaps. The default is 60." />
          <Row k="Colour Settings" v="Choose the Original, Pastel or High contrast palette and adjust Colour intensity (25–100%) and Colour contrast (80–130%). Only the red, blue and yellow fills change; white, black, gaps and non-standard residues keep their appearance. Applies to the visualizer, its legend, the Property Barcode and exports; Reset to original colours restores the reference colours." />
          <Row k="Property Barcode" v="Optional component, shown by default; Show Property Barcode switches it off or on. Displays a physicochemical property bar beneath each alignment column. Each bar shows the proportions of ProteinColorBead symbol categories, including gaps, and updates automatically when the alignment is edited." />
        </tbody></table>
        <p>Wrapped mode is available in View mode and in PNG, SVG, and PDF exports, while Edit Alignment mode retains the Continuous layout. Wrapping changes only the arrangement of columns: symbols, spacing, sequence order and column numbers are unchanged. A wrapped PDF taller than 200 in (the page limit of common PDF viewers) is split into several pages, each holding complete blocks with their headers.</p>
        <p data-testid="docs-property-track">The Physicochemical Property Barcode represents symbol-category composition, not sequence conservation. Every sequence contributes one observation per column (a residue or a gap), so the categories of each bar add up to 100%: hydrophobic (white), negatively ionizable (red), positively ionizable (blue), sulfur-containing (yellow), polar uncharged (one category, drawn as equal red and blue halves), backbone-special (black), gaps (grey) and other non-standard residues (hatched grey). Hiding property colours does not change the barcode, which always shows residue composition rather than the currently visible symbol fills. The barcode supports Continuous and Wrapped layouts (one barcode beneath every block) and can be included in PNG, SVG, and PDF exports; a region export uses only the exported rows and columns.</p>
      </Block>
      <Block title="6. Export" id="export">
        <table className="w-full text-sm"><tbody>
          <Row k="PNG" v="Raster image at 150, 300 or 600 DPI, or a custom value from 50 to 1200. The DPI is stored in the file metadata." />
          <Row k="SVG" v="Vector graphics. Residue letters are outlines; identifiers and numbers are editable text." />
          <Row k="PDF" v="Vector PDF with embedded TrueType fonts, ready for journal submission." />
          <Row k="Region" v="Complete alignment or the current selection. Position numbers keep the original alignment coordinates." />
          <Row k="Content" v="Exported figures contain the alignment: symbols, sequence identifiers and position numbers, plus the Property Barcode when it is shown. Include Property Barcode legend (on by default) adds the eight-category barcode legend below the figure; the amino acid symbol legend is not part of the figure and is available separately on the Methodology &amp; Legend page." />
          <Row k="Edited FASTA" v="Alignment data, not a figure: the current edited alignment as aligned FASTA (Download Edited FASTA)." />
        </tbody></table>
        <p>Limits: 200,000 residues per PNG/PDF export, 100,000 per SVG, 200 megapixels per PNG. For larger alignments, export regions.</p>
        <p>In addition to exporting figures as PNG, SVG, or PDF, users can download a manually edited alignment in FASTA format using <b>Download Edited FASTA</b>. The downloaded file preserves the edited gap positions, amino acid sequences, sequence identifiers, and current row order. Figure exports reflect the currently displayed alignment, including any manual edits.</p>
        <p>PNG, SVG and PDF are visualization figure formats; FASTA is the editable sequence alignment data format. Downloading a figure does not save the edited alignment: use Download Edited FASTA to keep it. The edited file is saved under a new name (<code className="font-mono text-xs">name_edited.fasta</code>), so the original uploaded FASTA is never overwritten.</p>
      </Block>
      <Block title="7. Common errors" id="errors">
        <table className="w-full text-sm" data-testid="common-errors-table"><tbody>
          {ERRORS.map(([k, v]) => <Row key={k} k={k} v={v} />)}
        </tbody></table>
      </Block>
      <Block title="8. HTTP API" id="api">
        <Code>{`GET  /api/symbols                symbol specification (geometry, colours, properties)
POST /api/alignment/parse         multipart 'file' → {ids, sequences, length, format, warnings}
POST /api/alignment/parse-text    {text, filename}
POST /api/export                  {ids, sequences, format: png|svg|pdf, dpi, region?, settings}
GET  /api/reference/legend        Matplotlib legend (png|svg|pdf)`}</Code>
      </Block>
    </PageShell>
  );
}
