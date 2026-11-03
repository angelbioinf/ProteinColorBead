import { PageShell, Block } from "@/components/layout/PageShell";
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
  ["Unsupported file extension", "Rename the file to .fasta, .fa, .faa, .pir, .msa or .aln."],
  ["File exceeds the 30 MB upload limit", "Split the alignment or remove unneeded sequences."],
  ["Export region contains too many residues / PNG too large", "Select a smaller region, lower the DPI or cell size, or export as PDF."],
];

const Code = ({ children }) => <pre className="overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">{children}</pre>;
const Row = ({ k, v }) => <tr className="border-b border-slate-100"><td className="w-56 py-2 pr-4 align-top font-mono text-xs text-slate-900">{k}</td><td className="py-2 text-slate-700">{v}</td></tr>;

export default function Documentation() {
  return (
    <PageShell testId="documentation-page" eyebrow="Documentation" title="Using the visualizer"
      intro="Supported formats, alignment requirements, viewer controls, export options and common errors.">
      <Block title="1. Supported input formats" id="formats">
        <table className="w-full text-sm"><tbody>
          <Row k=".fasta  .fa  .faa" v="Aligned FASTA. Headers start with '>'; the first word is the sequence identifier." />
          <Row k=".pir" v="PIR/NBRF (>P1;ID, description line, sequence terminated by '*'). Parsed with Bio.SeqIO 'pir'." />
          <Row k=".msa" v="Format detected from content: aligned FASTA, PIR, Clustal, Stockholm or MSF." />
          <Row k=".aln" v="Clustal alignment (Bio.AlignIO 'clustal')." />
        </tbody></table>
        <div className="grid gap-4 md:grid-cols-2"><Code>{FASTA_EX}</Code><Code>{PIR_EX}</Code></div>
        <p>Download a synthetic test file: <a className="text-blue-700 hover:underline" href={`${API}/samples/small/download`} data-testid="download-sample-small">demo_small.fasta</a></p>
      </Block>
      <Block title="2. Alignment requirements" id="requirements">
        <ul className="list-disc space-y-1 pl-5">
          <li>Sequences must be <b>pre-aligned</b>. The tool never realigns and never inserts internal gaps.</li>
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
      </Block>
      <Block title="4. Figure customization" id="customization">
        <p>Symbol size, horizontal and vertical spacing, residue letter size, font family, label size, numbering interval, background colour, and cell size or figure dimensions all apply to both the viewer and the export. Colours and shapes are fixed by the method and cannot be changed. <b>Reset to scientific defaults</b> restores the reference parameters.</p>
      </Block>
      <Block title="5. Export" id="export">
        <table className="w-full text-sm"><tbody>
          <Row k="PNG" v="Raster image at 150, 300 or 600 DPI, or a custom value from 50 to 1200. The DPI is stored in the file metadata." />
          <Row k="SVG" v="Vector graphics. Residue letters are outlines; identifiers and numbers are editable text." />
          <Row k="PDF" v="Vector PDF with embedded TrueType fonts, ready for journal submission." />
          <Row k="Region" v="Complete alignment or the current selection. Position numbers keep the original alignment coordinates." />
          <Row k="Content" v="Exported figures contain only the alignment: symbols, sequence identifiers and position numbers, with no legend." />
        </tbody></table>
        <p>Limits: 200,000 residues per PNG/PDF export, 100,000 per SVG, 200 megapixels per PNG. For larger alignments, export regions.</p>
      </Block>
      <Block title="6. Common errors" id="errors">
        <table className="w-full text-sm" data-testid="common-errors-table"><tbody>
          {ERRORS.map(([k, v]) => <Row key={k} k={k} v={v} />)}
        </tbody></table>
      </Block>
      <Block title="7. HTTP API" id="api">
        <Code>{`GET  /api/symbols                symbol specification (geometry, colours, properties)
POST /api/alignment/parse         multipart 'file' → {ids, sequences, length, format, warnings}
POST /api/alignment/parse-text    {text, filename}
POST /api/export                  {ids, sequences, format: png|svg|pdf, dpi, region?, settings}
GET  /api/reference/legend        Matplotlib legend (png|svg|pdf)`}</Code>
      </Block>
    </PageShell>
  );
}
