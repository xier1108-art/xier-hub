import { useEffect } from "react";
import type { HubState } from "../hooks/useHub";

export function SettingsModal({ hub, onClose }: { hub: HubState; onClose: () => void }) {
  const hidden = (hub.tools ?? []).filter((t) => t.hidden);
  const roots = hub.settings?.roots ?? [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal__head">
          <div className="modal__title">설정</div>
          <button className="btn btn--ghost btn--icon" onClick={onClose} aria-label="닫기">✕</button>
        </div>

        <section className="modal__section">
          <div className="modal__label">앱 폴더</div>
          <div className="modal__hint">받은 앱을 넣어두는 폴더입니다. 앱마다 이 안에 폴더가 하나씩 생깁니다.</div>
          <div className="modal__row">
            <span className="mono">{hub.settings?.appsDir}</span>
            <button className="btn btn--ghost" onClick={() => void hub.openAppsDir()}>열기</button>
            <button className="btn btn--ghost" onClick={() => void hub.chooseAppsDir()}>변경</button>
          </div>
        </section>

        <section className="modal__section">
          <div className="modal__label">내 프로젝트 폴더 (선택)</div>
          <div className="modal__hint">
            직접 만든 프로그램이 있다면 폴더를 추가하세요. 각 프로젝트의 <code>dist</code> 폴더 exe나 <code>실행.bat</code>을 찾아 함께 보여줍니다.
          </div>
          {roots.map((root) => (
            <div className="modal__row" key={root}>
              <span className="mono">{root}</span>
              <button className="btn btn--ghost" onClick={() => void hub.removeRoot(root)}>제거</button>
            </div>
          ))}
          <button className="btn btn--ghost" onClick={() => void hub.addRoot()}>+ 폴더 추가</button>
        </section>

        <section className="modal__section">
          <div className="modal__label">숨긴 도구 {hidden.length > 0 && `(${hidden.length})`}</div>
          {hidden.length === 0 && <div className="modal__empty">숨긴 도구가 없습니다</div>}
          {hidden.map((t) => (
            <div className="modal__row" key={t.id}>
              <span>{t.name}</span>
              <button className="btn btn--ghost" onClick={() => void hub.update(t.id, { hidden: false })}>다시 표시</button>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
