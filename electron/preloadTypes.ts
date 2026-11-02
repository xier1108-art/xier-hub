// Deliberately duplicated (not imported) from ./types.ts. preload.ts compiles
// as a standalone CommonJS project (see tsconfig.preload.json); if it imported
// ./types.ts directly, that project's build would also re-emit dist-electron/
// types.js in CommonJS form, clobbering the ESM version main.js depends on.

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
  kind: "exe" | "bat";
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
