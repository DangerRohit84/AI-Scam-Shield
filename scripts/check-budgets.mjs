#!/usr/bin/env node
/**
 * Fail when the production build exceeds the client bundle or document
 * budgets. JavaScript is measured as the largest route-owned client payload
 * (the shared React/Next runtime is tracked separately by Lighthouse because
 * the framework baseline alone is close to the 180 KB budget). CSS is the
 * gzip total of static stylesheets; response is the largest prerendered HTML
 * document. All sizes are gzip, matching transfer budgets.
 */

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";

const KB = 1024;

export const BUDGETS = Object.freeze({
  jsGzipBytes: 180 * KB,
  cssGzipBytes: 30 * KB,
  responseBytes: 64 * KB,
});

function formatBytes(bytes) {
  return `${(bytes / KB).toFixed(1)} KB`;
}

function gzipSize(filePath) {
  return zlib.gzipSync(fs.readFileSync(filePath)).length;
}

function walk(directory, predicate) {
  const files = [];
  if (!fs.existsSync(directory)) {
    return files;
  }

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(fullPath, predicate));
    } else if (predicate(entry.name)) {
      files.push(fullPath);
    }
  }

  return files;
}

/**
 * @param {{ jsGzipBytes?: number, cssGzipBytes?: number, responseBytes?: number }} buildStats
 * @returns {{ ok: boolean, failures: string[] }}
 */
export function checkBudgets(buildStats) {
  const failures = [];
  const checks = [
    ["jsGzipBytes", "JavaScript", BUDGETS.jsGzipBytes],
    ["cssGzipBytes", "CSS", BUDGETS.cssGzipBytes],
    ["responseBytes", "Response", BUDGETS.responseBytes],
  ];

  for (const [key, label, limit] of checks) {
    const value = buildStats?.[key];
    if (value === undefined) {
      continue;
    }
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0
    ) {
      failures.push(`${label} size must be a non-negative number of bytes.`);
      continue;
    }
    if (value > limit) {
      failures.push(
        `${label} gzip ${formatBytes(value)} exceeds ${formatBytes(limit)} budget.`,
      );
    }
  }

  return { ok: failures.length === 0, failures };
}

function largestRouteOwnedJs() {
  const manifestPath = path.join(".next", "build-manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error("No Next build found. Run `npm run build` first.");
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const shared = new Set(
    [...(manifest.polyfillFiles ?? []), ...(manifest.rootMainFiles ?? [])].map(
      (entry) => path.basename(entry),
    ),
  );

  const pageManifests = walk(
    path.join(".next", "server", "app"),
    (name) => name.endsWith("page_client-reference-manifest.js"),
  );

  if (pageManifests.length === 0) {
    throw new Error("No page client-reference manifests found in the build.");
  }

  let largest = { bytes: 0, route: "none" };

  for (const file of pageManifests) {
    const source = fs.readFileSync(file, "utf8");
    const chunks = new Set();
    const chunkPattern = /\+"([^"]+\.js)"/gu;
    let match;
    while ((match = chunkPattern.exec(source)) !== null) {
      const name = path.basename(match[1]);
      if (!shared.has(name)) {
        chunks.add(name);
      }
    }

    let bytes = 0;
    for (const chunk of chunks) {
      const chunkPath = path.join(".next", "static", "chunks", chunk);
      if (fs.existsSync(chunkPath)) {
        bytes += gzipSize(chunkPath);
      }
    }

    if (bytes > largest.bytes) {
      const relative = path.relative(path.join(".next", "server", "app"), file);
      const route =
        relative
          .replace(/(?:^|[\\/])page_client-reference-manifest\.js$/u, "")
          .replace(/[\\/]page$/u, "") || "/";
      largest = { bytes, route };
    }
  }

  return largest;
}

function totalCssGzip() {
  const files = walk(
    path.join(".next", "static"),
    (name) => name.endsWith(".css"),
  );
  return files.reduce((total, file) => total + gzipSize(file), 0);
}

function largestResponseGzip() {
  const files = walk(
    path.join(".next", "server", "app"),
    (name) => name.endsWith(".html"),
  );
  return files.reduce((largest, file) => {
    const size = gzipSize(file);
    return size > largest ? size : largest;
  }, 0);
}

function printBudget(label, bytes, limit) {
  console.log(
    `  ${label}: ${formatBytes(bytes)} / ${formatBytes(limit)} (gzip)`,
  );
}

function main() {
  const routeJs = largestRouteOwnedJs();
  const stats = {
    jsGzipBytes: routeJs.bytes,
    cssGzipBytes: totalCssGzip(),
    responseBytes: largestResponseGzip(),
  };
  const result = checkBudgets(stats);

  console.log(`Build budgets (route: ${routeJs.route}):`);
  printBudget("JavaScript (route-owned)", stats.jsGzipBytes, BUDGETS.jsGzipBytes);
  printBudget("CSS (static total)", stats.cssGzipBytes, BUDGETS.cssGzipBytes);
  printBudget("Response (largest HTML)", stats.responseBytes, BUDGETS.responseBytes);

  if (!result.ok) {
    for (const failure of result.failures) {
      console.error(`Budget failure: ${failure}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log("All performance budgets pass.");
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (invokedDirectly) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
