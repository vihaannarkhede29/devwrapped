// Picks one coding personality from the summary. First matching rule wins,
// so the rarer, funnier ones come first.
export function personality(d) {
  const g = d.git, c = d.claude, u = d.cursor;
  const msgs = (c?.userMsgs || 0) + (u?.userMsgs || 0);
  const polite = (c?.polite || 0) + (u?.polite || 0);
  const pushback = (c?.pushback || 0) + (u?.pushback || 0);
  const peak = d.peakHour;
  const aiShare = g?.commits ? g.aiCommits / g.commits : 0;
  const fixShare = g?.commits >= 10 ? g.fixes / g.commits : 0;

  const rules = [
    [peak != null && (peak >= 22 || peak < 5), "The 3AM Shipper", "Your best work happens while everyone else is asleep."],
    [aiShare >= 0.5, "The Conductor", "You don't write every line anymore. You direct the orchestra."],
    [d.streak >= 14, "The Machine", `${d.streak} days in a row. Days off are a rumour to you.`],
    [fixShare >= 0.3, "The Firefighter", "Something was always on fire, and you were always there."],
    [msgs >= 50 && pushback / msgs >= 0.1, "The Tough Reviewer", "Your AI has learned to fear the word \"no\"."],
    [msgs >= 50 && polite / msgs >= 0.1, "The Polite Prompter", "When the robots take over, they'll remember you said please."],
    [peak != null && peak >= 5 && peak < 10, "The Early Riser", "Shipping before most people finish their coffee."],
    [msgs > 0, "The Pair Programmer", "Half you, half AI, fully shipped."],
    [true, "The Steady Builder", "No drama. Just commits."],
  ];
  const [, name, line] = rules.find(([match]) => match);
  return { name, line };
}
