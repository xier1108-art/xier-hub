import { app, BrowserWindow, ipcMain, shell, dialog, nativeImage } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promises as fs } from "node:fs";

import { HUB_API_CHANNELS, HUB_EVENTS } from "./types.js";
import type { ReleaseStatus, RunResult, Settings, Tool, ToolPatch, ToolRelease } from "./types.js";
import { Store } from "./store.js";
import { scanRoot, newestSourceMtime, listShortcutTargets } from "./scanner.js";
import type { ScannedTool } from "./scanner.js";
import { iconFromExe, iconFromImageFile } from "./iconExtract.js";
import { hubIconPng } from "./icon.js";
import {
  HUB_REPO, fetchLatestTag, fetchRemoteCatalog, isNewerVersion, loadLocalCatalog, releasePage,
} from "./catalog.js";
import type { CatalogApp } from "./catalog.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDev = process.env.NODE_ENV === "development";
// A build counts as stale only if source changed this long after it.
const STALE_GRACE_MS = 2 * 60 * 1000;

const store = new Store();
let mainWindow: BrowserWindow | null = null;
let scanned: { tool: ScannedTool; sourceMtime: number }[] = [];
let scanPromise: Promise<void> | null = null;
const iconCache = new Map<string, string | null>();
let catalog: CatalogApp[] = [];
const latestTags = new Map<string, string>(); // repo -> newest release tag
let lastFocusScan = 0;

function toolId(projectDir: string): string {
  return path.resolve(projectDir).toLowerCase();
}

async function mtimeOf(p: string): Promise<number> {
  try {
    return (await fs.stat(p)).mtimeMs;
  } catch {
    return 0;
  }
}

async function iconFor(tool: ScannedTool, target: string): Promise<string | null> {
  const source = tool.iconFile ?? target;
  const key = `${source}|${await mtimeOf(source)}`;
  if (!iconCache.has(key)) {
    let icon = tool.iconFile ? iconFromImageFile(tool.iconFile) : null;
    if (!icon && target.toLowerCase().endsWith(".exe")) icon = await iconFromExe(target);
    iconCache.set(key, icon);
  }
  return iconCache.get(key) ?? null;
}

async function scanAll(): Promise<void> {
  const shortcutTargets = await listShortcutTargets();
  const next: typeof scanned = [];
  const seen = new Set<string>();
  await fs.mkdir(store.appsDir, { recursive: true }).catch(() => {});
  const roots = [
    { root: store.appsDir, deep: true },
    ...store.roots.map((root) => ({ root, deep: false })),
  ];
  for (const { root, deep } of roots) {
    for (const tool of await scanRoot(root, shortcutTargets, deep)) {
      const id = toolId(tool.projectDir);
      if (seen.has(id)) continue;
      seen.add(id);
      next.push({ tool, sourceMtime: await newestSourceMtime(tool.projectDir) });
    }
  }
  scanned = next;
}

function rescan(): Promise<void> {
  // Coalesce overlapping scan requests into one.
  scanPromise ??= scanAll().finally(() => (scanPromise = null));
  return scanPromise;
}

function catalogMatch(folderName: string): CatalogApp | undefined {
  const name = folderName.toLowerCase();
  return catalog.find((c) => c.folder.toLowerCase() === name || c.match.some((m) => m.toLowerCase() === name));
}

function appDirOf(c: CatalogApp): string {
  return path.join(store.appsDir, c.folder);
}

async function exeStamp(target: string): Promise<string> {
  try {
    const s = await fs.stat(target);
    return `${target}|${s.size}|${Math.round(s.mtimeMs)}`;
  } catch {
    return "";
  }
}

async function findZip(dir: string): Promise<string | null> {
  try {
    return (await fs.readdir(dir)).find((f) => f.toLowerCase().endsWith(".zip")) ?? null;
  } catch {
    return null;
  }
}

/**
 * PyInstaller exes carry no readable version, so the hub remembers it instead:
 * going to download version X, then seeing a different exe in place, means X is
 * installed. An exe that changes without that is a version we can't name.
 */
async function releaseInfo(c: CatalogApp, target: string | null, dir: string): Promise<ToolRelease> {
  const key = `catalog:${c.id}`;
  const prefs = store.tool(key);
  let installedTag = prefs.installedTag ?? null;
  if (target) {
    const stamp = await exeStamp(target);
    if (prefs.pendingTag && stamp !== prefs.pendingFromStamp) {
      installedTag = prefs.pendingTag;
      await store.patchTool(key, { installedTag, installedStamp: stamp, pendingTag: undefined, pendingFromStamp: undefined });
    } else if (installedTag && stamp !== prefs.installedStamp) {
      installedTag = null;
      await store.patchTool(key, { installedTag: undefined, installedStamp: undefined });
    }
  }
  const latestTag = latestTags.get(c.repo) ?? null;
  let status: ReleaseStatus;
  if (!target) status = "not-installed";
  else if (!installedTag || !latestTag) status = "unknown";
  else status = isNewerVersion(latestTag, installedTag) ? "update" : "latest";

  return {
    repo: c.repo,
    status,
    latestTag,
    installedTag: target ? installedTag : null,
    asset: c.asset,
    requires: c.requires,
    appDir: dir,
    zipPending: await findZip(dir),
  };
}

async function buildTools(): Promise<Tool[]> {
  const tools: Tool[] = [];
  const claimed = new Set<string>();
  for (const { tool, sourceMtime } of scanned) {
    const id = toolId(tool.projectDir);
    const cat = catalogMatch(tool.folderName);
    const entry = cat && !claimed.has(cat.id) ? cat : undefined;
    if (entry) claimed.add(entry.id);
    const prefs = store.tool(id);
    const overridden = Boolean(prefs.target && (await mtimeOf(prefs.target)) > 0);
    const target = overridden ? prefs.target! : tool.candidates[0].path;
    const kind = target.toLowerCase().endsWith(".exe") ? "exe" : "bat";
    const builtMtime = kind === "exe" ? await mtimeOf(target) : 0;

    tools.push({
      id,
      projectDir: tool.projectDir,
      folderName: tool.folderName,
      name: prefs.name ?? entry?.name ?? tool.name,
      description: prefs.description ?? entry?.description ?? tool.description,
      target,
      kind,
      targetOverridden: overridden,
      iconDataUrl: await iconFor(tool, target),
      builtAt: builtMtime ? new Date(builtMtime).toISOString() : null,
      sourceChangedAt:
        builtMtime && sourceMtime > builtMtime + STALE_GRACE_MS ? new Date(sourceMtime).toISOString() : null,
      favorite: Boolean(prefs.favorite),
      hidden: Boolean(prefs.hidden),
      lastRunAt: prefs.lastRunAt ?? null,
      installed: true,
      release: entry ? await releaseInfo(entry, target, tool.projectDir) : null,
    });
  }
  // Catalog apps not on this PC yet still get a card, to offer the download.
  for (const c of catalog) {
    if (claimed.has(c.id)) continue;
    const id = `catalog:${c.id}`;
    const prefs = store.tool(id);
    tools.push({
      id,
      projectDir: appDirOf(c),
      folderName: c.folder,
      name: c.name,
      description: c.description,
      target: "",
      kind: "exe",
      targetOverridden: false,
      iconDataUrl: null,
      builtAt: null,
      sourceChangedAt: null,
      favorite: Boolean(prefs.favorite),
      hidden: Boolean(prefs.hidden),
      lastRunAt: null,
      installed: false,
      release: await releaseInfo(c, null, appDirOf(c)),
    });
  }
  return tools;
}

/** Downloads the catalog and every app's newest tag. Failures keep the previous values. */
async function refreshReleases(): Promise<void> {
  const remote = await fetchRemoteCatalog();
  if (remote) catalog = remote;
  const repos = [HUB_REPO, ...catalog.map((c) => c.repo)];
  await Promise.all(
    repos.map(async (repo) => {
      const tag = await fetchLatestTag(repo);
      if (tag) latestTags.set(repo, tag);
    })
  );
}

async function scanAndRefresh(): Promise<void> {
  await Promise.all([rescan(), refreshReleases()]);
  await broadcastTools();
  mainWindow?.webContents.send(HUB_EVENTS.settingsChanged, settings());
}

async function broadcastTools(): Promise<Tool[]> {
  const tools = await buildTools();
  mainWindow?.webContents.send(HUB_EVENTS.toolsChanged, tools);
  return tools;
}

function findScanned(id: string): ScannedTool {
  const hit = scanned.find((s) => toolId(s.tool.projectDir) === id);
  if (!hit) throw new Error("도구를 찾을 수 없습니다. 다시 찾기를 눌러주세요.");
  return hit.tool;
}

async function runTool(id: string): Promise<RunResult> {
  const tool = (await buildTools()).find((t) => t.id === id);
  if (!tool) return { ok: false, error: "도구를 찾을 수 없습니다. 다시 찾기를 눌러주세요." };
  if (!tool.installed) return { ok: false, error: "아직 받지 않은 앱입니다." };
  if ((await mtimeOf(tool.target)) === 0) {
    return { ok: false, error: `실행 파일이 없습니다: ${tool.target}` };
  }
  // shell.openPath = same as double-clicking in Explorer: working dir is the
  // file's own folder, UAC prompts work, and .bat files open in a console.
  const err = await shell.openPath(tool.target);
  if (err) return { ok: false, error: err };
  await store.patchTool(id, { lastRunAt: new Date().toISOString() });
  await broadcastTools();
  return { ok: true };
}

function settings(): Settings {
  const hubVersion = app.getVersion();
  const hubLatest = latestTags.get(HUB_REPO) ?? null;
  return {
    roots: store.roots,
    appsDir: store.appsDir,
    hubVersion,
    hubLatest,
    hubUpdateAvailable: Boolean(hubLatest && isNewerVersion(hubLatest, hubVersion)),
  };
}

async function openDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true }).catch(() => {});
  await shell.openPath(dir);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 760,
    minHeight: 520,
    frame: false,
    backgroundColor: "#0f1216",
    show: false,
    icon: nativeImage.createFromBuffer(hubIconPng(256)),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.webContents.on("preload-error", (_e, preloadPath, error) => {
    console.error("[preload-error]", preloadPath, error);
  });
  mainWindow.on("closed", () => (mainWindow = null));
  // Coming back from the browser or Explorer usually means files were moved.
  mainWindow.on("focus", () => {
    if (Date.now() - lastFocusScan < 3000) return;
    lastFocusScan = Date.now();
    void rescan().then(broadcastTools);
  });

  if (isDev) void mainWindow.loadURL("http://localhost:5173");
  else void mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
}

function registerIpc() {
  ipcMain.handle(HUB_API_CHANNELS.listTools, async () => {
    await (scanPromise ?? Promise.resolve());
    return buildTools();
  });

  ipcMain.handle(HUB_API_CHANNELS.rescan, async () => {
    await rescan();
    return broadcastTools();
  });

  ipcMain.handle(HUB_API_CHANNELS.runTool, (_e, id: string) => runTool(id));

  ipcMain.handle(HUB_API_CHANNELS.openFolder, async (_e, id: string) => {
    const tool = (await buildTools()).find((t) => t.id === id);
    if (tool) await openDir(tool.release?.appDir ?? tool.projectDir);
  });

  ipcMain.handle(HUB_API_CHANNELS.checkUpdates, async () => {
    await scanAndRefresh();
    return buildTools();
  });

  ipcMain.handle(HUB_API_CHANNELS.openDownload, async (_e, id: string) => {
    const tool = (await buildTools()).find((t) => t.id === id);
    const rel = tool?.release;
    if (!tool || !rel) return buildTools();
    await fs.mkdir(rel.appDir, { recursive: true }).catch(() => {});
    const c = catalog.find((x) => x.repo === rel.repo);
    if (c && rel.latestTag) {
      await store.patchTool(`catalog:${c.id}`, {
        pendingTag: rel.latestTag,
        pendingFromStamp: tool.installed ? await exeStamp(tool.target) : "",
      });
    }
    await shell.openExternal(releasePage(rel.repo));
    return broadcastTools();
  });

  ipcMain.handle(HUB_API_CHANNELS.markLatest, async (_e, id: string) => {
    const tool = (await buildTools()).find((t) => t.id === id);
    const rel = tool?.release;
    const c = rel && catalog.find((x) => x.repo === rel.repo);
    if (tool?.installed && rel?.latestTag && c) {
      await store.patchTool(`catalog:${c.id}`, {
        installedTag: rel.latestTag,
        installedStamp: await exeStamp(tool.target),
        pendingTag: undefined,
        pendingFromStamp: undefined,
      });
    }
    return broadcastTools();
  });

  ipcMain.handle(HUB_API_CHANNELS.openAppsDir, () => openDir(store.appsDir));

  ipcMain.handle(HUB_API_CHANNELS.chooseAppsDir, async () => {
    if (!mainWindow) return settings();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "앱 폴더 선택",
      defaultPath: store.appsDir,
      properties: ["openDirectory", "createDirectory"],
    });
    if (!result.canceled && result.filePaths[0]) {
      await store.setAppsDir(result.filePaths[0]);
      await rescan();
      await broadcastTools();
    }
    return settings();
  });

  ipcMain.handle(HUB_API_CHANNELS.openHubRelease, () => shell.openExternal(releasePage(HUB_REPO)));

  ipcMain.handle(HUB_API_CHANNELS.chooseTarget, async (_e, id: string) => {
    const tool = findScanned(id);
    if (!mainWindow) return buildTools();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: `${tool.name} — 실행할 파일 선택`,
      defaultPath: tool.projectDir,
      properties: ["openFile"],
      filters: [{ name: "실행 파일", extensions: ["exe", "bat", "cmd"] }],
    });
    if (!result.canceled && result.filePaths[0]) {
      await store.patchTool(id, { target: result.filePaths[0] });
    }
    return broadcastTools();
  });

  ipcMain.handle(HUB_API_CHANNELS.resetTarget, async (_e, id: string) => {
    await store.patchTool(id, { target: undefined });
    return broadcastTools();
  });

  ipcMain.handle(HUB_API_CHANNELS.updateTool, async (_e, id: string, patch: ToolPatch) => {
    await store.patchTool(id, patch);
    return broadcastTools();
  });

  ipcMain.handle(HUB_API_CHANNELS.getSettings, () => settings());

  ipcMain.handle(HUB_API_CHANNELS.addRoot, async () => {
    if (!mainWindow) return settings();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "프로젝트 폴더 추가",
      properties: ["openDirectory"],
    });
    const dir = result.filePaths[0];
    if (!result.canceled && dir && !store.roots.some((r) => r.toLowerCase() === dir.toLowerCase())) {
      await store.setRoots([...store.roots, dir]);
      await rescan();
      await broadcastTools();
    }
    return settings();
  });

  ipcMain.handle(HUB_API_CHANNELS.removeRoot, async (_e, root: string) => {
    await store.setRoots(store.roots.filter((r) => r !== root));
    await rescan();
    await broadcastTools();
    return settings();
  });

  ipcMain.handle(HUB_API_CHANNELS.windowMinimize, () => mainWindow?.minimize());
  ipcMain.handle(HUB_API_CHANNELS.windowMaximize, () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle(HUB_API_CHANNELS.windowClose, () => mainWindow?.close());
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    await store.load();
    catalog = await loadLocalCatalog();
    registerIpc();
    await rescan();
    createWindow();
    void scanAndRefresh();
  });

  app.on("window-all-closed", () => app.quit());
}
