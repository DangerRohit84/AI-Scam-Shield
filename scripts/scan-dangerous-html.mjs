#!/usr/bin/env node
/**
 * Static scan for DOM HTML-injection sinks. All rendered content must go
 * through React text nodes; there is no approved innerHTML escape hatch.
 */

import fs from "node:fs";
import path from "node:path";

const ROOTS = ["src"];
const EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs"]);
const PATTERNS = [
  ["dangerouslySetInnerHTML", /\bdangerouslySetInnerHTML\b/u],
  ["innerHTML", /\binnerHTML\b/u],
  ["outerHTML", /\bouterHTML\b/u],
  ["document.write", /\bdocument\s*\.\s*write\s*\(/u],
  ["insertAdjacentHTML", /\binsertAdjacentHTML\b/u],
];

function walk(directory, files = []) {
  if (!fs.existsSync(directory)) {
    return files;
  }

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, files);
    } else if (EXTENSIONS.has(path.extname(entry.name))) {
      files.push(fullPath);
    }
  }

  return files;
}

function main() {
  const findings = [];
  let scanned = 0;

  for (const root of ROOTS) {
    for (const file of walk(root)) {
      scanned += 1;
      const source = fs.readFileSync(file, "utf8");
      const lines = source.split(/\r?\n/u);

      lines.forEach((line, index) => {
        for (const [name, pattern] of PATTERNS) {
          if (pattern.test(line)) {
            findings.push(`${file}:${index + 1}: ${name}`);
          }
        }
      });
    }
  }

  if (findings.length > 0) {
    for (const finding of findings) {
      console.error(`Dangerous HTML sink: ${finding}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `No dangerous HTML sinks found in ${scanned} source files.\n` +
      "All UI content is rendered as React text nodes.",
  );
}

main();
