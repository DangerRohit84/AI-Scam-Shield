export default function HomePage() {
  return (
    <main id="main-content" tabIndex={-1} className="page">
      <h1>Check a message, offer, email, or link before you act.</h1>
      <p className="lede">
        AI Scam Shield is an educational second opinion for suspicious digital
        messages. The analyzer is being built in the next implementation tasks.
      </p>
      <section aria-labelledby="privacy-heading">
        <h2 id="privacy-heading">Private by design</h2>
        <p>
          No account, no cookies, and no stored scans. Text will be analyzed in
          memory on the server and is not kept after the request completes.
        </p>
      </section>
    </main>
  );
}
