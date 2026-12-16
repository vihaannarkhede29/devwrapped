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
    yes: { type: "boolean" },         // answer yes to every question (for scripts)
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
  --repos <folder> Only look for git repos here (repeatable). By default it checks
                   your home folder, plus projects you opened in Claude Code,
                   Cursor or VS Code. On a Mac it asks before opening anything
                   in Desktop, Documents or Downloads.
  --yes            Answer yes to every question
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
const { claudeDir, archiveDir, readLive, saveArchive, claudeCode, projectDirs } = await import("../src/claude-code.mjs");
const { enableKeep, confirm } = await import("../src/keep.mjs");
const { editorFolders, knownProjects, isGuarded, guardOf, describe } = await import("../src/projects.mjs");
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
// Where to look for git repos. With --repos, exactly there. Otherwise the home
// folder (minus the folders macOS guards), the folder you're in, and every
// project Claude Code or your editor has been used in.
let repoArgs, skipped = 0;
if (opts.repos?.length) {
  repoArgs = { roots: opts.repos.map(r => resolve(r)) };
} else {
  const { open, guarded: all } = knownProjects([...projectDirs, ...editorFolders()]);
  // Running from inside Documents (say) means your terminal can already open
  // Documents, so projects there won't set off a new prompt.
  const here = guardOf(process.cwd());
  const guarded = all.filter(p => guardOf(p) !== here);
  const extra = [...open, ...all.filter(p => here && guardOf(p) === here), process.cwd()];
  if (guarded.length) {
    const { count, shown, where } = describe(guarded);
    let ok = opts.yes;
    if (!ok && process.stdin.isTTY) {
      ok = await confirm(
        `\n  ${count} of your projects ${count === 1 ? "is" : "are"} in ${where} (${shown}).\n` +
        `  Include ${count === 1 ? "it" : "them"}? Your Mac may ask once to let your terminal open ${where === "Volumes" ? "that drive" : where.includes(" and ") ? "those folders" : "that folder"}. [Y/n] `,
        { fallback: true });
    }
    if (ok) extra.push(...guarded); else skipped = count;
  }
  repoArgs = { roots: [home], extra, skip: isGuarded };
}
const g = gitStats({ year, ...repoArgs });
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

if (skipped) console.log(`Skipped ${skipped} project${skipped === 1 ? "" : "s"} in Desktop/Documents/Downloads. To include them: npx devwrapped-cli --yes`);
if (saved) console.log(`Saved ${saved} session summaries to ${tilde(archiveDir())} (numbers only).`);
if (cc.keepDays < 365 && !opts.keep) {
  console.log(`Claude Code deletes sessions after ${cc.keepDays} days. Run with --keep to keep a full year.`);
}
