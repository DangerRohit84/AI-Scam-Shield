import type { Metadata } from "next";
import Link from "next/link";

import { QuizFlow } from "@/components/quiz/QuizFlow";

export const metadata: Metadata = {
  title: "Scam spotting quiz",
  description:
    "Eight short scenarios with immediate explanations. Your answers stay on this page.",
};

export default function QuizPage() {
  return (
    <main id="main-content" tabIndex={-1} className="page">
      <h1>Scam spotting quiz</h1>
      <p className="lede">
        Read each scenario and choose the safest response. Feedback appears only
        after you submit an answer. There is no timer, and your answers are not
        saved.
      </p>
      <QuizFlow />
      <p>
        Want the patterns first? <Link href="/library">Browse the library</Link>.
      </p>
    </main>
  );
}
