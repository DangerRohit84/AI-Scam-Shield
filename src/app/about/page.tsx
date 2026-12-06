import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About",
  description:
    "How AI Scam Shield works, what it does not do, and its accessibility approach.",
};

export default function AboutPage() {
  return (
    <main id="main-content" tabIndex={-1} className="page">
      <h1>About AI Scam Shield</h1>
      <p className="lede">
        AI Scam Shield is a free educational tool that highlights possible scam
        signals in messages, emails, offers, and links. It explains its reasoning
        and suggests safer next steps.
      </p>

      <section aria-labelledby="privacy-heading">
        <h2 id="privacy-heading">Privacy and data</h2>
        <p>
          There are no accounts, cookies, or analytics. The site does not keep a
          history of your scans. Pasted text is analyzed in memory for the
          request and is not stored after the response completes.
        </p>
      </section>

      <section aria-labelledby="ai-heading">
        <h2 id="ai-heading">AI wording is optional</h2>
        <p>
          A deterministic rule engine produces the score, signals, and advice.
          AI wording is optional. It is requested only when you tick the box
          before you submit a scan, and a failed AI request never blocks the
          deterministic result.
        </p>
      </section>

      <section aria-labelledby="limits-heading">
        <h2 id="limits-heading">Limits</h2>
        <p>
          The tool uses heuristics, not proof. A low score is not a guarantee
          that a message is legitimate, and a high score is not legal proof of
          fraud. This is an educational tool, not legal or financial advice.
        </p>
        <p>
          This is a served web app. It has no offline mode and no installable
          app. English first; Hinglish support is limited and may not cover
          every phrase.
        </p>
      </section>

      <section aria-labelledby="accessibility-heading">
        <h2 id="accessibility-heading">Accessibility</h2>
        <p>
          We aim to meet WCAG 2.2 AA. The site uses semantic HTML, native
          controls, visible focus, and no color-only meaning. If you find a
          barrier, report it through the project repository so it can be fixed.
        </p>
      </section>
    </main>
  );
}
