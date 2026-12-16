// Runs the real command on made-up data. `npm test`
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";
import { makeHome, YEAR } from "./fixture.mjs";

const mac = process.platform === "darwin";
const win = process.platform === "win32";
const day = (d, time = "14:30:00") => `${YEAR}-${d}T${time}Z`;
const commit = (date, message = "Add a thing", files = { "a.txt": 10 }, extra = {}) => ({ date, message, files, ...extra });
const said = (text, timestamp) => ({ type: "user", timestamp, message: { role: "user", content: text } });

let h;
beforeEach(() => { h = makeHome(); });
afterEach(() => h.cleanup());

test("a computer with nothing on it still gets a page", () => {
  const { data, err } = h.page();
  assert.equal(data.git, null);
  assert.equal(data.claude, null);
  assert.equal(data.cursor, null);
  assert.ok(data.personality.name);
  assert.equal(err, "");
});

test("counts your commits, and only yours", () => {
  h.repo(join(h.home, "code", "app"), [
    commit(day("01-01", "00:30:00"), "First of the year", { "a.txt": 10 }),
    commit(day("03-04"), "Fix the login\n\nCo-Authored-By: Claude <noreply@anthropic.com>", { "b.txt": 20 }),
    commit(day("03-05"), "Update packages", { "package-lock.json": 900, "c.txt": 5 }),
    commit(day("03-06"), "Someone else's work", { "d.txt": 70 }, { email: "other@example.com" }),
    commit(`${YEAR + 1}-01-01T00:30:00Z`, "Next year", { "e.txt": 40 }),
  ]);
  const { git } = h.page().data;
  assert.equal(git.commits, 3);
  assert.equal(git.added, 35);
  assert.equal(git.fixes, 1);
  assert.equal(git.aiCommits, 1);
  assert.equal(git.byTool.Claude.added, 20);
  assert.equal(git.streak, 2);
  assert.equal(git.firstDay, `${YEAR}-01-01`);
});

test("finds projects from Claude Code and editor history, each counted once", () => {
  const walked = h.repo(join(h.home, "code", "walked"), [commit(day("02-01"))]);
  const claude = h.repo(join(h.root, "elsewhere", "claude app"), [commit(day("02-02"))]);
  const code = h.repo(join(h.root, "elsewhere", "café"), [commit(day("02-03"))]);
  mkdirSync(join(claude, "src"));
  h.claudeSession("s1", join(claude, "src"), [said("hi", day("02-02"))]);
  h.claudeSession("s2", claude, [said("hi", day("02-02"))]);
  h.openedInEditor("Code", code);
  h.openedInEditor("Cursor", walked);
  h.openedInEditor("Windsurf", join(h.root, "deleted since"));
  const { git } = h.page().data;
  assert.equal(git.commits, 3);
  assert.equal(git.repos, 3);
});

test("stays out of app data and package folders", () => {
  for (const dir of ["node_modules", ...(win ? ["AppData"] : []), ...(mac ? ["Library"] : [])]) {
    h.repo(join(h.home, dir, "cache", "tool"), [commit(day("02-01"))]);
  }
  assert.equal(h.page().data.git, null);
});

test("reads Claude Code sessions", () => {
  const reply = {
    type: "assistant", timestamp: day("05-01", "09:01:00"), requestId: "r1",
    message: { id: "m1", model: "claude-opus-4", usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 1000 } },
  };
  h.claudeSession("s1", h.home, [
    said("please add tests", day("05-01", "09:00:00")),
    reply, reply, // streamed in two pieces, logged twice
    said("no, still broken", day("05-02", "09:00:00")),
  ]);
  const { claude } = h.page().data;
  assert.equal(claude.sessions, 1);
  assert.equal(claude.userMsgs, 2);
  assert.equal(claude.aiMsgs, 1);
  assert.equal(claude.polite, 1);
  assert.equal(claude.pushback, 1);
  assert.equal(claude.tokensIn, 1100);
  assert.equal(claude.tokensOut, 50);
});

test("reads Cursor chats", () => {
  const createdAt = Date.parse(day("06-01"));
  h.cursorDb({
    "composerData:c1": { composerId: "c1", createdAt, totalLinesAdded: 30, totalLinesRemoved: 4, modelConfig: { modelName: "gpt-5" } },
    "bubbleId:c1:b1": { type: 1, text: "thanks", createdAt },
    "bubbleId:c1:b2": { type: 2, createdAt },
  });
  const { cursor } = h.page().data;
  assert.equal(cursor.chats, 1);
  assert.equal(cursor.userMsgs, 1);
  assert.equal(cursor.aiMsgs, 1);
  assert.equal(cursor.linesAdded, 30);
  assert.equal(cursor.polite, 1);
});

test("Cursor installed but never used is fine", () => {
  h.cursorDb(null);
  assert.equal(h.page().data.cursor, null);
});

test("a damaged Cursor database doesn't stop the rest", () => {
  h.repo(join(h.home, "code", "app"), [commit(day("02-01"))]);
  h.cursorDb("this is not a database");
  const { data, err } = h.page();
  assert.equal(data.cursor, null);
  assert.equal(data.git.commits, 1);
  assert.match(err, /Left out Cursor/);
});

test("on a Mac, leaves Desktop, Documents and Downloads alone until you agree", () => {
  const dir = h.repo(join(h.home, "Documents", "secret-app"), [commit(day("02-01"))]);
  h.claudeSession("s1", dir, [said("hi", day("02-01"))]);
  const plain = h.page();
  if (mac) {
    assert.equal(plain.data.git, null);
    assert.match(plain.out, /Skipped 1 project /);
  } else {
    assert.equal(plain.data.git.commits, 1);
    assert.doesNotMatch(plain.out, /Skipped/);
  }
  assert.equal(h.page("--yes").data.git.commits, 1);
});

test("the page holds no names, paths or messages", () => {
  const dir = h.repo(join(h.home, "code", "secret-app"), [commit(day("02-01"), "secret-commit")]);
  h.claudeSession("s1", dir, [said("secret-message", day("02-01"))]);
  const { html, data } = h.page();
  assert.equal(data.git.commits, 1);
  assert.doesNotMatch(html, /secret-(app|commit|message)|me@example\.com/);
});

test("--keep saves settings with a backup, and old sessions survive", () => {
  const settings = join(h.home, ".claude", "settings.json");
  h.write(settings, JSON.stringify({ theme: "dark" }));
  h.claudeSession("s1", h.home, [said("hi", day("02-01"))]);

  h.page("--keep"); // can't ask without a terminal, so nothing changes
  assert.deepEqual(JSON.parse(readFileSync(settings, "utf8")), { theme: "dark" });
  assert.ok(!existsSync(join(h.home, ".devwrapped")));

  h.page("--keep", "--yes");
  assert.deepEqual(JSON.parse(readFileSync(settings, "utf8")), { theme: "dark", cleanupPeriodDays: 400 });
  assert.deepEqual(JSON.parse(readFileSync(`${settings}.devwrapped-backup`, "utf8")), { theme: "dark" });

  h.write(join(h.home, ".claude", "projects", "s1", "s1.jsonl"), ""); // as if Claude Code deleted it
  const { claude } = h.page().data;
  assert.equal(claude.userMsgs, 1);
  assert.equal(claude.fromArchive, 1);
});

test("--text prints a report", () => {
  h.repo(join(h.home, "code", "app"), [commit(day("02-01"))]);
  const { code, out, err } = h.run("--text");
  assert.equal(code, 0, err);
  assert.match(out, /Git: your commits/);
  assert.match(out, /personality/);
});

test("--demo works and is labelled as made up", () => {
  const { data } = h.page("--demo");
  assert.equal(data.meta.demo, true);
  assert.ok(data.git.commits > 0);
});

// Swaps the browser for something that leaves a note saying which file it got.
test("opens the page, even from a folder with spaces", async () => {
  const note = join(h.root, "opened.txt");
  const env = { ...h.env, NOTE: note };
  let file = join(h.root, "my folder", "my wrapped.html");
  if (win) {
    // `start` runs a .cmd the same way it opens a page
    file = join(h.root, "my folder", "my wrapped.cmd");
    h.write(file, '@echo off\r\necho opened> "%NOTE%"\r\nexit\r\n');
  } else {
    h.write(file, "<p>hi");
    const dir = join(h.root, "fakebin");
    mkdirSync(dir);
    const fake = join(dir, mac ? "open" : "xdg-open");
    writeFileSync(fake, '#!/bin/sh\n[ -f "$1" ] && echo opened > "$NOTE"\n');
    chmodSync(fake, 0o755);
    env.PATH = dir + delimiter + env.PATH;
  }
  const page = pathToFileURL(join(import.meta.dirname, "..", "src", "page.mjs")).href;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e",
    `import { openFile } from ${JSON.stringify(page)}; openFile(${JSON.stringify(file)});`], { env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  for (let i = 0; i < 100 && !existsSync(note); i++) await new Promise(r => setTimeout(r, 100));
  assert.match(readFileSync(note, "utf8"), /opened/);
});
