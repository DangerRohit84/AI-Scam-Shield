import type { Metadata } from "next";
import Link from "next/link";

import { Checklist } from "@/components/prevention/Checklist";
import { InfoCard } from "@/components/prevention/InfoCard";

export const metadata: Metadata = {
  title: "Prevention center",
  description:
    "Practical habits that reduce the harm of scam messages, links, emails, and offers.",
};

export default function PreventionPage() {
  return (
    <main id="main-content" tabIndex={-1} className="page">
      <h1>Prevention center</h1>
      <p className="lede">
        Most scams rely on speed, secrecy, and a channel the sender controls.
        These habits slow that down and keep decisions in your hands.
      </p>

      <Checklist />

      <section aria-labelledby="habits-heading">
        <h2 id="habits-heading">Three habits that stop most attempts</h2>
        <div className="card-grid">
          <InfoCard title="Pause the deadline">
            <p>
              Urgency is a tactic. A real bank, employer, or family member can
              wait while you check through a channel you already trust.
            </p>
          </InfoCard>
          <InfoCard title="Verify out of band">
            <p>
              Use an app or phone number you already have. Never use a link,
              number, account, or address supplied by the message itself.
            </p>
          </InfoCard>
          <InfoCard title="Protect the last lock">
            <p>
              OTPs, PINs, passwords, and card codes are not support information.
              Sharing them gives a stranger control of the account.
            </p>
          </InfoCard>
        </div>
      </section>

      <section aria-labelledby="practice-heading">
        <h2 id="practice-heading">Practise the patterns</h2>
        <p>
          Read short fictional case files, then test yourself with a local quiz.
          Nothing you type is saved.
        </p>
        <p>
          <Link href="/library">Browse the library</Link> and{" "}
          <Link href="/quiz">try the quiz</Link>.
        </p>
      </section>
    </main>
  );
}
