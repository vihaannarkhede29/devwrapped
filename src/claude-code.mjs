// Claude Code writes one JSONL file per session under <config>/projects/.
// It deletes sessions older than cleanupPeriodDays (default 30), so each run
// also saves a per-session summary (numbers only, no message text) to
// ~/.devwrapped/claude-code/ once the user has opted in with --keep.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { newStats, addTime, addText, addModel, merge } from "./stats.mjs";

export const claudeDir = () => process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
export const archiveDir = () => process.env.DEVWRAPPED_DIR || join(homedir(), ".devwrapped");

export function retentionDays(dir = claudeDir()) {
  try {
    const v = JSON.parse(readFileSync(join(dir, "settings.json"), "utf8")).cleanupPeriodDays;
    return typeof v === "number" ? v : 30;
  } catch {
    return 30;
  }
}

function transcripts(dir, out = []) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) transcripts(p, out);
    else if (e.isFile() && e.name.endsWith(".jsonl")) out.push(p);
  }
  return out;
}

// What the person actually typed, without tool output or injected context.
function typedText(m) {
  let t = typeof m.content === "string" ? m.content
    : Array.isArray(m.content) && !m.content.some(c => c?.type === "tool_result")
      ? m.content.filter(c => c?.type === "text").map(c => c.text).join("\n")
      : "";
  t = t.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").trim();
  if (!t || /^<(command-|local-command|bash-|task-notification)/.test(t) || t.startsWith("Caveat:")) return "";
  return t;
}

// Folders the sessions ran in, so git can find those projects without
// searching (see projects.mjs). Kept in memory only, never saved.
export const projectDirs = new Set();

// Map of sessionId -> stats, from the transcripts still on disk.
export function readLive(dir = claudeDir()) {
  const sessions = new Map();
  const counted = new Set(); // one response is logged in several streamed chunks
  const get = id => sessions.get(id) ?? sessions.set(id, newStats()).get(id);

  for (const file of transcripts(join(dir, "projects"))) {
    let raw;
    try { raw = readFileSync(file, "utf8"); } catch { continue; }
    for (const line of raw.split("\n")) {
      if (!line) continue;
      let d;
      try { d = JSON.parse(line); } catch { continue; }
      if (typeof d.cwd === "string") projectDirs.add(d.cwd);
      const m = d.message;
      if (!d.sessionId || !d.timestamp || !m) continue;

      if (d.type === "user" && !d.isSidechain && !d.isMeta) {
        const text = typedText(m);
        if (!text) continue;
        const s = get(d.sessionId);
        s.userMsgs++;
        addText(s, text);
        addTime(s, d.timestamp);
      } else if (d.type === "assistant" && m.usage) {
        const key = `${m.id}:${d.requestId}`;
        if (counted.has(key)) continue;
        counted.add(key);
        const s = get(d.sessionId);
        s.aiMsgs++;
        s.tokensIn += m.usage.input_tokens || 0;
        s.tokensOut += m.usage.output_tokens || 0;
        s.cacheRead += m.usage.cache_read_input_tokens || 0;
        s.cacheWrite += m.usage.cache_creation_input_tokens || 0;
        addModel(s, m.model);
        addTime(s, d.timestamp, { hour: false });
      }
    }
  }
  return sessions;
}

const toJSON = s => ({ ...s, sessions: undefined, days: [...s.days] });
const fromJSON = o => ({ ...newStats(), ...o, sessions: new Set(), days: new Set(o.days || []) });

export function saveArchive(sessions, dir = archiveDir()) {
  const out = join(dir, "claude-code");
  mkdirSync(out, { recursive: true, mode: 0o700 });
  let n = 0;
  for (const [id, s] of sessions) {
    if (!/^[\w-]+$/.test(id)) continue;
    writeFileSync(join(out, `${id}.json`), JSON.stringify(toJSON(s)), { mode: 0o600 });
    n++;
  }
  return n;
}

export function readArchive(dir = archiveDir()) {
  const sessions = new Map();
  const src = join(dir, "claude-code");
  let names;
  try { names = readdirSync(src); } catch { return sessions; }
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    try { sessions.set(name.slice(0, -5), fromJSON(JSON.parse(readFileSync(join(src, name), "utf8")))); } catch {}
  }
  return sessions;
}

// A session counts toward the year it started in.
export function claudeCode({ year, live = readLive() }) {
  const all = new Map(readArchive());
  for (const [id, s] of live) all.set(id, s); // what's on disk is the freshest copy
  const total = newStats();
  let fromArchive = 0;
  for (const [id, s] of all) {
    const first = [...s.days].sort()[0];
    if (!first?.startsWith(String(year))) continue;
    total.sessions.add(id);
    merge(total, s);
    if (!live.has(id)) fromArchive++;
  }
  return { stats: total, fromArchive, keepDays: retentionDays() };
}
