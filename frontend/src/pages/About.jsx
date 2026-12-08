import { Link } from "react-router-dom";
import { PageShell, Block } from "@/components/layout/PageShell";
import { ABOUT } from "@/config/about";

export default function About() {
  const a = ABOUT;
  return (
    <PageShell testId="about-page" eyebrow="About" title={a.projectName} intro={a.summary}>
      <Block title="Author">
        <ul className="space-y-2" data-testid="about-authors">
          {a.authors.map((p) => (
            <li key={p.name}><span className="font-semibold text-slate-900">{p.name}</span> <span className="text-slate-500">· {p.role}</span>{p.email && <span className="ml-2 text-xs text-slate-600">Email: <a href={`mailto:${p.email}`} className="font-mono text-blue-700 hover:underline" data-testid="about-author-email">{p.email}</a></span>}</li>
          ))}
        </ul>
      </Block>
      <Block title="Institutional affiliation">
        <p data-testid="about-affiliation">
          {a.affiliation.lines.map((l) => <span key={l} className="block">{l}</span>)}
          <span className="block">Website: <a href={a.affiliation.url} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline" data-testid="about-affiliation-website">{a.affiliation.url}</a></span>
        </p>
      </Block>
      <Block title="How to cite">
        <p className="font-semibold text-slate-900">Software</p>
        <p data-testid="about-software-citation">{a.software.citationPrefix} <a href={`https://doi.org/${a.software.doi}`} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline" data-testid="about-software-doi-link">{`https://doi.org/${a.software.doi}`}</a></p>
        <pre className="overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-4 font-mono text-xs" data-testid="about-software-bibtex">{a.software.bibtex}</pre>
        <p className="text-sm">All versions (Zenodo record): <a href={`https://doi.org/${a.software.conceptDoi}`} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline" data-testid="about-software-concept-doi-link">{`https://doi.org/${a.software.conceptDoi}`}</a></p>
        <p className="pt-2 font-semibold text-slate-900">Scientific article (in preparation)</p>
        <p data-testid="about-citation">{a.citation}</p>
        <pre className="overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-4 font-mono text-xs" data-testid="about-article-bibtex">{a.bibtex}</pre>
      </Block>
      <Block title="License">
        <div className="space-y-2" data-testid="about-license">
          <p>ProteinColorBead is distributed under the MIT License.</p>
          <p>Copyright © 2026 Angel Gonzalez Wong.<span className="block">Developed at the Universitat Autònoma de Barcelona (UAB).</span></p>
          <p>The MIT License permits the use, modification and redistribution of the software, provided that the original copyright and license notices are retained.</p>
          <p><Link to="/license" className="text-blue-700 hover:underline" data-testid="about-license-link">View full MIT License</Link></p>
        </div>
      </Block>
      <Block title="Acknowledgments">
        <ul className="list-disc space-y-1 pl-5">{a.acknowledgments.map((x) => <li key={x}>{x}</li>)}</ul>
      </Block>
      <Block title="Contact">
        <p className="text-sm"><a href={`mailto:${a.contact}`} className="font-mono text-blue-700 hover:underline" data-testid="about-contact-email">{a.contact}</a> <span className="font-mono text-xs text-slate-500" data-testid="about-version">· Version {a.version} · 2026</span></p>
      </Block>
    </PageShell>
  );
}
