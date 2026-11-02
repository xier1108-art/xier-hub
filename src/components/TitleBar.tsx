import { api, isElectron } from "../lib/mockApi";

export function TitleBar() {
  return (
    <div className="titlebar">
      <div className="titlebar__brand">
        <div className="titlebar__logo" />
        <div className="titlebar__name">xier hub</div>
        <div className="titlebar__version">내 도구함{isElectron ? "" : " · 미리보기"}</div>
      </div>
      <div className="titlebar__controls">
        <button className="titlebar__btn" onClick={() => void api.windowMinimize()} aria-label="최소화">─</button>
        <button className="titlebar__btn" onClick={() => void api.windowMaximize()} aria-label="최대화">▢</button>
        <button className="titlebar__btn titlebar__btn--close" onClick={() => void api.windowClose()} aria-label="닫기">✕</button>
      </div>
    </div>
  );
}
