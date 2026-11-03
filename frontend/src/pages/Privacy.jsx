import { PageShell, Block } from "@/components/layout/PageShell";

export default function Privacy() {
  return (
    <PageShell testId="privacy-page" eyebrow="Privacy" title="File processing & data handling"
      intro="The tool requires no account and keeps no database of user data.">
      <Block title="Uploaded files">
        <ul className="list-disc space-y-1 pl-5">
          <li>Each uploaded file is written to a temporary file on the server and parsed with Biopython. The temporary file is <b>deleted as soon as parsing finishes</b>, whether parsing succeeds or fails.</li>
          <li>The parsed sequences go back to your browser and stay only in its memory. Closing or reloading the page discards them.</li>
          <li>Files larger than 30 MB are rejected before they are processed.</li>
        </ul>
      </Block>
      <Block title="Figure export">
        <p>For export, the browser sends the sequences (or the selected region) and the figure settings to the server. The figure is rendered in memory with Matplotlib and returned as a download. Nothing is written to disk or kept.</p>
      </Block>
      <Block title="Logs">
        <p>The web server may log technical request metadata, such as time, endpoint, status code and IP address, for security and rate limiting. Sequence content and file names are not logged by the application.</p>
      </Block>
      <Block title="Cookies & tracking">
        <p>The application sets no cookies and uses no analytics or third-party trackers. Web fonts are served by the application itself.</p>
      </Block>
      <Block title="Confidential data">
        <p>For unpublished or confidential sequences, the institution can run its own instance. See the <a href="https://github.com/angelbioinf/ProteinColorBead/blob/main/docs/DEPLOYMENT.md" target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline" data-testid="privacy-deployment-docs-link">deployment documentation</a> in the repository.</p>
      </Block>
    </PageShell>
  );
}
