// Builds a made-up home folder (git repos, Claude Code sessions, a Cursor
// database, VS Code history) and runs the real command against it. Nothing
// here reads your own files.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

export const YEAR = 2025;
export const bin = fileURLToPath(new URL("../bin/devwrapped.mjs", import.meta.url));
const ME = "me@example.com";

export function makeHome() {
  // A space and an accent in the path, as in "C:\Users\Zoë Smith".
  const root = mkdtempSync(join(realpathSync.native(tmpdir()), "dev wräpped "));
  const home = join(root, "home");
  const appData = {
    darwin: join(home, "Library", "Application Support"),
    win32: join(home, "AppData", "Roaming"),
  }[process.platform] || join(home, ".config");
  const env = {
    ...process.env,
    HOME: home, USERPROFILE: home, APPDATA: appData,
    TMPDIR: root, TEMP: root, TMP: root,
    TZ: "UTC",
    GIT_CONFIG_NOSYSTEM: "1",
  };
  for (const k of ["CLAUDE_CONFIG_DIR", "DEVWRAPPED_DIR", "GIT_CONFIG_GLOBAL", "XDG_CONFIG_HOME"]) delete env[k];

  const write = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
  write(join(home, ".gitconfig"), `[user]\n\tname = Me\n\temail = ${ME}\n[init]\n\tdefaultBranch = main\n`);

  const git = (cwd, args, extra = {}) =>
    execFileSync("git", args, { cwd, env: { ...env, ...extra }, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });

  return {
    root, home, env, write,

    // commits: [{ date, message, files: { name: lineCount }, email }]
    repo(dir, commits) {
      mkdirSync(dir, { recursive: true });
      git(dir, ["init", "-q"]);
      for (const { date, message, files, email = ME } of commits) {
        for (const [name, lines] of Object.entries(files)) {
          write(join(dir, name), Array.from({ length: lines }, (_, i) => `line ${i}\n`).join(""));
        }
        git(dir, ["add", "-A"]);
        git(dir, ["commit", "-q", "-m", message], {
          GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_EMAIL: email,
        });
      }
      return dir;
    },

    claudeSession(id, cwd, records) {
      const lines = records.map(r => JSON.stringify({ sessionId: id, cwd, ...r }));
      write(join(home, ".claude", "projects", id, `${id}.jsonl`), lines.join("\n") + "\n");
    },

    openedInEditor(app, folder) {
      // VS Code writes Windows paths as file:///c%3A/Users/...
      const uri = pathToFileURL(folder).href.replace(/^file:\/\/\/([A-Za-z]):/, (_, d) => `file:///${d.toLowerCase()}%3A`);
      const id = Buffer.from(folder).toString("hex").slice(-16);
      write(join(appData, app, "User", "workspaceStorage", id, "workspace.json"), JSON.stringify({ folder: uri }));
    },

    // rows: { key: value }, null for a database Cursor hasn't filled yet,
    // or a string to write in its place
    cursorDb(rows) {
      const file = join(appData, "Cursor", "User", "globalStorage", "state.vscdb");
      if (typeof rows === "string") return write(file, rows);
      mkdirSync(dirname(file), { recursive: true });
      const db = new DatabaseSync(file);
      if (rows) {
        db.exec("create table cursorDiskKV (key text primary key, value blob)");
        const put = db.prepare("insert into cursorDiskKV values (?, ?)");
        for (const [k, v] of Object.entries(rows)) put.run(k, JSON.stringify(v));
      } else {
        db.exec("create table ItemTable (key text primary key, value blob)");
      }
      db.close();
    },

    run(...args) {
      const r = spawnSync(process.execPath, [bin, "--year", String(YEAR), ...args],
        { cwd: root, env, encoding: "utf8", input: "" });
      return { code: r.status, out: r.stdout, err: r.stderr };
    },

    // Runs the command and returns the data inside the page it wrote.
    page(...args) {
      const file = join(root, "new folder", "my wrapped.html");
      const r = this.run("--no-open", "--out", file, ...args);
      if (r.code !== 0) throw new Error(`exit ${r.code}\n${r.out}\n${r.err}`);
      const html = readFileSync(file, "utf8");
      const json = html.match(/<script id="data" type="application\/json">(.*?)<\/script>/s)[1];
      return { ...r, html, data: JSON.parse(json) };
    },

    // Windows can hold files open a moment after a process ends
    cleanup() { rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); },
  };
}
