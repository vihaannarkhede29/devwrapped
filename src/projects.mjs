// Finding your projects without setting off macOS privacy prompts.
//
// On a Mac, opening anything inside Desktop, Documents or Downloads makes the
// system ask "Terminal would like to access files in your Documents folder".
// So we never search those folders. Instead we learn where your projects are
// from history that's already outside them: the folder each Claude Code
// session ran in, and the folders you opened in Cursor, VS Code or Windsurf.
// Projects inside guarded folders are only opened after you say yes.
import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const home = homedir();
const mac = process.platform === "darwin";
const GUARDED = mac ? ["Desktop", "Documents", "Downloads"].map(n => join(home, n)) : [];

const within = (p, dir) => p === dir || p.startsWith(dir + sep);
export const isGuarded = p => GUARDED.some(g => within(p, g)) || (mac && within(p, "/Volumes"));
// Which guarded folder (if any) a path is in.
export const guardOf = p => GUARDED.find(g => within(p, g)) ?? (mac && within(p, "/Volumes") ? "/Volumes" : null);

// Folders opened in VS Code-style editors. Each one gets a workspaceStorage
// entry holding a workspace.json like {"folder": "file:///Users/you/app"}.
export function editorFolders() {
  const base = {
    darwin: join(home, "Library", "Application Support"),
    win32: process.env.APPDATA || join(home, "AppData", "Roaming"),
  }[process.platform] || join(home, ".config");
  const out = [];
  for (const app of ["Cursor", "Code", "Windsurf"]) {
    const dir = join(base, app, "User", "workspaceStorage");
    let ids;
    try { ids = readdirSync(dir); } catch { continue; }
    for (const id of ids) {
      try {
        const { folder } = JSON.parse(readFileSync(join(dir, id, "workspace.json"), "utf8"));
        // remote folders (SSH, containers) aren't on this disk
        if (typeof folder === "string" && folder.startsWith("file:")) out.push(fileURLToPath(folder));
      } catch {}
    }
  }
  return out;
}

// Splits the folders we know about into ones that are fine to open and ones in
// guarded places. Drops home, the guarded folders themselves and anything at
// the top of the disk, which are where sessions start, not projects.
export function knownProjects(paths) {
  const skip = new Set([home, dirname(home), sep, ...GUARDED]);
  const all = [...new Set(paths.filter(p => typeof p === "string" && p).map(p => resolve(p)))]
    .filter(p => !skip.has(p));
  return { open: all.filter(p => !isGuarded(p)), guarded: all.filter(isGuarded) };
}

// "side-project, api, blog and 2 more", counting a folder once even when
// sessions also ran in its subfolders.
export function describe(paths) {
  const tops = paths.filter(p => !paths.some(q => q !== p && within(p, q)));
  const names = [...new Set(tops.map(p => basename(p)))];
  const where = [...new Set(tops.map(p => basename(guardOf(p))))];
  const shown = names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "");
  return { count: tops.length, shown, where: where.join(" and ") };
}
