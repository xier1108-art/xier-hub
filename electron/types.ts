// Shared shape between main and renderer. Mirrored in src/shared/types.ts and
// (minimally) electron/preloadTypes.ts — keep them in sync by hand, since
// electron/ and src/ compile as separate TS projects.

export type ToolKind = "exe" | "bat";

export type ReleaseStatus = "not-installed" | "latest" | "update" | "unknown";

export interface ToolRelease {
  repo: string;
  status: ReleaseStatus;
  latestTag: string | null;
  installedTag: string | null;
  asset: string | null;
  requires: string | null;
  appDir: string;
  // A downloaded zip sitting in the app folder, not extracted yet.
  zipPending: string | null;
}

export interface Tool {
  id: string;
  projectDir: string;
  folderName: string;
  name: string;
  description: string;
  target: string;
  kind: ToolKind;
  targetOverridden: boolean;
  iconDataUrl: string | null;
  builtAt: string | null;
  sourceChangedAt: string | null;
  favorite: boolean;
  hidden: boolean;
  lastRunAt: string | null;
  installed: boolean;
  release: ToolRelease | null;
}

export interface Settings {
  roots: string[];
  appsDir: string;
  hubVersion: string;
  hubLatest: string | null;
  hubUpdateAvailable: boolean;
}

export interface RunResult {
  ok: boolean;
  error?: string;
}

export interface ToolPatch {
  favorite?: boolean;
  hidden?: boolean;
  name?: string;
  description?: string;
}

export const HUB_API_CHANNELS = {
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

export const HUB_EVENTS = {
  toolsChanged: "hub:tools-changed",
  settingsChanged: "hub:settings-changed",
} as const;
