import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { ToolKind } from "./types.js";

export interface ScannedTool {
  projectDir: string;
  folderName: string;
  name: string;
  description: string;
  candidates: { path: string; kind: ToolKind }[];
  iconFile: string | null;
}

// Never descend into these when looking for builds or source files.
const SKIP_DIRS = new Set([
  "node_modules", ".venv", "venv", "env", "__pycache__", ".git", ".claude",
  "build", "obj", "bin", "tools", "_internal", "tests", "test", "release",
]);
// Exes in a dist folder that aren't the app itself.
const EXE_EXCLUDE = /(_old|old_|backup|unins|createdump|apphost|singlefilehost)/i;
const BAT_LAUNCHER = /(실행|run|start)/i;
const BAT_NOT_LAUNCHER = /(build|빌드|설치|install|setup)/i;
const SOURCE_EXT = new Set([".py", ".ts", ".tsx", ".js", ".jsx", ".cs", ".ps1", ".html", ".css"]);
const ICON_FILES = ["icon.png", "icon.jpg", "icon.jpeg", "icon.ico", "assets/icon.png", "assets/icon.ico"];

async function readdirSafe(dir: string) {
  try {
    return await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

async function mtimeOf(p: string): Promise<number> {
  try {
    return (await fs.stat(p)).mtimeMs;
  } catch {
    return 0;
  }
}

async function exists(p: string): Promise<boolean> {
  return (await mtimeOf(p)) > 0;
}

async function findExes(dir: string, depth: number, out: string[]): Promise<void> {
  for (const e of await readdirSafe(dir)) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (depth > 0 && !SKIP_DIRS.has(e.name.toLowerCase())) await findExes(full, depth - 1, out);
    } else if (e.name.toLowerCase().endsWith(".exe") && !EXE_EXCLUDE.test(e.name)) {
      out.push(full);
    }
  }
}

/** Finds `dist`, `dist_sc`, ... folders at most `depth` levels below `dir`. */
async function findDistDirs(dir: string, depth: number, out: string[]): Promise<void> {
  for (const e of await readdirSafe(dir)) {
    if (!e.isDirectory()) continue;
    const full = path.join(dir, e.name);
    if (/^dist/i.test(e.name) && e.name.toLowerCase() !== "dist-electron") out.push(full);
    else if (depth > 0 && !SKIP_DIRS.has(e.name.toLowerCase())) await findDistDirs(full, depth - 1, out);
  }
}

function normalize(p: string): string {
  return path.resolve(p).toLowerCase();
}

async function rankExes(exes: string[], shortcutTargets: Set<string>): Promise<string[]> {
  const scored = await Promise.all(
    exes.map(async (exe) => {
      const base = path.basename(exe, path.extname(exe)).toLowerCase();
      const parent = path.basename(path.dirname(exe)).toLowerCase();
      return {
        exe,
        // The user already chose this one by making a shortcut to it.
        shortcut: shortcutTargets.has(normalize(exe)) ? 1 : 0,
        // PyInstaller onedir layout: dist/Name/Name.exe
        onedir: base === parent ? 1 : 0,
        mtime: await mtimeOf(exe),
      };
    })
  );
  scored.sort((a, b) => b.shortcut - a.shortcut || b.onedir - a.onedir || b.mtime - a.mtime);
  return scored.map((s) => s.exe);
}

const EMOJI = /[\p{Extended_Pictographic}️‍]/gu;

function cleanMarkdown(s: string): string {
  return s
    .replace(EMOJI, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|`)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** A plain-text line (not a list, table, badge, heading, art, or usage tip). */
function isProse(line: string): boolean {
  if (/^[#\-*|!\[<=+(]/.test(line) || /^\d+\./.test(line)) return false;
  if (/[─-╿]/.test(line)) return false; // box-drawing art
  if (/\.exe|dist[\\/]/i.test(line)) return false; // "double-click dist\...\x.exe" usage lines
  return /[가-힣a-zA-Z]/.test(line);
}

/**
 * Title = first `# ` heading. Description = the first prose paragraph
 * (blockquotes count, wrapped lines are joined) before the first `## `
 * section, so install/usage sections never leak in.
 */
async function readReadme(projectDir: string): Promise<{ title: string | null; desc: string | null }> {
  let text: string;
  try {
    text = await fs.readFile(path.join(projectDir, "README.md"), "utf-8");
  } catch {
    return { title: null, desc: null };
  }
  let title: string | null = null;
  const paragraph: string[] = [];
  let inFence = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (!title) {
      if (/^#\s+/.test(line)) title = cleanMarkdown(line.replace(/^#\s+/, "")) || null;
      continue;
    }
    if (/^##\s/.test(line)) break;
    const content = line.replace(/^>\s*/, "");
    if (content && isProse(content)) paragraph.push(content);
    else if (paragraph.length > 0) break;
  }
  const desc = cleanMarkdown(paragraph.join(" "));
  return { title, desc: desc.length >= 8 ? desc : null };
}

async function isHubItself(projectDir: string): Promise<boolean> {
  try {
    const pkg = JSON.parse(await fs.readFile(path.join(projectDir, "package.json"), "utf-8"));
    return pkg.name === "xier-hub";
  } catch {
    return false;
  }
}

async function scanProject(projectDir: string, shortcutTargets: Set<string>, deep: boolean): Promise<ScannedTool | null> {
  if (await isHubItself(projectDir)) return null;

  const exes: string[] = [];
  const distDirs: string[] = [];
  await findDistDirs(projectDir, 2, distDirs);
  for (const d of distDirs) await findExes(d, 2, exes);
  // Exes in the project root. In the apps folder a zip may have extracted into
  // a subfolder of its own, so look a little deeper there.
  await findExes(projectDir, deep ? 2 : 0, exes);

  const bats: string[] = [];
  for (const e of await readdirSafe(projectDir)) {
    if (e.isFile() && /\.(bat|cmd)$/i.test(e.name) && BAT_LAUNCHER.test(e.name) && !BAT_NOT_LAUNCHER.test(e.name)) {
      bats.push(path.join(projectDir, e.name));
    }
  }

  const candidates = [
    ...(await rankExes([...new Set(exes)], shortcutTargets)).map((p) => ({ path: p, kind: "exe" as const })),
    ...bats.map((p) => ({ path: p, kind: "bat" as const })),
  ];
  if (candidates.length === 0) return null;

  const folderName = path.basename(projectDir);
  const { title, desc } = await readReadme(projectDir);

  let iconFile: string | null = null;
  for (const rel of ICON_FILES) {
    const p = path.join(projectDir, rel);
    if (await exists(p)) {
      iconFile = p;
      break;
    }
  }

  return { projectDir, folderName, name: title ?? folderName, description: desc ?? "", candidates, iconFile };
}

export async function scanRoot(root: string, shortcutTargets: Set<string>, deep = false): Promise<ScannedTool[]> {
  const out: ScannedTool[] = [];
  for (const e of await readdirSafe(root)) {
    if (!e.isDirectory() || e.name.startsWith(".")) continue;
    const tool = await scanProject(path.join(root, e.name), shortcutTargets, deep);
    if (tool) out.push(tool);
  }
  return out;
}

/** Newest mtime of any source file in the project (builds/deps excluded). */
export async function newestSourceMtime(projectDir: string, depth = 4): Promise<number> {
  let newest = 0;
  for (const e of await readdirSafe(projectDir)) {
    const full = path.join(projectDir, e.name);
    if (e.isDirectory()) {
      const lower = e.name.toLowerCase();
      if (depth > 0 && !SKIP_DIRS.has(lower) && !lower.startsWith("dist") && !lower.startsWith(".")) {
        newest = Math.max(newest, await newestSourceMtime(full, depth - 1));
      }
    } else if (SOURCE_EXT.has(path.extname(e.name).toLowerCase())) {
      newest = Math.max(newest, await mtimeOf(full));
    }
  }
  return newest;
}

/** Targets of every Start Menu / Desktop shortcut, resolved in one PowerShell call. */
export function listShortcutTargets(): Promise<Set<string>> {
  return new Promise((resolve) => {
    const script = [
      "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
      "$sh = New-Object -ComObject WScript.Shell",
      "$dirs = 'Programs','CommonPrograms','Desktop','CommonDesktopDirectory' | ForEach-Object { [Environment]::GetFolderPath($_) }",
      "foreach ($d in $dirs) { if ($d -and (Test-Path $d)) { Get-ChildItem $d -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | ForEach-Object { $sh.CreateShortcut($_.FullName).TargetPath } } }",
    ].join("; ");
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true });
    let out = "";
    child.stdout.on("data", (d: Buffer) => (out += d.toString("utf8")));
    child.on("error", () => resolve(new Set()));
    child.on("close", () =>
      resolve(new Set(out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map(normalize)))
    );
  });
}
