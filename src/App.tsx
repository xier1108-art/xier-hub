import { useEffect, useMemo, useRef, useState } from "react";
import { useHub } from "./hooks/useHub";
import { TitleBar } from "./components/TitleBar";
import { ToolCard } from "./components/ToolCard";
import { SettingsModal } from "./components/SettingsModal";
import { Toast } from "./components/Toast";
import { DownloadGuide } from "./components/DownloadGuide";
import { matchesQuery } from "./lib/format";
import type { Tool } from "./shared/types";

const byName = (a: Tool, b: Tool) => a.name.localeCompare(b.name, "ko");
const byRecent = (a: Tool, b: Tool) => (b.lastRunAt ?? "").localeCompare(a.lastRunAt ?? "") || byName(a, b);

export default function App() {
  const hub = useHub();
  const [query, setQuery] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => (hub.tools ?? []).filter((t) => !t.hidden), [hub.tools]);
  const hiddenCount = (hub.tools ?? []).length - visible.length;

  const { updates, favorites, others, available, results } = useMemo(() => {
    const q = query.trim();
    if (q) {
      const results = visible
        .filter((t) => matchesQuery(`${t.name} ${t.folderName} ${t.description}`, q))
        .sort((a, b) => Number(b.favorite) - Number(a.favorite) || byRecent(a, b));
      return { updates: [], favorites: [], others: [], available: [], results };
    }
    const installed = visible.filter((t) => t.installed);
    const needsUpdate = (t: Tool) => t.release?.status === "update";
    return {
      updates: installed.filter(needsUpdate).sort(byName),
      favorites: installed.filter((t) => t.favorite && !needsUpdate(t)).sort(byName),
      others: installed.filter((t) => !t.favorite && !needsUpdate(t)).sort(byRecent),
      available: visible.filter((t) => !t.installed).sort(byName),
      results: null,
    };
  }, [visible, query]);

  // Typing anywhere jumps into the search box (launcher-style).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (settingsOpen || e.ctrlKey || e.altKey || e.metaKey) return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key.length === 1) searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settingsOpen]);

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const first = results?.[0];
    if (e.key === "Enter" && first) void (first.installed ? hub.run(first) : hub.download(first));
    if (e.key === "Escape") setQuery("");
  };

  const grid = (list: Tool[]) => (
    <div className="grid">
      {list.map((t) => (
        <ToolCard key={t.id} tool={t} hub={hub} />
      ))}
    </div>
  );

  let body: React.ReactNode;
  if (hub.tools === null) {
    body = <div className="empty">도구를 찾는 중…</div>;
  } else if (visible.length === 0) {
    body = (
      <div className="empty">
        <div className="empty__title">표시할 앱이 없습니다</div>
        <div>인터넷 연결을 확인한 뒤 "업데이트 확인"을 눌러보세요.</div>
      </div>
    );
  } else if (results) {
    body = results.length ? (
      <>
        <div className="section-label">검색 결과 · Enter로 첫 번째 실행</div>
        {grid(results)}
      </>
    ) : (
      <div className="empty">"{query}"에 맞는 도구가 없습니다</div>
    );
  } else {
    body = (
      <>
        {updates.length > 0 && (
          <>
            <div className="section-label section-label--update">업데이트 필요</div>
            {grid(updates)}
          </>
        )}
        {favorites.length > 0 && (
          <>
            <div className="section-label">즐겨찾기</div>
            {grid(favorites)}
          </>
        )}
        {others.length > 0 && (
          <>
            <div className="section-label">내 앱 · 최근 사용순</div>
            {grid(others)}
          </>
        )}
        {available.length > 0 && (
          <>
            <div className="section-label">받을 수 있는 앱</div>
            {grid(available)}
          </>
        )}
      </>
    );
  }

  return (
    <div className="hub">
      <TitleBar />

      <div className="toolbar">
        <div className="search">
          <span className="search__icon">⌕</span>
          <input
            ref={searchRef}
            className="search__input"
            placeholder="앱 검색 — Enter로 바로 실행"
            value={query}
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onSearchKey}
          />
        </div>
        <button className="btn btn--ghost" onClick={() => void hub.rescan()} disabled={hub.scanning}>
          {hub.scanning ? "확인 중…" : "업데이트 확인"}
        </button>
        <button className="btn btn--ghost" onClick={() => setSettingsOpen(true)}>설정</button>
      </div>

      {hub.settings?.hubUpdateAvailable && (
        <button className="hub-update" onClick={() => void hub.openHubRelease()}>
          xier hub 새 버전 {hub.settings.hubLatest} 이 나왔습니다 — 눌러서 받기
        </button>
      )}

      <div className="content">{body}</div>

      <div className="statusbar">
        <span>
          앱 {visible.filter((t) => t.installed).length}개{hiddenCount > 0 && ` · 숨김 ${hiddenCount}개`}
        </span>
        <button className="link mono" title="앱 폴더 열기" onClick={() => void hub.openAppsDir()}>
          {hub.settings?.appsDir}
        </button>
      </div>

      {settingsOpen && <SettingsModal hub={hub} onClose={() => setSettingsOpen(false)} />}
      {hub.guide && <DownloadGuide hub={hub} />}
      <Toast toast={hub.toast} />
    </div>
  );
}
