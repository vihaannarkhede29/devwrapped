// Turns the readers' raw counters into one plain object of totals.
// This object is everything the slideshow page gets: no repo names,
// no file paths, no message text.
import { peakHour, longestStreak } from "./stats.mjs";
import { personality } from "./personality.mjs";

const span = days => {
  const d = [...days].sort();
  return { firstDay: d[0] ?? null, lastDay: d.at(-1) ?? null, activeDays: d.length };
};
const peak = hours => (hours.some(Boolean) ? peakHour(hours) : null);
// Cursor's "default"/"auto" aren't real model names
const topModels = models => Object.entries(models)
  .filter(([m]) => !/^(default|auto)$/i.test(m))
  .sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, n]) => ({ name, n }));

export function buildSummary({ year, cc, cu, g }) {
  const s = cc.stats;
  const claude = s.userMsgs || s.aiMsgs ? {
    sessions: s.sessions.size, userMsgs: s.userMsgs, aiMsgs: s.aiMsgs,
    polite: s.polite, pushback: s.pushback,
    tokensIn: s.tokensIn + s.cacheRead + s.cacheWrite, tokensOut: s.tokensOut,
    models: topModels(s.models), peakHour: peak(s.hours), ...span(s.days),
    keepDays: cc.keepDays, fromArchive: cc.fromArchive,
  } : null;

  const cursor = cu && (cu.userMsgs || cu.sessions.size) ? {
    chats: cu.sessions.size, userMsgs: cu.userMsgs, aiMsgs: cu.aiMsgs,
    polite: cu.polite, pushback: cu.pushback,
    linesAdded: cu.linesAdded, linesRemoved: cu.linesRemoved,
    models: topModels(cu.models), peakHour: peak(cu.hours), ...span(cu.days),
  } : null;

  const git = g.commits ? {
    repos: g.repos, reposTouched: g.reposTouched, commits: g.commits,
    added: g.added, removed: g.removed, fixes: g.fixes,
    aiCommits: g.aiCommits, aiAdded: g.aiAdded, byTool: g.ai,
    peakHour: peak(g.hours), streak: longestStreak(g.days), ...span(g.days),
  } : null;

  // when you were active, across git commits and messages to AI
  const hours = Array(24).fill(0);
  for (const h of [g.hours, s.hours, cu?.hours ?? []]) h.forEach((n, i) => (hours[i] += n));
  const days = new Set([...g.days, ...s.days, ...(cu?.days ?? [])].filter(d => d.startsWith(String(year))));
  const months = Array(12).fill(0);
  for (const d of days) months[Number(d.slice(5, 7)) - 1]++;

  // calendar[i] = commits + messages you sent on day i of the year
  const leap = new Date(year, 1, 29).getMonth() === 1;
  const calendar = Array(leap ? 366 : 365).fill(0);
  const jan1 = Date.UTC(year, 0, 1);
  for (const daily of [g.daily, s.daily, cu?.daily ?? {}]) {
    for (const [d, n] of Object.entries(daily)) {
      if (!d.startsWith(String(year))) continue;
      const [, m, dd] = d.split("-").map(Number);
      calendar[Math.round((Date.UTC(year, m - 1, dd) - jan1) / 86_400_000)] += n;
    }
  }

  const out = { year, claude, cursor, git, hours, peakHour: peak(hours), months, calendar,
    activeDays: days.size, streak: longestStreak(days) };
  out.personality = personality(out);
  return out;
}
