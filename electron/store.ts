import { app } from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";

export interface ToolPrefs {
  favorite?: boolean;
  hidden?: boolean;
  lastRunAt?: string;
  target?: string;
  name?: string;
  description?: string;
  // Release tracking, stored under "catalog:<app id>".
  installedTag?: string;
  installedStamp?: string; // the exe (path|size|mtime) that installedTag describes
  pendingTag?: string; // version the user went to download
  pendingFromStamp?: string; // the exe at that moment; a different one means they replaced it
}

interface PrefsFile {
  roots: string[];
  appsDir?: string;
  tools: Record<string, ToolPrefs>;
}

export class Store {
  private file = path.join(app.getPath("userData"), "prefs.json");
  private data: PrefsFile = { roots: [], tools: {} };

  async load(): Promise<void> {
    try {
      const parsed = JSON.parse(await fs.readFile(this.file, "utf-8"));
      this.data = { roots: parsed.roots ?? [], appsDir: parsed.appsDir, tools: parsed.tools ?? {} };
    } catch {
      await this.save();
    }
  }

  private async save(): Promise<void> {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    await fs.writeFile(this.file, JSON.stringify(this.data, null, 2), "utf-8");
  }

  get roots(): string[] {
    return [...this.data.roots];
  }

  async setRoots(roots: string[]): Promise<void> {
    this.data.roots = roots;
    await this.save();
  }

  get appsDir(): string {
    return this.data.appsDir ?? path.join(app.getPath("documents"), "xier hub 앱");
  }

  async setAppsDir(dir: string): Promise<void> {
    this.data.appsDir = dir;
    await this.save();
  }

  tool(id: string): ToolPrefs {
    return this.data.tools[id] ?? {};
  }

  async patchTool(id: string, patch: Partial<Record<keyof ToolPrefs, string | boolean | undefined>>): Promise<void> {
    const next: Record<string, unknown> = { ...this.tool(id), ...patch };
    // undefined / "" / false mean "back to the default" — drop the key.
    for (const [k, v] of Object.entries(next)) {
      if (v === undefined || v === "" || v === false) delete next[k];
    }
    this.data.tools[id] = next as ToolPrefs;
    await this.save();
  }
}
