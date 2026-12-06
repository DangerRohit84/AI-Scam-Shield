import type { EmailHeaders } from "../parsing/email";
import type { ExtractedUrl } from "../parsing/url";
import type { InputKind, Signal } from "../schemas/result";

/** Bounded page facts supplied by the URL use case (Task 8). */
export type PageFormCounts = {
  password: number;
  email: number;
  hidden: number;
};

export type PageContext = {
  finalUrl: string;
  title: string | null;
  text: string;
  formCounts: PageFormCounts;
  warnings: string[];
  /**
   * Fully resolved HTTP(S) form action URLs. Optional because callers that
   * only have bounded text/form facts can omit it; cross-domain action checks
   * are skipped when absent.
   */
  formActions?: readonly string[];
};

export type DetectionSource = "input" | "page";

/**
 * Everything a detector may inspect. `text` is the original string; offsets
 * always index it, never a normalized copy. For URL input the engine supplies
 * the parsed URL in `urls` with offsets into `text`.
 */
export type DetectionContext = {
  inputKind: InputKind;
  source: DetectionSource;
  text: string;
  urls: readonly ExtractedUrl[];
  email: EmailHeaders | null;
  page: PageContext | null;
};

export type Detector = (context: DetectionContext) => Signal[];

/** One reviewed phrase group in a lexicon. */
export type PhraseGroup = {
  signalId: string;
  phrases: readonly string[];
};

/** Versioned, data-only lexicon. */
export type Lexicon = {
  version: string;
  groups: readonly PhraseGroup[];
};
