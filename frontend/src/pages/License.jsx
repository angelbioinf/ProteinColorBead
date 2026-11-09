import { useEffect, useState } from "react";
import { PageShell } from "@/components/layout/PageShell";

// Displays the repository LICENSE file verbatim (frontend/public/LICENSE.txt is an identical copy).
export default function License() {
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch("/LICENSE.txt")
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then(setText)
      .catch(() => setFailed(true));
  }, []);
  return (
    <PageShell testId="license-page" eyebrow="License" title="MIT License">
      {failed ? (
        <p data-testid="license-error">The license text could not be loaded. <a href="/LICENSE.txt" className="text-blue-700 hover:underline">Open LICENSE.txt</a></p>
      ) : (
        <pre className="whitespace-pre-wrap break-words rounded-md border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800" data-testid="license-text">{text}</pre>
      )}
    </PageShell>
  );
}
