// Git keeps history forever, and AI tools sign the commits they help with
// (for example "Co-Authored-By: Claude"). That makes git the one source that
// covers the whole year even after Claude Code has deleted its own logs.
import { execFileSync } from "node:child_process";
import { readdirSync, realpathSync } from "node:fs";
import { join, sep } from "node:path";
import { localDay } from "./stats.mjs";

export const AI_SIGNS = {
  Claude: /co-authored-by:\s*claude\b|generated with \[?claude code/i,
  Cursor: /co-authored-by:\s*cursor\b/i,
  Copilot: /co-authored-by:[^\n]*copilot/i,
  Codex: /co-authored-by:\s*codex\b/i,
};

// Lockfiles and minified files would swamp "lines written".
const NOISE = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|poetry\.lock|Gemfile\.lock|composer\.lock|go\.sum)$|\.min\.(js|css)$/;
const SKIP_DIRS = new Set(["node_modules", "Library", "AppData", "Applications", "Movies", "Music",
  "Pictures", "Public", "vendor", "dist", "build", "target"]);

function git(args, cwd) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1 << 29,
      stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return "";
  }
}

// Walks `roots` looking for repos. `skip(dir)` keeps it out of folders it
// mustn't open (on a Mac: Desktop, Documents, Downloads; see projects.mjs).
export function findRepos(roots, { skip = () => false, depth = 4 } = {}) {
  const found = [];
  const walk = (dir, left) => {
    if (skip(dir)) return;
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    if (entries.some(e => e.name === ".git")) return void found.push(dir);
    if (left === 0) return;
    for (const e of entries) {
      // isDirectory() is false for symlinks, so links can't cause loops
      if (e.isDirectory() && !e.name.startsWith(".") && !SKIP_DIRS.has(e.name)) walk(join(dir, e.name), left - 1);
    }
  };
  for (const r of roots) walk(r, depth);
  return found;
}

// All repos: the ones found by walking, plus the repo each folder in `extra`
// belongs to (folders known from Claude Code and editor history).
export function allRepos({ roots, extra = [], skip }) {
  const real = p => { try { return realpathSync(p); } catch { return p; } };
  const repos = new Set(findRepos(roots, { skip }).map(real));
  const inRepo = dir => [...repos].some(r => dir === r || dir.startsWith(r + sep));
  for (const dir of extra) {
    if (inRepo(dir)) continue; // already counted, no need to ask git
    const top = git(["rev-parse", "--show-toplevel"], dir).trim();
    if (top) repos.add(real(top));
  }
  return [...repos];
}

export function gitStats({ year, roots, extra, skip }) {
  const repos = allRepos({ roots, extra, skip });
  const emails = new Set();
  const addEmail = e => e.trim() && emails.add(e.trim().toLowerCase());
  addEmail(git(["config", "--global", "user.email"]));
  for (const repo of repos) addEmail(git(["config", "user.email"], repo));

  const s = { repos: repos.length, reposTouched: 0, commits: 0, added: 0, removed: 0,
    hours: Array(24).fill(0), days: new Set(), daily: {}, fixes: 0, ai: {}, aiCommits: 0, aiAdded: 0 };
  const seen = new Set(); // the same commit can live in several clones

  for (const repo of repos) {
    // Without a time, git reads a date as "that day, at the current time"
    const out = git(["log", "--all", "--no-merges",
      `--since=${year}-01-01T00:00:00`, `--until=${year}-12-31T23:59:59`,
      "--format=%x1e%H%x1f%ae%x1f%aI%x1f%B%x1d", "--numstat"], repo);
    let touched = false;
    for (const rec of out.split("\x1e")) {
      if (!rec.trim()) continue;
      const [head, numstat = ""] = rec.split("\x1d");
      const [hash, email = "", date, body = ""] = head.split("\x1f");
      if (seen.has(hash)) continue;
      // only your commits, so cloned open-source repos don't count
      if (emails.size && !emails.has(email.toLowerCase())) continue;
      seen.add(hash);
      touched = true;

      let added = 0, removed = 0;
      for (const line of numstat.split("\n")) {
        const m = line.match(/^(\d+)\t(\d+)\t(.+)$/);
        if (m && !NOISE.test(m[3])) { added += +m[1]; removed += +m[2]; }
      }
      s.commits++; s.added += added; s.removed += removed;
      const d = new Date(date);
      if (!isNaN(d)) {
        const day = localDay(d);
        s.hours[d.getHours()]++; s.days.add(day); s.daily[day] = (s.daily[day] || 0) + 1;
      }
      if (/^\s*fix/i.test(body)) s.fixes++;
      let signed = false;
      for (const [tool, re] of Object.entries(AI_SIGNS)) {
        if (!re.test(body)) continue;
        const t = (s.ai[tool] ??= { commits: 0, added: 0, removed: 0 });
        t.commits++; t.added += added; t.removed += removed;
        signed = true;
      }
      // a commit signed by two tools still counts once here
      if (signed) { s.aiCommits++; s.aiAdded += added; }
    }
    if (touched) s.reposTouched++;
  }
  return s;
}
