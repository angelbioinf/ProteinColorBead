import { useApp } from "@/context/AppContext";
import { API } from "@/lib/api";
import { PageShell, Block } from "@/components/layout/PageShell";
import { SymbolGlyph } from "@/components/msa/SymbolGlyph";
import { LegendStrip, LegendTable } from "@/components/msa/LegendGrid";
import { asset } from "@/lib/basePath";

const ClassCard = ({ spec, cls }) => (
  <div className="rounded-lg border border-slate-200 p-4" data-testid={`class-card-${cls.key}`}>
    <div className="flex gap-1">{cls.members.map((m) => <SymbolGlyph key={m} spec={spec} code={m} size={40} testId={`class-${cls.key}-glyph-${m}`} />)}</div>
    <h3 className="mt-3 text-sm font-semibold text-slate-900">{cls.label}</h3>
    <p className="mt-1 text-xs leading-relaxed text-slate-600">{cls.description}</p>
  </div>
);

export default function Methodology() {
  const { spec } = useApp();
  return (
    <PageShell testId="methodology-page" eyebrow="Methodology & Legend" title="A Venn-inspired physicochemical alphabet"
      intro="Amino acid properties overlap. A residue can be aromatic and hydrophobic, polar, or positively ionizable. Conventional colour schemes cannot simultaneously convey these overlapping properties. Here each residue gets a symbol whose shape, size and colour combine its property classes, like overlapping regions of a Venn diagram.">
      <figure className="m-0 mb-12 flex justify-start">
        <img src={asset("/images/venn_physchem_encoding_scheme_v4_wm.webp")} alt="ProteinColorBead Venn diagram and physicochemical encoding scheme of the amino acid symbols"
          width={2000} height={926} className="h-auto w-full max-w-[703px]" data-testid="encoding-rules-venn-diagram" />
      </figure>
      <Block title="Encoding rules">
        <div data-testid="encoding-rules-layout">
          <ul className="space-y-4 text-[15px] leading-relaxed" data-testid="encoding-rules-text">
            <li><b>Colour</b>: white = non-polar; black = special (G, P); red = negatively ionizable; blue = positively ionizable; red/blue split fill = polar; yellow = sulfur-containing.</li>
            <li><b>Shape</b>: circle = standard residue; hexagon = aromatic ring; diamond = special backbone residues (G, P).</li>
            <li><b>Size</b>: large circles (I, L, M, E, R, K, Q); small circles (A, V, C, D, N, S, T).</li>
            <li><b>Gaps</b>: Gaps are small black dots.</li>
            <li><b>Non-standard residues</b>: X, B, Z, U, O, J are shown as grey labels without a symbol.</li>
          </ul>
        </div>
      </Block>
      {spec && (
        <>
          <Block title="Property classes">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{spec.classes.map((c) => <ClassCard key={c.key} spec={spec} cls={c} />)}</div>
          </Block>
          <Block title="Complete legend (20 amino acids)">
            <LegendTable spec={spec} />
          </Block>
          <Block title="Visualization and Export Consistency">
            <p data-testid="export-consistency-text">ProteinColorBead uses the same graphical specifications for on-screen visualization and exported figures, ensuring consistent amino acid shapes, sizes, colours, and spacing. This preserves the visual representation of protein alignments across different output formats.</p>
            <h3 className="pt-2 text-base font-semibold text-slate-900" data-testid="fidelity-check-subheading">Fidelity check: browser canvas vs. Matplotlib export engine</h3>
            <div className="grid gap-6">
              <figure className="rounded-lg border border-slate-200 p-4">
                <figcaption className="mb-3 font-mono text-[10.5px] uppercase tracking-wider text-slate-500">Interactive viewer (HTML canvas)</figcaption>
                <LegendStrip spec={spec} size={42} />
              </figure>
              <figure className="rounded-lg border border-slate-200 p-4">
                <figcaption className="mb-3 font-mono text-[10.5px] uppercase tracking-wider text-slate-500">Publication export (Matplotlib)</figcaption>
                <img src={`${API}/reference/legend?format=png`} alt="Matplotlib rendering of the 20 amino acid symbols" className="w-full" data-testid="matplotlib-reference-legend" />
              </figure>
            </div>
          </Block>
        </>
      )}
    </PageShell>
  );
}
