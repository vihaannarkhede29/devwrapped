// --keep: asks before raising Claude Code's cleanupPeriodDays, so it stops
// deleting sessions after 30 days. Backs up settings.json first and changes
// nothing else in it.
import { readFileSync, writeFileSync, copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";

export const KEEP_DAYS = 400;

async function confirm(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(es)?$/i.test((await rl.question(question)).trim());
  } finally {
    rl.close();
  }
}

// Returns { agreed, message }. agreed is false only when the person said no
// or couldn't be asked; the caller then also skips saving summaries.
export async function enableKeep(dir, { yes = false } = {}) {
  const file = join(dir, "settings.json");
  let settings = {};
  if (existsSync(file)) {
    try { settings = JSON.parse(readFileSync(file, "utf8")); } catch { settings = null; }
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
      return { agreed: true, message: `Left ${file} alone: it isn't plain JSON.` };
    }
  }
  const now = settings.cleanupPeriodDays;
  if (typeof now === "number" && now >= KEEP_DAYS) {
    return { agreed: true, message: `Claude Code already keeps ${now} days of history.` };
  }

  if (!yes) {
    if (!process.stdin.isTTY) {
      return { agreed: false, message: "Nothing changed: run in a terminal to answer the --keep question, or add --yes." };
    }
    const ok = await confirm(
      `Claude Code deletes sessions older than ${now ?? 30} days.\n` +
      `Set cleanupPeriodDays to ${KEEP_DAYS} in ${file}? A backup is saved first. [y/N] `);
    if (!ok) return { agreed: false, message: "Skipped: nothing changed." };
  }

  mkdirSync(dir, { recursive: true });
  if (existsSync(file)) copyFileSync(file, `${file}.devwrapped-backup`);
  settings.cleanupPeriodDays = KEEP_DAYS;
  writeFileSync(file, JSON.stringify(settings, null, 2) + "\n");
  return { agreed: true, message: `Done: Claude Code now keeps ${KEEP_DAYS} days of history (backup: settings.json.devwrapped-backup).` };
}
