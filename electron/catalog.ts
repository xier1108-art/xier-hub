import { app, net } from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";

export const HUB_REPO = "xier1108-art/xier-hub";
const REMOTE_CATALOG = `https://raw.githubusercontent.com/${HUB_REPO}/main/catalog.json`;
const FETCH_TIMEOUT_MS = 10_000;

export interface CatalogApp {
  id: string;
  name: string;
  description: string;
  repo: string;
  folder: string; // subfolder of the apps folder
  match: string[]; // other folder names that count as this app
  asset: string | null; // which release file to download
  requires: string | null;
}

// The catalog comes from the network, so only keep entries of the expected shape.
// repo and folder end up in a URL and a file path respectively.
function parseCatalog(text: string): CatalogApp[] {
  const raw = JSON.parse(text) as { apps?: unknown };
  if (!Array.isArray(raw.apps)) throw new Error("catalog has no apps");
  const out: CatalogApp[] = [];
  for (const a of raw.apps as Record<string, unknown>[]) {
    const { id, name, repo, folder } = a;
    if (typeof id !== "string" || typeof name !== "string") continue;
    if (typeof repo !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(repo)) continue;
    if (typeof folder !== "string" || !folder.trim() || /[\\/:*?"<>|]|^\.+$/.test(folder)) continue;
    out.push({
      id,
      name,
      description: typeof a.description === "string" ? a.description : "",
      repo,
      folder,
      match: Array.isArray(a.match) ? a.match.filter((m): m is string => typeof m === "string") : [],
      asset: typeof a.asset === "string" ? a.asset : null,
      requires: typeof a.requires === "string" ? a.requires : null,
    });
  }
  return out;
}

function cacheFile(): string {
  return path.join(app.getPath("userData"), "catalog.json");
}

/** Last downloaded catalog if there is one, else the copy shipped with the hub. */
export async function loadLocalCatalog(): Promise<CatalogApp[]> {
  for (const file of [cacheFile(), path.join(app.getAppPath(), "catalog.json")]) {
    try {
      return parseCatalog(await fs.readFile(file, "utf-8"));
    } catch {
      // try the next one
    }
  }
  return [];
}

/** Null when offline or the hosted catalog isn't usable; the caller keeps what it has. */
export async function fetchRemoteCatalog(): Promise<CatalogApp[] | null> {
  try {
    const res = await net.fetch(REMOTE_CATALOG, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) return null;
    const text = await res.text();
    const apps = parseCatalog(text);
    if (apps.length === 0) return null;
    await fs.writeFile(cacheFile(), text, "utf-8");
    return apps;
  } catch {
    return null;
  }
}

/**
 * github.com/<repo>/releases/latest redirects to .../releases/tag/<tag>. Reading
 * that avoids the REST API's 60 requests/hour per IP, which a school network
 * sharing one address would run out of.
 */
export function fetchLatestTag(repo: string): Promise<string | null> {
  return new Promise((resolve) => {
    // net.request rather than net.fetch: net.fetch leaves response.url empty and
    // rejects manual redirects, so the redirect target can't be read from it.
    const req = net.request({ url: releasePage(repo), method: "HEAD", redirect: "manual" });
    const timer = setTimeout(() => req.abort(), FETCH_TIMEOUT_MS);
    const finish = (tag: string | null) => {
      clearTimeout(timer);
      resolve(tag);
    };
    req.on("redirect", (_status, _method, redirectUrl) => {
      const m = /\/releases\/tag\/([^/?#]+)$/.exec(redirectUrl);
      req.abort();
      finish(m ? decodeURIComponent(m[1]) : null);
    });
    req.on("response", () => finish(null)); // no redirect: nothing released
    req.on("abort", () => finish(null));
    req.on("error", () => finish(null));
    req.end();
  });
}

export function releasePage(repo: string): string {
  return `https://github.com/${repo}/releases/latest`;
}

/** True when tag `a` is a newer version than `b` (both like "v1.2.3"). */
export function isNewerVersion(a: string, b: string): boolean {
  const parts = (v: string) => v.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  }
  return false;
}
