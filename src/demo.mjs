// Made-up numbers for the public demo page (devwrapped --demo).
// The page labels them as sample data everywhere they appear.
import { personality } from "./personality.mjs";
import { localDay, longestStreak } from "./stats.mjs";

export function demoSummary(year) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const leap = new Date(year, 1, 29).getMonth() === 1;
  const calendar = Array.from({ length: leap ? 366 : 365 }, (_, i) => {
    const weekday = new Date(year, 0, 1 + i).getDay() % 6 !== 0;
    return rnd() < (weekday ? 0.8 : 0.35) ? Math.round(1 + rnd() * (weekday ? 22 : 9)) : 0;
  });
  const days = calendar.flatMap((n, i) => (n ? [localDay(new Date(year, 0, 1 + i))] : []));
  const months = Array(12).fill(0);
  for (const d of days) months[Number(d.slice(5, 7)) - 1]++;
  const span = { firstDay: days[0], lastDay: days.at(-1) };

  // a night owl
  const hours = [9, 4, 2, 1, 0, 0, 0, 1, 3, 6, 12, 18, 15, 14, 20, 24, 26, 28, 22, 25, 31, 38, 44, 47];

  const out = {
    year,
    claude: {
      sessions: 214, userMsgs: 3118, aiMsgs: 41207, polite: 388, pushback: 519,
      tokensIn: 412_600_000, tokensOut: 3_870_000, models: [{ name: "claude-opus-5-5", n: 30211 }],
      peakHour: 23, ...span, activeDays: 201, keepDays: 400, fromArchive: 0,
    },
    cursor: {
      chats: 268, userMsgs: 1904, aiMsgs: 30544, polite: 121, pushback: 240,
      linesAdded: 96_402, linesRemoved: 31_118, models: [], peakHour: 22, ...span, activeDays: 150,
    },
    git: {
      repos: 31, reposTouched: 12, commits: 1284, added: 182_406, removed: 64_771, fixes: 241,
      aiCommits: 806, aiAdded: 131_950,
      byTool: { Claude: { commits: 512, added: 88_120, removed: 21_004 }, Cursor: { commits: 318, added: 47_530, removed: 13_870 } },
      peakHour: 23, streak: longestStreak(days), ...span, activeDays: days.length,
    },
    hours, peakHour: 23, months, calendar, activeDays: days.length, streak: longestStreak(days),
  };
  out.personality = personality(out);
  return out;
}
