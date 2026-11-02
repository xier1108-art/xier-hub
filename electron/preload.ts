import { contextBridge, ipcRenderer } from "electron";
import type { RunResult, Settings, Tool, ToolPatch } from "./preloadTypes.js";

// Inlined rather than imported from ./types.js: Electron loads preload
// scripts via CommonJS require(), which can't load an ES module (this
// project's root package.json sets "type": "module"). Keeping preload.ts
// free of local runtime imports lets it compile standalone as CommonJS
// (see tsconfig.preload.json) without dragging in an ESM dependency.
const HUB_API_CHANNELS = {
  listTools: "hub:list-tools",
  rescan: "hub:rescan",
  runTool: "hub:run-tool",
  openFolder: "hub:open-folder",
  chooseTarget: "hub:choose-target",
  resetTarget: "hub:reset-target",
  updateTool: "hub:update-tool",
  getSettings: "hub:get-settings",
  addRoot: "hub:add-root",
  removeRoot: "hub:remove-root",
  checkUpdates: "hub:check-updates",
  openDownload: "hub:open-download",
  markLatest: "hub:mark-latest",
  openAppsDir: "hub:open-apps-dir",
  chooseAppsDir: "hub:choose-apps-dir",
  openHubRelease: "hub:open-hub-release",
  windowMinimize: "hub:window-minimize",
  windowMaximize: "hub:window-maximize",
  windowClose: "hub:window-close",
} as const;

const HUB_EVENTS = {
  toolsChanged: "hub:tools-changed",
  settingsChanged: "hub:settings-changed",
} as const;

const api = {
  listTools: (): Promise<Tool[]> => ipcRenderer.invoke(HUB_API_CHANNELS.listTools),
  rescan: (): Promise<Tool[]> => ipcRenderer.invoke(HUB_API_CHANNELS.rescan),
  runTool: (id: string): Promise<RunResult> => ipcRenderer.invoke(HUB_API_CHANNELS.runTool, id),
  openFolder: (id: string): Promise<void> => ipcRenderer.invoke(HUB_API_CHANNELS.openFolder, id),
  chooseTarget: (id: string): Promise<Tool[]> => ipcRenderer.invoke(HUB_API_CHANNELS.chooseTarget, id),
  resetTarget: (id: string): Promise<Tool[]> => ipcRenderer.invoke(HUB_API_CHANNELS.resetTarget, id),
  updateTool: (id: string, patch: ToolPatch): Promise<Tool[]> =>
    ipcRenderer.invoke(HUB_API_CHANNELS.updateTool, id, patch),
  getSettings: (): Promise<Settings> => ipcRenderer.invoke(HUB_API_CHANNELS.getSettings),
  addRoot: (): Promise<Settings> => ipcRenderer.invoke(HUB_API_CHANNELS.addRoot),
  removeRoot: (root: string): Promise<Settings> => ipcRenderer.invoke(HUB_API_CHANNELS.removeRoot, root),
  checkUpdates: (): Promise<Tool[]> => ipcRenderer.invoke(HUB_API_CHANNELS.checkUpdates),
  openDownload: (id: string): Promise<Tool[]> => ipcRenderer.invoke(HUB_API_CHANNELS.openDownload, id),
  markLatest: (id: string): Promise<Tool[]> => ipcRenderer.invoke(HUB_API_CHANNELS.markLatest, id),
  openAppsDir: (): Promise<void> => ipcRenderer.invoke(HUB_API_CHANNELS.openAppsDir),
  chooseAppsDir: (): Promise<Settings> => ipcRenderer.invoke(HUB_API_CHANNELS.chooseAppsDir),
  openHubRelease: (): Promise<void> => ipcRenderer.invoke(HUB_API_CHANNELS.openHubRelease),
  windowMinimize: (): Promise<void> => ipcRenderer.invoke(HUB_API_CHANNELS.windowMinimize),
  windowMaximize: (): Promise<void> => ipcRenderer.invoke(HUB_API_CHANNELS.windowMaximize),
  windowClose: (): Promise<void> => ipcRenderer.invoke(HUB_API_CHANNELS.windowClose),

  onSettingsChanged: (cb: (settings: Settings) => void) => {
    const listener = (_e: unknown, settings: Settings) => cb(settings);
    ipcRenderer.on(HUB_EVENTS.settingsChanged, listener);
    return () => ipcRenderer.removeListener(HUB_EVENTS.settingsChanged, listener);
  },

  onToolsChanged: (cb: (tools: Tool[]) => void) => {
    const listener = (_e: unknown, tools: Tool[]) => cb(tools);
    ipcRenderer.on(HUB_EVENTS.toolsChanged, listener);
    return () => ipcRenderer.removeListener(HUB_EVENTS.toolsChanged, listener);
  },
};

export type HubApi = typeof api;

contextBridge.exposeInMainWorld("hubAPI", api);
