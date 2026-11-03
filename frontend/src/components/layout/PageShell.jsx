export const PageShell = ({ eyebrow, title, intro, children, testId }) => (
  <div className="mx-auto max-w-5xl px-6 py-14 lg:py-20" data-testid={testId}>
    <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-blue-700">{eyebrow}</p>
    <h1 className="mt-3 font-serif-display text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">{title}</h1>
    {intro && <p className="mt-5 max-w-3xl text-base leading-relaxed text-slate-600">{intro}</p>}
    <div className="prose-sci mt-12 space-y-14">{children}</div>
  </div>
);

export const Block = ({ title, id, children }) => (
  <section id={id} className="scroll-mt-20">
    <h2 className="border-b border-slate-200 pb-2 text-lg font-semibold text-slate-900">{title}</h2>
    <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700">{children}</div>
  </section>
);
