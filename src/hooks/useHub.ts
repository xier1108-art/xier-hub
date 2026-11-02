import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/mockApi";
import type { Settings, Tool, ToolPatch } from "../shared/types";

export function useHub() {
  const [tools, setTools] = useState<Tool[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [scanning, setScanning] = useState(false);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = useCallback((message: string, error = false) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, error });
    toastTimer.current = setTimeout(() => setToast(null), error ? 5000 : 2200);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void api.listTools().then((t) => !cancelled && setTools(t));
    void api.getSettings().then((s) => !cancelled && setSettings(s));
    const off = api.onToolsChanged(setTools);
    const offSettings = api.onSettingsChanged(setSettings);
    return () => {
      cancelled = true;
      off();
      offSettings();
    };
  }, []);

  const rescan = useCallback(async () => {
    setScanning(true);
    try {
      const next = await api.checkUpdates();
      setTools(next);
      const updates = next.filter((t) => t.release?.status === "update").length;
      say(updates ? `업데이트가 필요한 앱 ${updates}개` : "확인 완료 — 업데이트가 필요한 앱이 없습니다");
    } finally {
      setScanning(false);
    }
  }, [say]);

  const run = useCallback(
    async (tool: Tool) => {
      const result = await api.runTool(tool.id);
      if (result.ok) say(`${tool.name} 실행`);
      else say(`${tool.name}: ${result.error ?? "실행하지 못했습니다"}`, true);
    },
    [say]
  );

  const update = useCallback(async (id: string, patch: ToolPatch) => setTools(await api.updateTool(id, patch)), []);
  const openFolder = useCallback((id: string) => api.openFolder(id), []);
  const chooseTarget = useCallback(async (id: string) => setTools(await api.chooseTarget(id)), []);
  const resetTarget = useCallback(async (id: string) => setTools(await api.resetTarget(id)), []);
  const addRoot = useCallback(async () => setSettings(await api.addRoot()), []);
  const removeRoot = useCallback(async (root: string) => setSettings(await api.removeRoot(root)), []);
  const [guide, setGuide] = useState<string | null>(null); // id of the tool being downloaded
  const download = useCallback(async (tool: Tool) => {
    setTools(await api.openDownload(tool.id));
    setGuide(tool.id);
  }, []);
  const markLatest = useCallback(async (id: string) => setTools(await api.markLatest(id)), []);
  const openAppsDir = useCallback(() => api.openAppsDir(), []);
  const chooseAppsDir = useCallback(async () => setSettings(await api.chooseAppsDir()), []);
  const openHubRelease = useCallback(() => api.openHubRelease(), []);

  return {
    tools,
    settings,
    scanning,
    toast,
    rescan,
    run,
    update,
    openFolder,
    chooseTarget,
    resetTarget,
    addRoot,
    removeRoot,
    guide,
    setGuide,
    download,
    markLatest,
    openAppsDir,
    chooseAppsDir,
    openHubRelease,
  };
}

export type HubState = ReturnType<typeof useHub>;
