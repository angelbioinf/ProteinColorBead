import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { ABOUT } from "@/config/about";

// Same path as the previous lucide Hexagon icon (24x24, stroke 2, round joins).
const HEX_PATH = "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z";
// Split line through the centre (12,12) and the opposite vertices (21,6.845)/(3,17.155), as in the Y/W symbols.
const RED_HALF = "-15,27.465 39,-3.465 39,-20 -15,-20";
const BLUE_HALF = "-15,27.465 39,-3.465 39,40 -15,40";

const BrandMark = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" data-testid="brand-logo-icon">
    <defs>
      <clipPath id="pcb-logo-red"><polygon points={RED_HALF} /></clipPath>
      <clipPath id="pcb-logo-blue"><polygon points={BLUE_HALF} /></clipPath>
    </defs>
    {[["#FF0000", "pcb-logo-red"], ["#0000FF", "pcb-logo-blue"]].map(([c, clip]) => (
      <path key={c} d={HEX_PATH} fill={c} stroke={c} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" clipPath={`url(#${clip})`} />
    ))}
  </svg>
);

const LINKS = [
  { to: "/", label: "Home", id: "home" },
  { to: "/visualizer", label: "MSA Visualizer", id: "visualizer" },
  { to: "/methodology", label: "Methodology & Legend", id: "methodology" },
  { to: "/docs", label: "Documentation", id: "docs" },
  { to: "/about", label: "About", id: "about" },
  { to: "/privacy", label: "Privacy", id: "privacy" },
];

function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 h-14 border-b border-slate-200 bg-white/90 backdrop-blur-md">
      <div className="flex h-full items-center gap-6 px-4 lg:px-8">
        <Link to="/" data-testid="navbar-brand-link" className="flex items-center gap-2 shrink-0">
          <BrandMark />
          <span className="font-serif-display text-[17px] font-semibold tracking-tight text-slate-900">ProteinColorBead</span>
        </Link>
        <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === "/"}
              data-testid={`nav-link-${l.id}`}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] transition-colors ${
                  isActive ? "bg-blue-50 text-blue-700 font-medium" : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-xs text-slate-500 sm:flex-row sm:justify-between">
        <span className="font-mono" data-testid="footer-version">ProteinColorBead · v{ABOUT.version}</span>
        <span>Files are processed temporarily and never stored. <Link to="/privacy" className="text-blue-700 hover:underline" data-testid="footer-privacy-link">Privacy</Link></span>
      </div>
    </footer>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  const workspace = pathname.startsWith("/visualizer");
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <SiteHeader />
      <main>
        <Outlet />
      </main>
      {!workspace && <SiteFooter />}
    </div>
  );
}
