// Cursor keeps chats in a SQLite file (table cursorDiskKV).
//   composerData:<id>  one chat: model, lines added/removed
//   bubbleId:<chat>:<id>  one message: type 1 = you, 2 = AI
// Cursor does not store token counts or cost on disk.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { newStats, addTime, addText, addModel } from "./stats.mjs";

function dbPath() {
  const base = {
    darwin: join(homedir(), "Library", "Application Support"),
    win32: process.env.APPDATA || join(homedir(), "AppData", "Roaming"),
  }[process.platform] || join(homedir(), ".config");
  return join(base, "Cursor", "User", "globalStorage", "state.vscdb");
}

const inYear = (ts, year) => new Date(ts).getFullYear() === year;

export function cursor({ year }) {
  const file = dbPath();
  if (!existsSync(file)) return null;
  const s = newStats();
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    // Cursor only adds this table once it's been used
    if (!db.prepare("select 1 from sqlite_master where name = 'cursorDiskKV'").get()) return null;
    for (const { value } of db.prepare("select value from cursorDiskKV where key like 'composerData:%'").iterate()) {
      let d; try { d = JSON.parse(value); } catch { continue; }
      if (!d?.composerId || !inYear(d.createdAt, year)) continue;
      s.sessions.add(d.composerId);
      s.linesAdded += d.totalLinesAdded || 0;
      s.linesRemoved += d.totalLinesRemoved || 0;
      addModel(s, d.modelConfig?.modelName);
    }
    for (const { value } of db.prepare("select value from cursorDiskKV where key like 'bubbleId:%'").iterate()) {
      let d; try { d = JSON.parse(value); } catch { continue; }
      if (!d || !inYear(d.createdAt, year)) continue;
      if (d.type === 1) { s.userMsgs++; addText(s, d.text); addTime(s, d.createdAt); }
      else if (d.type === 2) s.aiMsgs++;
    }
  } catch (e) {
    // Busy or damaged: carry on with everything else
    console.warn(`Left out Cursor: couldn't read its chats (${e.message}).`);
    return null;
  } finally {
    db?.close();
  }
  return s;
}
