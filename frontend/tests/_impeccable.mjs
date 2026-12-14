/* Shared pin + locator for the Impeccable slop detector (github.com/pbakaus/impeccable,
 * Apache-2.0), used by craft_gate_assert.mjs and CI.
 *
 * Pinned to 3.6.1 on purpose: it is the LAST release whose detector ships as readable JS.
 * From 4.0.0 the npm package is a ~10 KB launcher that downloads a compiled engine binary
 * from GitHub at first run, which cannot be read before use. 3.6.1's detect path was read
 * before adoption (2026-12-14): no network beyond an optional localhost port probe, no
 * agent hook, and it writes only under .impeccable/ when the `ignores` command is used.
 * Only `detect` is used here; never `install`, `init` or `document`.
 *
 * `node tests/_impeccable.mjs detect` (from frontend/) scans CRAFT_SOURCES; CI runs it.
 *
 * Its dependencies float within their ^ ranges (npx resolves them per run), and
 * npm_config_omit=optional skips puppeteer: URL scans are done by injecting the detector's
 * own browser build into the harness's Playwright page instead. */
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { CRAFT_SOURCES } from "./_craft_sources.mjs";

export const IMPECCABLE = "impeccable@3.6.1";
/* No optional puppeteer download, and no install scripts (same stance as CI's npm ci). */
const NPX_ENV = { ...process.env, npm_config_omit: "optional", npm_config_ignore_scripts: "true" };

/** Absolute path of the detector's browser bundle inside the npx cache. */
export function impeccableBrowserBundle() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "impeccable-"));
  const probe = path.join(dir, "where.cjs");
  // Inside `npm exec`, PATH leads with the package's node_modules/.bin.
  writeFileSync(probe, `const path = require("path");
const bin = process.env.PATH.split(path.delimiter).find((d) => d.includes("_npx") && d.endsWith(path.join("node_modules", ".bin")));
console.log(bin ? path.join(bin, "..", "impeccable", "cli", "engine", "detect-antipatterns-browser.js") : "");
`);
  // One command string through the shell (npm is npm.cmd on Windows); every part is ours.
  const r = spawnSync(`npm exec --yes --package=${IMPECCABLE} -- node "${probe}"`, {
    encoding: "utf8",
    shell: true,
    env: NPX_ENV,
  });
  const file = r.stdout.trim().split(/\r?\n/).at(-1) ?? "";
  if (!file || !existsSync(file)) {
    throw new Error(`could not locate ${IMPECCABLE}'s browser detector (npm exec exit ${r.status}): ${r.stderr}`);
  }
  return file;
}

if (process.argv[2] === "detect") {
  const r = spawnSync(`npx --yes ${IMPECCABLE} detect ${CRAFT_SOURCES.join(" ")}`, {
    stdio: "inherit",
    shell: true,
    env: NPX_ENV,
    cwd: path.resolve(import.meta.dirname, ".."),
  });
  if (r.status === 0) console.log(`PASS: ${IMPECCABLE} finds no slop in ${CRAFT_SOURCES.length} craft sources`);
  process.exit(r.status ?? 1);
}
