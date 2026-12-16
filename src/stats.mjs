// Shared counters used by every reader.

// Counted once per message, not per word.
export const POLITE = /\b(please|pls|plz|thanks|thank you|thx)\b/i;
export const PUSHBACK =
  /^\s*(no|nope|nah|wrong)\b|\bthat'?s (not|wrong)\b|\b(doesn'?t|does not|didn'?t|still (doesn'?t|not)) work|\bstill (broken|failing)\b|\bnot what i\b/i;

const NUMERIC = ["userMsgs", "aiMsgs", "polite", "pushback", "tokensIn", "tokensOut",
  "cacheRead", "cacheWrite", "linesAdded", "linesRemoved"];

export function newStats() {
  // daily: things you did per day (messages you sent), for the year calendar
  const s = { sessions: new Set(), models: {}, hours: Array(24).fill(0), days: new Set(), daily: {} };
  for (const k of NUMERIC) s[k] = 0;
  return s;
}

export function localDay(d) {
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Records the hour and day of an event. Returns false for a bad timestamp.
export function addTime(s, ts, { hour = true } = {}) {
  const d = new Date(ts);
  if (isNaN(d)) return false;
  const day = localDay(d);
  if (hour) {
    s.hours[d.getHours()]++;
    s.daily[day] = (s.daily[day] || 0) + 1;
  }
  s.days.add(day);
  return true;
}

export function addText(s, text) {
  if (!text) return;
  if (POLITE.test(text)) s.polite++;
  if (PUSHBACK.test(text)) s.pushback++;
}

export function addModel(s, model, n = 1) {
  if (model && !model.startsWith("<")) s.models[model] = (s.models[model] || 0) + n;
}

export function merge(into, s) {
  for (const k of NUMERIC) into[k] += s[k] || 0;
  s.hours.forEach((n, i) => (into.hours[i] += n));
  for (const d of s.days) into.days.add(d);
  for (const [d, n] of Object.entries(s.daily || {})) into.daily[d] = (into.daily[d] || 0) + n;
  for (const [m, n] of Object.entries(s.models)) addModel(into, m, n);
}

export function longestStreak(days) {
  let best = 0, cur = 0, prev = null;
  for (const d of [...days].sort()) {
    const t = Date.parse(d + "T00:00:00Z");
    cur = prev !== null && t - prev === 86_400_000 ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = t;
  }
  return best;
}

export const peakHour = hours => hours.indexOf(Math.max(...hours));
