import { AnalyzeForm } from "@/components/analyze/AnalyzeForm";
import { parseServerEnv } from "@/server/env";

export const dynamic = "force-dynamic";

function aiIsConfigured(): boolean {
  try {
    return parseServerEnv(process.env).llm !== null;
  } catch {
    return false;
  }
}

export default function HomePage() {
  return (
    <main id="main-content" tabIndex={-1} className="page">
      <h1>Check a message, offer, email, or link before you act.</h1>
      <p className="lede">
        AI Scam Shield gives you an educational second opinion on suspicious
        digital messages. It explains what it noticed and what to do next.
      </p>

      <AnalyzeForm aiConfigured={aiIsConfigured()} />

      <section aria-labelledby="privacy-heading">
        <h2 id="privacy-heading">Private by design</h2>
        <p>
          No account, no cookies, and no stored scans. Text is analyzed in
          memory on the server and is not kept after the request completes.
        </p>
      </section>
    </main>
  );
}
