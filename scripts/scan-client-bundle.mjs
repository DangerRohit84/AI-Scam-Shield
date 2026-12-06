#!/usr/bin/env node
/**
 * Scan the built client JavaScript for credentials. Server-only environment
 * values must never be inlined by a public environment prefix or an accidental
 * import into a client component.
 */

import fs from "node:fs";
import path from "node:path";

const STATIC_DIR = path.join(".next", "static");

const SECRET_PATTERNS = [
  ["OpenAI-style key", /\bsk-[A-Za-z0-9_-]{20,}\b/u],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/u],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{20,}\b/u],
  ["Slack token", /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/u],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/u],
  ["private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/u],
  ["bearer credential", /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/u],
];

function walk(directory, files = []) {
  if (!fs.existsSync(directory)) {
    return files;
  }

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, files);
    } else if (entry.name.endsWith(".js")) {
      files.push(fullPath);
    }
  }

  return files;
}

function main() {
  if (!fs.existsSync(STATIC_DIR)) {
    throw new Error("No client build found. Run `npm run build` first.");
  }

  const files = walk(STATIC_DIR);
  const findings = [];

  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    for (const [name, pattern] of SECRET_PATTERNS) {
      if (pattern.test(source)) {
        findings.push(`${file}: ${name}`);
      }
    }
  }

  if (findings.length > 0) {
    for (const finding of findings) {
      console.error(`Possible client bundle secret: ${finding}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `No client bundle secrets found across ${files.length} JavaScript files.`,
  );
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
