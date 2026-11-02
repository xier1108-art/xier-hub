import { useEffect } from "react";
import type { HubState } from "../hooks/useHub";

/** Shown after the release page opens: which file to get and where to put it. */
export function DownloadGuide({ hub }: { hub: HubState }) {
  const tool = (hub.tools ?? []).find((t) => t.id === hub.guide);
  const close = () => hub.setGuide(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hub.setGuide(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hub]);

  if (!tool?.release) return null;
  const rel = tool.release;

  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal__head">
          <div className="modal__title">{tool.name} 받기</div>
          <button className="btn btn--ghost btn--icon" onClick={close} aria-label="닫기">✕</button>
        </div>

        <ol className="guide__steps">
          <li>
            방금 열린 브라우저 페이지에서{" "}
            {rel.asset ? <b>{rel.asset}</b> : "실행 파일"} 을 받으세요.
            {rel.latestTag && ` (${rel.latestTag})`}
          </li>
          <li>zip 파일이면 압축을 풀어주세요.</li>
          <li>
            받은 파일을 이 앱의 폴더로 옮기세요. 새 버전이면 예전 파일을 덮어쓰면 됩니다.
            <code className="guide__path">{rel.appDir}</code>
          </li>
          <li>xier hub로 돌아오면 자동으로 알아봅니다.</li>
        </ol>

        {rel.requires && <div className="modal__hint" style={{ marginTop: 12 }}>필요한 것: {rel.requires}</div>}

        <div className="guide__actions">
          <button className="btn btn--primary" onClick={() => void hub.openFolder(tool.id)}>앱 폴더 열기</button>
          <button className="btn btn--ghost" onClick={close}>닫기</button>
        </div>
      </div>
    </div>
  );
}
