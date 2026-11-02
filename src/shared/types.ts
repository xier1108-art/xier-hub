// Mirrors electron/types.ts. Kept as a plain duplicate because the renderer
// (Vite/bundler resolution) and the electron main process (Node/NodeNext
// resolution) compile as separate TS projects.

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

export interface HubApi {
  listTools(): Promise<Tool[]>;
  rescan(): Promise<Tool[]>;
  runTool(id: string): Promise<RunResult>;
  openFolder(id: string): Promise<void>;
  chooseTarget(id: string): Promise<Tool[]>;
  resetTarget(id: string): Promise<Tool[]>;
  updateTool(id: string, patch: ToolPatch): Promise<Tool[]>;
  getSettings(): Promise<Settings>;
  addRoot(): Promise<Settings>;
  removeRoot(root: string): Promise<Settings>;
  checkUpdates(): Promise<Tool[]>;
  openDownload(id: string): Promise<Tool[]>;
  markLatest(id: string): Promise<Tool[]>;
  openAppsDir(): Promise<void>;
  chooseAppsDir(): Promise<Settings>;
  openHubRelease(): Promise<void>;
  windowMinimize(): Promise<void>;
  windowMaximize(): Promise<void>;
  windowClose(): Promise<void>;
  onToolsChanged(cb: (tools: Tool[]) => void): () => void;
  onSettingsChanged(cb: (settings: Settings) => void): () => void;
}

declare global {
  interface Window {
    hubAPI?: HubApi;
  }
}
