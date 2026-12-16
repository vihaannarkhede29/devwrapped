// --text: the plain terminal report.
const fmt = n => n.toLocaleString("en-US");
const row = (label, value) => console.log(`  ${(label + ":").padEnd(20)}${value}`);
const range = s => s.firstDay ? `${s.firstDay} to ${s.lastDay} (${s.activeDays} active days)` : "none";
const models = list => list.map(m => `${m.name} (${fmt(m.n)})`).join(", ") || "-";
const hour = h => (h == null ? "-" : `${h}:00`);

export function printText(d) {
  const { claude: c, cursor: u, git: g } = d;
  console.log(`== Claude Code (${d.year}) ==`);
  if (!c) row("status", "no sessions found");
  else {
    row("history", range(c));
    row("sessions", `${fmt(c.sessions)}${c.fromArchive ? ` (${fmt(c.fromArchive)} recovered from saved summaries)` : ""}`);
    row("your messages", `${fmt(c.userMsgs)}   AI replies: ${fmt(c.aiMsgs)}`);
    row("peak hour", hour(c.peakHour));
    row("polite messages", `${fmt(c.polite)}   pushback ("no", "still broken"): ${fmt(c.pushback)}`);
    row("tokens", `${fmt(c.tokensIn)} in, ${fmt(c.tokensOut)} out`);
    row("top models", models(c.models));
    row("history kept", `${c.keepDays} days`);
  }

  console.log(`\n== Cursor (${d.year}) ==`);
  if (!u) row("status", "not installed or no chats");
  else {
    row("history", range(u));
    row("chats", fmt(u.chats));
    row("your messages", `${fmt(u.userMsgs)}   AI replies: ${fmt(u.aiMsgs)}`);
    row("peak hour", hour(u.peakHour));
    row("polite messages", `${fmt(u.polite)}   pushback ("no", "still broken"): ${fmt(u.pushback)}`);
    row("lines AI changed", `+${fmt(u.linesAdded)} / -${fmt(u.linesRemoved)}`);
    row("top models", models(u.models));
  }

  console.log(`\n== Git: your commits (${d.year}) ==`);
  if (!g) row("status", "no commits found");
  else {
    row("repos", `${fmt(g.repos)} found, you committed to ${fmt(g.reposTouched)}`);
    row("commits", `${fmt(g.commits)}   lines +${fmt(g.added)} / -${fmt(g.removed)}`);
    row("active days", `${fmt(g.activeDays)}   longest streak: ${g.streak} days`);
    row("peak hour", hour(g.peakHour));
    row("\"fix\" commits", `${fmt(g.fixes)} (${Math.round((100 * g.fixes) / g.commits)}%)`);
    const ai = Object.entries(g.byTool).sort((a, b) => b[1].commits - a[1].commits);
    row("AI-signed commits", ai.length
      ? ai.map(([t, v]) => `${t} ${fmt(v.commits)} (+${fmt(v.added)}/-${fmt(v.removed)})`).join(", ")
      : "none");
  }

  console.log(`\n== Overall ==`);
  row("active days", `${fmt(d.activeDays)}   longest streak: ${d.streak} days`);
  row("peak hour", hour(d.peakHour));
  row("personality", `${d.personality.name}: ${d.personality.line}`);
}
