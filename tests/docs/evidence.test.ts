import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const SPEC_PATH =
  "docs/superpowers/specs/2026-12-06-ai-scam-shield-design.md";

const REQUIRED_DOCS = [
  "README.md",
  "SECURITY.md",
  "docs/ARCHITECTURE.md",
  "docs/THREAT_MODEL.md",
  "docs/TESTING.md",
  "docs/DEPLOYMENT.md",
  "docs/ACCESSIBILITY.md",
  "docs/DEMO.md",
] as const;

const EVIDENCE_LINKS = [
  "docs/ARCHITECTURE.md",
  "SECURITY.md",
  "docs/TESTING.md",
  "docs/ACCESSIBILITY.md",
  "docs/DEMO.md",
  SPEC_PATH,
] as const;

const LINK_PATTERN = /\[[^\]]+\]\(([^)\s]+)(?:\s+"[^"]*")?\)/gu;
const EXTERNAL_PREFIX = /^(?:https?:|mailto:|tel:|#|data:)/iu;

function read(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), "utf8");
}

function adrFiles(): string[] {
  return readdirSync(resolve(ROOT, "docs/adr"))
    .filter((name) => /^\d{4}-[a-z0-9-]+\.md$/u.test(name))
    .sort();
}

function evidencePages(): string[] {
  return [...REQUIRED_DOCS, ...adrFiles().map((name) => `docs/adr/${name}`)];
}

function relativeLinks(markdown: string): string[] {
  const links: string[] = [];

  for (const match of markdown.matchAll(LINK_PATTERN)) {
    const target = match[1];
    if (target === undefined || EXTERNAL_PREFIX.test(target)) {
      continue;
    }
    links.push(target);
  }

  return links;
}

const POSITIVE_CLAIMS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  {
    label: "offline operation",
    pattern: /\boffline\b/iu,
  },
  {
    label: "PWA claim",
    pattern: /\bPWA\b|\bprogressive\s+web\s+app\b/iu,
  },
  {
    label: "full Hindi/Telugu support",
    pattern: /\bfull\s+(?:Hindi|Telugu)\b|\b(?:supports?|offers?|available\s+in)\s+(?:Hindi|Telugu)\b/iu,
  },
  {
    label: "guaranteed score or outcome",
    pattern: /\bguarantee(?:s|d)?\b[^.\n]{0,40}\b(?:score|result|safety|accuracy|outcome)\b/iu,
  },
  {
    label: "100/100 claim",
    pattern: /\b100\s*\/\s*100\b/u,
  },
];

const NEGATION =
  /\b(?:not|no|never|cannot|can't|doesn't|does\s+not|isn't|without|non-|instead\s+of)\b/iu;

function copyFiles(): string[] {
  const docs = REQUIRED_DOCS.filter((doc) => doc !== "README.md");
  return [
    "README.md",
    ...docs,
    ...adrFiles().map((name) => `docs/adr/${name}`),
    "src/content/copy.ts",
    "src/app/about/page.tsx",
    "src/app/page.tsx",
    "src/app/layout.tsx",
  ];
}

describe("submission evidence", () => {
  it("has every required document and twelve numbered ADRs", () => {
    for (const doc of REQUIRED_DOCS) {
      expect(existsSync(resolve(ROOT, doc)), `missing ${doc}`).toBe(true);
    }

    const adrs = adrFiles();
    expect(adrs).toHaveLength(12);
    expect(adrs.map((name) => name.slice(0, 4))).toEqual([
      "0001",
      "0002",
      "0003",
      "0004",
      "0005",
      "0006",
      "0007",
      "0008",
      "0009",
      "0010",
      "0011",
      "0012",
    ]);
  });

  it("README maps the rubric to real evidence links", () => {
    const readme = read("README.md");

    expect(readme).toMatch(/rubric/iu);
    for (const target of EVIDENCE_LINKS) {
      expect(readme, `README rubric link ${target}`).toContain(
        `](${target})`,
      );
    }
  });

  it("has no dead relative links in required evidence pages", () => {
    for (const page of evidencePages()) {
      for (const link of relativeLinks(read(page))) {
        const target = decodeURI(link.split("#")[0] ?? "");
        if (target.length === 0) {
          continue;
        }
        const absolute = resolve(ROOT, dirname(page), target);
        expect(existsSync(absolute), `${page} links to missing ${link}`).toBe(
          true,
        );
      }
    }
  });

  it("never claims offline, PWA, full language support, guarantees, or 100/100", () => {
    const offenders: string[] = [];

    for (const file of copyFiles()) {
      const lines = read(file).split(/\r?\n/u);
      lines.forEach((line, index) => {
        if (NEGATION.test(line)) {
          return;
        }
        for (const claim of POSITIVE_CLAIMS) {
          if (claim.pattern.test(line)) {
            offenders.push(`${file}:${index + 1} ${claim.label}: ${line.trim()}`);
          }
        }
      });
    }

    expect(offenders).toEqual([]);
  });
});
