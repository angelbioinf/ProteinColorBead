import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp } from "@/context/AppContext";
import { fetchSample } from "@/lib/api";
import { StaticAlignment } from "@/components/msa/StaticAlignment";
import { LegendStrip } from "@/components/msa/LegendGrid";
import { WatchIntroVideoButton } from "@/components/intro/IntroVideo";

const STEPS = [
  ["01", "Upload", "Provide a pre-aligned protein MSA in FASTA, PIR or MSA format. The alignment is validated and displayed without realignment."],
  ["02", "Inspect", "Scroll, zoom and select regions in a viewport-rendered canvas. Hover any residue for its physicochemical profile. Sequence order and residue positions can be adjusted manually in the interactive editor."],
  ["03", "Publish", "Export the full alignment or a selected region as PNG (300/600 DPI), SVG or PDF rendered with Matplotlib."],
];

export default function Home() {
  const { spec } = useApp();
  const [sample, setSample] = useState(null);
  useEffect(() => {
    fetchSample("small").then(setSample).catch(() => {});
  }, []);

  return (
    <div data-testid="home-page">
      <section className="border-b border-slate-200">
        <div className="mx-auto grid max-w-7xl gap-12 px-6 py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:px-8 lg:py-24">
          <div className="fade-up">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-blue-700">Bioinformatics · Multiple Sequence Alignment</p>
            <h1 className="mt-5 font-serif-display text-4xl font-semibold leading-[1.05] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl" data-testid="home-title">
              ProteinColorBead
            </h1>
            <p className="mt-4 max-w-xl font-serif-display text-lg leading-snug text-slate-800 md:text-xl" data-testid="home-subtitle">
              Physicochemical visualization of protein sequences and multiple sequence alignments
            </p>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600" data-testid="home-description">
              A scientific visualization tool that represents amino acids using colors, geometric shapes, and sizes to highlight physicochemical properties, conservation, and variation across protein sequences and alignments.
            </p>
            <div className="mt-9 inline-flex max-w-full flex-col gap-3" data-testid="home-actions">
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg" className="bg-blue-600 hover:bg-blue-700" data-testid="upload-alignment-button">
                  <Link to="/visualizer"><Upload className="mr-2 h-4 w-4" /> Upload Alignment</Link>
                </Button>
                <Button asChild size="lg" variant="outline" data-testid="view-methodology-button">
                  <Link to="/methodology">Methodology & Legend <ArrowRight className="ml-2 h-4 w-4" /></Link>
                </Button>
              </div>
              <WatchIntroVideoButton />
            </div>
            <p className="mt-6 font-mono text-xs text-slate-500">No registration · files processed temporarily · Biopython + Matplotlib</p>
          </div>
          <figure className="fade-up min-w-0 [animation-delay:120ms]">
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_1px_0_rgba(15,23,42,0.04),0_24px_48px_-24px_rgba(15,23,42,0.18)]">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-2 font-mono text-[10.5px] text-slate-500">
                <span>demo_small.fasta · 24 × 109</span><span>ColorBead representation</span>
              </div>
              <div className="overflow-x-auto p-4" data-testid="home-representative-visualization">
                {spec && sample ? <StaticAlignment spec={spec} alignment={sample} rows={10} cols={26} u={24} labelW={112} /> : <div className="h-[270px] animate-pulse rounded bg-slate-50" />}
              </div>
            </div>
            <figcaption className="mt-3 text-xs text-slate-500">Figure 1. Representative rendering of a synthetic cytochrome c-like alignment. Positions 1–26 of the first 10 sequences.</figcaption>
          </figure>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-16 lg:px-8">
        <div className="grid gap-10 md:grid-cols-3">
          {STEPS.map(([n, t, d]) => (
            <div key={n} className="border-t border-slate-900 pt-5">
              <span className="font-mono text-xs text-blue-700">{n}</span>
              <h2 className="mt-2 text-lg font-semibold text-slate-900">{t}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-slate-200 bg-slate-50/60">
        <div className="mx-auto max-w-7xl px-6 py-16 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-500">Symbol alphabet</p>
              <h2 className="mt-2 text-lg font-semibold text-slate-900">Twenty amino acids, one physicochemical language</h2>
            </div>
            <Link to="/methodology" className="text-sm text-blue-700 hover:underline" data-testid="home-legend-link">Full legend →</Link>
          </div>
          <div className="mt-8">{spec && <LegendStrip spec={spec} size={44} />}</div>
        </div>
      </section>
    </div>
  );
}
