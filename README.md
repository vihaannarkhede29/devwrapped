<h1 align="center">devwrapped</h1>

<p align="center">
  <b>Your year in code, as a Wrapped-style story.</b><br>
  Commits, AI usage, late nights and your coding personality, built from files already on your computer.
</p>

<p align="center">
  <a href="https://vihaannarkhede29.github.io/devwrapped/"><b>▶ Watch the demo</b></a> ·
  <a href="#run-it">Run it</a> ·
  <a href="#privacy">Privacy</a>
</p>

<p align="center">
  <img src="docs/img/intro.jpg" width="24%" alt="Intro slide">
  <img src="docs/img/commits.jpg" width="24%" alt="Commit calendar slide">
  <img src="docs/img/ai.jpg" width="24%" alt="AI co-signed commits slide">
  <img src="docs/img/personality.jpg" width="24%" alt="Coding personality slide">
</p>

## Run it

```bash
npx devwrapped-cli
```

One command, no sign-up, no API keys. It reads your git history, Claude Code and Cursor data, then opens a short story in your browser, with a soundtrack. At the end you can share it to Instagram, LinkedIn, X or WhatsApp in one tap.

Needs Node 22.13 or newer. Works on macOS, Linux and Windows, and every change is [tested on all three](https://github.com/vihaannarkhede29/devwrapped/actions/workflows/test.yml).

> Or run it straight from GitHub: `npx github:vihaannarkhede29/devwrapped`

## What's in your Wrapped

| | |
|---|---|
| **Commits** | Every day you coded this year as a calendar, plus your busiest month and longest streak |
| **Lines** | Lines added and deleted across all your repos (lockfiles and minified files don't count) |
| **AI co-signed** | How many of your commits carry a `Co-Authored-By` trailer from Claude, Cursor, Copilot or Codex |
| **Messages** | How much you talked to your AI tools, and how much they said back |
| **Tokens** | Total Claude Code tokens, read straight from your session files |
| **Hours** | The hour of the day you code most |
| **Manners** | How often you said please, and how often you told the AI it was wrong |
| **Personality** | One of nine coding personalities, like *The 3AM Shipper* or *The Conductor* |
| **Share** | One-tap sharing to Instagram (a 9:16 story image), LinkedIn, X and WhatsApp. On a computer the image is copied so you can paste it into your post. On a phone it goes through the share sheet |

<p align="center">
  <img src="docs/img/lines.jpg" width="24%" alt="Lines slide">
  <img src="docs/img/messages.jpg" width="24%" alt="Messages slide">
  <img src="docs/img/hours.jpg" width="24%" alt="Hours slide">
  <img src="docs/img/share.jpg" width="24%" alt="Share slide">
</p>

## The personalities

The first rule that matches you wins, so the rarer ones are checked first.

| Personality | You get it when |
|---|---|
| The 3AM Shipper | Your peak hour is between 10 PM and 5 AM |
| The Conductor | Half or more of your commits are co-signed by AI |
| The Machine | You coded 14+ days in a row |
| The Firefighter | 30%+ of your commits are fixes |
| The Tough Reviewer | You push back on the AI in 10%+ of your messages |
| The Polite Prompter | You say please or thanks in 10%+ of your messages |
| The Early Riser | Your peak hour is between 5 and 10 AM |
| The Pair Programmer | You use AI tools at all |
| The Steady Builder | Everyone else |

Want another one? [Open a PR](src/personality.mjs). It's one line.

## Privacy

Everything runs on your machine. Nothing is uploaded, and there's no server to upload to.

The slideshow is a single HTML file written to your temp folder. The share card only shows totals: no repo names, no code, no messages.

It reads:

| Source | Where | What it takes |
|---|---|---|
| Git | Repos in your home folder, plus projects you've opened in Claude Code, Cursor or VS Code (or only `--repos`) | Your own commits: dates, line counts, `Co-Authored-By` trailers |
| Claude Code | `~/.claude/projects/**/*.jsonl` | Session times, message counts, token usage, model names |
| Cursor | Cursor's local `state.vscdb` | Chat times, message counts, lines changed |

Missing a tool? That slide is skipped.

**No surprise permission pop-ups on a Mac.** macOS asks before any app opens Desktop, Documents or Downloads, so devwrapped never searches those folders. It learns where your projects are from Claude Code and editor history instead. If some of them live in those folders, it tells you which ones and asks first. Say no and it doesn't touch them.

## Claude Code only keeps 30 days

By default Claude Code deletes session files after 30 days, so a December run would only see December. Two fixes:

```bash
npx devwrapped-cli --keep
```

`--keep` asks before changing anything. If you say yes, it sets `cleanupPeriodDays` to 400 in `~/.claude/settings.json` (after making a backup), and saves a numbers-only summary of each session to `~/.devwrapped` so next year's Wrapped has the whole year.

Git is the fallback for everything older: commits with AI trailers never expire.

## Options

```
--keep           Stop Claude Code deleting sessions after 30 days, and archive session totals
--text           Print a plain text report instead of opening the slideshow
--year <year>    Default: this year
--repos <folder> Only look for git repos here (repeatable)
--yes            Answer yes to every question
--out <file>     Where to write the slideshow
--no-open        Write the slideshow without opening it
--demo           Made-up sample data, to see what it looks like
```

## The music

The soundtrack is original and generated live in your browser with the Web Audio API. There are no audio files, so there are no licences to worry about. Press `M` to mute.

## Contributing

Ideas that would make this better:

- More sources: Copilot, Windsurf, Zed, Codex CLI, Aider
- More personalities
- More slides (your most-edited language? your biggest refactor?)

No dependencies and no build step. Clone it and run `node bin/devwrapped.mjs`. `npm test` runs the real command on a made-up home folder, so it never reads yours.

## License

MIT. Made by [@vihaannarkhede29](https://github.com/vihaannarkhede29). If you liked your Wrapped, a ⭐ helps other people find it.
