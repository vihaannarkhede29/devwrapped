// Writes the slideshow as one self-contained HTML file and opens it.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { spawn } from "node:child_process";

// The repo link for the "star on GitHub" slide comes from package.json.
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const repo = (pkg.repository?.url || "").replace(/^git\+/, "").replace(/\.git$/, "") || null;
const author = repo?.match(/github\.com\/([^/]+)/)?.[1] ?? null;

export function writePage(summary, file, { demo = false } = {}) {
  const template = readFileSync(new URL("./slideshow.html", import.meta.url), "utf8");
  // "<" escaped so nothing in the data can close the <script> tag
  const json = JSON.stringify({ ...summary, meta: { repo, author, demo } }).replace(/</g, "\\u003c");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, template.replace("/*__DATA__*/null", () => json));
}

export function openFile(file) {
  const [cmd, args] =
    process.platform === "darwin" ? ["open", [file]]
    : process.platform === "win32" ? ["cmd", ["/c", "start", "", file]]
    : ["xdg-open", [file]];
  const child = spawn(cmd, args, { detached: true, stdio: "ignore" });
  child.on("error", () => {});
  child.unref();
}
