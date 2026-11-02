import type { HubApi, Settings, Tool } from "../shared/types";

// Browser-only stand-in for window.hubAPI so the renderer can be previewed
// with plain `vite` without Electron's IPC bridge. Never used inside the
// real Electron shell (the preload always wins).
function createMockApi(): HubApi {
  const root = "G:\\바탕화면\\PROJECT";
  const day = 24 * 60 * 60 * 1000;
  const ago = (days: number) => new Date(Date.now() - days * day).toISOString();

  const seed: [string, string, string, string, number, boolean][] = [
    ["hwptopdf", "HWP → PDF 변환기", "아래아한글(HWP/HWPX)을 PDF로 일괄 변환하는 Windows용 데스크톱 프로그램입니다.", "dist\\HWPtoPDF.exe", 12, false],
    ["exceltopdf", "엑셀 일괄 PDF 변환기", "엑셀 및 CSV 파일을 드래그앤드롭으로 추가해 한 번에 PDF로 변환합니다.", "dist\\ExcelToPDF\\ExcelToPDF.exe", 113, false],
    ["엑셀압축", "엑셀 압축기 (xlcompact)", "xlsx 파일에서 서식·이미지·피벗캐시 등 불필요한 데이터를 지워 용량을 줄이는 도구입니다.", "dist\\xlcompact.exe", 1, true],
    ["할일정리", "할일 정리", "★할일★ 폴더를 노션처럼 그룹별 목록으로 보여주는 창 프로그램.", "dist\\할일정리\\할일정리.exe", 5, false],
    ["사진압축", "사진 압축기", "PNG, JPG, WebP, HEIC 등 각종 이미지 파일을 간편하게 압축합니다.", "dist\\사진압축기\\사진압축기.exe", 161, false],
    ["조달청 데이터", "조달청 데이터", "", "실행.bat", 0, false],
  ];

  let tools: Tool[] = seed.map(([folder, name, description, rel, builtDaysAgo, stale]) => ({
    id: `${root}\\${folder}`.toLowerCase(),
    projectDir: `${root}\\${folder}`,
    folderName: folder,
    name,
    description,
    target: `${root}\\${folder}\\${rel}`,
    kind: rel.endsWith(".bat") ? "bat" : "exe",
    targetOverridden: false,
    iconDataUrl: null,
    builtAt: builtDaysAgo ? ago(builtDaysAgo) : null,
    sourceChangedAt: stale ? ago(0) : null,
    favorite: folder === "hwptopdf",
    hidden: false,
    lastRunAt: folder === "할일정리" ? ago(0.1) : null,
    installed: true,
    release: null,
  }));
  const settings: Settings = { roots: [root], appsDir: root, hubVersion: "1.1.0", hubLatest: null, hubUpdateAvailable: false };
  const listeners = new Set<(t: Tool[]) => void>();
  const emit = () => listeners.forEach((cb) => cb(tools));

  return {
    async listTools() {
      return tools;
    },
    async rescan() {
      return tools;
    },
    async runTool(id) {
      tools = tools.map((t) => (t.id === id ? { ...t, lastRunAt: new Date().toISOString() } : t));
      emit();
      return { ok: true };
    },
    async openFolder() {},
    async chooseTarget() {
      return tools;
    },
    async resetTarget() {
      return tools;
    },
    async updateTool(id, patch) {
      tools = tools.map((t) => (t.id === id ? { ...t, ...patch } : t));
      emit();
      return tools;
    },
    async getSettings() {
      return settings;
    },
    async addRoot() {
      return settings;
    },
    async removeRoot() {
      return settings;
    },
    async checkUpdates() {
      return tools;
    },
    async openDownload() {
      return tools;
    },
    async markLatest() {
      return tools;
    },
    async openAppsDir() {},
    async chooseAppsDir() {
      return settings;
    },
    async openHubRelease() {},
    async windowMinimize() {},
    async windowMaximize() {},
    async windowClose() {},
    onSettingsChanged() {
      return () => {};
    },
    onToolsChanged(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
}

export const api: HubApi = window.hubAPI ?? createMockApi();
export const isElectron = Boolean(window.hubAPI);
