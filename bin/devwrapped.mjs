#!/usr/bin/env node
// devwrapped: your year in code, read from files already on your computer.
// Makes no network requests. The page it writes holds totals only.
import { parseArgs } from "node:util";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";

// node:sqlite prints an "experimental" warning on load; hide only that one.
process.removeAllListeners("warning");
process.on("warning", w => { if (w.name !== "ExperimentalWarning") console.warn(w); });

const { values: opts } = parseArgs({
  options: {
    keep: { type: "boolean" },        // stop Claude Code deleting history + start saving summaries
    yes: { type: "boolean" },         // answer yes to the --keep question (for scripts)
    year: { type: "string" },
    repos: { type: "string", multiple: true }, // folders to search for git repos
    text: { type: "boolean" },        // print a report instead of opening the slideshow
    out: { type: "string" },          // where to write the slideshow
    "no-open": { type: "boolean" },
    demo: { type: "boolean" },        // sample data instead of yours (for the public demo page)
    help: { type: "boolean", short: "h" },
  },
});

if (opts.help) {
  console.log(`Usage: devwrapped [options]

  Opens your year in code as a slideshow in your browser.

  --keep           Ask to stop Claude Code deleting sessions after 30 days,
                   and save a numbers-only summary of each session to ~/.devwrapped
  --text           Print a plain report instead of opening the slideshow
  --year <year>    Default: this year
  --repos <folder> Where to look for git repos (default: your home folder; repeatable)
  --out <file>     Where to write the slideshow (default: your temp folder)
  --no-open        Write the slideshow without opening it
  --demo           Show made-up sample data instead of reading yours`);
  process.exit(0);
}

const year = Number(opts.year) || new Date().getFullYear();

if (opts.demo) {
  const { demoSummary } = await import("../src/demo.mjs");
  const { writePage, openFile } = await import("../src/page.mjs");
  const file = resolve(opts.out || join(tmpdir(), `devwrapped-demo-${year}.html`));
  writePage(demoSummary(year), file, { demo: true });
  console.log(`\n  devwrapped demo (sample data)\n  ${file}\n`);
  if (!opts["no-open"]) openFile(file);
  process.exit(0);
}
const { claudeDir, archiveDir, readLive, saveArchive, claudeCode } = await import("../src/claude-code.mjs");
const { enableKeep } = await import("../src/keep.mjs");
const { cursor } = await import("../src/cursor.mjs");
const { gitStats } = await import("../src/git.mjs");
const { buildSummary } = await import("../src/summary.mjs");

const home = homedir();
const tilde = p => (p.startsWith(home) ? "~" + p.slice(home.length) : p);

let keepAgreed = false;
if (opts.keep) {
  const { agreed, message } = await enableKeep(claudeDir(), { yes: opts.yes });
  keepAgreed = agreed;
  console.log(message);
}

const live = readLive();
// Summaries are saved only after someone has agreed to --keep once.
const saved = keepAgreed || existsSync(archiveDir()) ? saveArchive(live) : 0;
const cc = claudeCode({ year, live });
const cu = cursor({ year });
const g = gitStats({ year, roots: opts.repos?.length ? opts.repos.map(r => resolve(r)) : [home] });
const summary = buildSummary({ year, cc, cu, g });

if (opts.text) {
  const { printText } = await import("../src/text.mjs");
  printText(summary);
} else {
  const { writePage, openFile } = await import("../src/page.mjs");
  const file = resolve(opts.out || join(tmpdir(), `devwrapped-${year}.html`));
  writePage(summary, file);
  console.log(`\n  Your ${year} in code: ${summary.personality.name}\n  ${file}\n`);
  if (!opts["no-open"]) openFile(file);
}

if (saved) console.log(`Saved ${saved} session summaries to ${tilde(archiveDir())} (numbers only).`);
if (cc.keepDays < 365 && !opts.keep) {
  console.log(`Claude Code deletes sessions after ${cc.keepDays} days. Run with --keep to keep a full year.`);
}
