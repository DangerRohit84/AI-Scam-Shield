import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} className="page">
      <h1>Page not found</h1>
      <p>The page you asked for does not exist or has moved.</p>
      <p>You can still check a message or learn about common scams:</p>
      <ul className="recovery-links">
        <li>
          <Link href="/">Check a suspicious message</Link>
        </li>
        <li>
          <Link href="/library">Browse the library</Link>
        </li>
        <li>
          <Link href="/prevention">Open prevention center</Link>
        </li>
      </ul>
    </main>
  );
}
