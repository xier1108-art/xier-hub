import { useEffect, useRef, useState } from "react";
import type { Tool } from "../shared/types";
import type { HubState } from "../hooks/useHub";
import { formatDate, formatRelative } from "../lib/format";

function Initial({ name }: { name: string }) {
  const ch = name.replace(/[^가-힣A-Za-z0-9]/g, "").slice(0, 1).toUpperCase() || "?";
  return <div className="tool__initial">{ch}</div>;
}

function relativeTarget(tool: Tool): string {
  const prefix = tool.projectDir.replace(/[\\/]+$/, "") + "\\";
  return tool.target.toLowerCase().startsWith(prefix.toLowerCase()) ? tool.target.slice(prefix.length) : tool.target;
}

function ToolMenu({ tool, hub, onEdit, onClose }: { tool: Tool; hub: HubState; onEdit: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      // The anchor also holds the ⋯ toggle button, which handles its own click.
      const anchor = ref.current?.parentElement;
      if (anchor && !anchor.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [onClose]);

  const item = (label: string, fn: () => void) => (
    <button
      className="menu__item"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
        fn();
      }}
    >
      {label}
    </button>
  );

  return (
    <div className="menu" ref={ref} onClick={(e) => e.stopPropagation()}>
      <div className="menu__path" title={tool.target}>{relativeTarget(tool)}</div>
      {item("이름·설명 편집", onEdit)}
      {item("실행 파일 변경…", () => void hub.chooseTarget(tool.id))}
      {tool.targetOverridden && item("자동 감지로 되돌리기", () => void hub.resetTarget(tool.id))}
      {item("숨기기", () => void hub.update(tool.id, { hidden: true }))}
    </div>
  );
}

function EditForm({ tool, hub, onDone }: { tool: Tool; hub: HubState; onDone: () => void }) {
  const [name, setName] = useState(tool.name);
  const [description, setDescription] = useState(tool.description);
  const save = async () => {
    await hub.update(tool.id, { name: name.trim(), description: description.trim() });
    onDone();
  };
  return (
    <div className="tool__edit" onClick={(e) => e.stopPropagation()}>
      <input
        className="field"
        value={name}
        autoFocus
        placeholder={tool.folderName}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && void save()}
      />
      <textarea
        className="field"
        rows={2}
        value={description}
        placeholder="설명 (비워두면 README에서 가져옴)"
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className="tool__edit-actions">
        <button className="btn btn--ghost" onClick={onDone}>취소</button>
        <button className="btn btn--primary" onClick={() => void save()}>저장</button>
      </div>
    </div>
  );
}

function ReleaseLine({ tool, hub }: { tool: Tool; hub: HubState }) {
  const rel = tool.release;
  if (!rel) return null;
  return (
    <div className="tool__release">
      {rel.status === "update" && (
        <span className="badge badge--update">
          업데이트 필요! {rel.installedTag} → {rel.latestTag}
        </span>
      )}
      {rel.status === "latest" && <span className="badge badge--ok">최신 {rel.installedTag}</span>}
      {rel.status === "not-installed" && rel.latestTag && <span className="badge badge--muted">최신 {rel.latestTag}</span>}
      {rel.status === "unknown" && rel.latestTag && (
        <>
          <span className="badge badge--muted">최신 {rel.latestTag} · 내 버전 모름</span>
          <button
            className="link"
            title="지금 가진 파일이 최신 버전이면 눌러주세요"
            onClick={(e) => {
              e.stopPropagation();
              void hub.markLatest(tool.id);
            }}
          >
            최신으로 표시
          </button>
        </>
      )}
      {rel.zipPending && <span className="badge">압축을 풀어주세요</span>}
      {rel.requires && <span className="tool__requires">{rel.requires}</span>}
    </div>
  );
}

export function ToolCard({ tool, hub }: { tool: Tool; hub: HubState }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const rel = tool.release;
  const needsDownload = !tool.installed || rel?.status === "update";

  if (!tool.installed) {
    return (
      <div className="tool tool--available" onClick={() => void hub.download(tool)} title={`${tool.name} 받기`}>
        <div className="tool__head">
          <Initial name={tool.name} />
          <div className="tool__titles">
            <div className="tool__name">{tool.name}</div>
          </div>
        </div>
        <div className="tool__desc">{tool.description}</div>
        <ReleaseLine tool={tool} hub={hub} />
        <div className="tool__actions">
          <button className="btn btn--primary">다운로드 페이지 열기</button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`tool ${editing ? "tool--editing" : ""}`}
      onClick={() => !editing && void hub.run(tool)}
      title={editing ? undefined : `${tool.name} 실행`}
    >
      <div className="tool__head">
        {tool.iconDataUrl ? <img className="tool__icon" src={tool.iconDataUrl} alt="" /> : <Initial name={tool.name} />}
        <div className="tool__titles">
          <div className="tool__name">{tool.name}</div>
          <div className="tool__folder">{tool.folderName}</div>
        </div>
        <button
          className={`tool__star ${tool.favorite ? "tool__star--on" : ""}`}
          aria-label={tool.favorite ? "즐겨찾기 해제" : "즐겨찾기"}
          title={tool.favorite ? "즐겨찾기 해제" : "즐겨찾기"}
          onClick={(e) => {
            e.stopPropagation();
            void hub.update(tool.id, { favorite: !tool.favorite });
          }}
        >
          {tool.favorite ? "★" : "☆"}
        </button>
      </div>

      {editing ? (
        <EditForm tool={tool} hub={hub} onDone={() => setEditing(false)} />
      ) : (
        <>
          <div className="tool__desc">{tool.description || <span className="tool__desc--empty">설명 없음</span>}</div>

          <ReleaseLine tool={tool} hub={hub} />

          <div className="tool__meta">
            {tool.release ? null : tool.kind === "bat" ? (
              <span>배치 파일로 실행</span>
            ) : (
              tool.builtAt && <span title={formatDate(tool.builtAt)}>빌드 {formatRelative(tool.builtAt)}</span>
            )}
            {tool.sourceChangedAt && (
              <span className="badge" title={`소스 수정: ${formatDate(tool.sourceChangedAt)}`}>
                빌드 후 소스 수정됨
              </span>
            )}
          </div>

          <div className="tool__actions">
            <button
              className="btn btn--primary"
              onClick={(e) => {
                e.stopPropagation();
                void hub.run(tool);
              }}
            >
              실행
            </button>
            {needsDownload && (
              <button
                className="btn btn--ghost btn--update"
                onClick={(e) => {
                  e.stopPropagation();
                  void hub.download(tool);
                }}
              >
                새 버전 받기
              </button>
            )}
            <button
              className="btn btn--ghost"
              onClick={(e) => {
                e.stopPropagation();
                void hub.openFolder(tool.id);
              }}
            >
              폴더
            </button>
            <div className="tool__menu-anchor">
              <button
                className="btn btn--ghost btn--icon"
                aria-label="더보기"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((v) => !v);
                }}
              >
                ⋯
              </button>
              {menuOpen && (
                <ToolMenu tool={tool} hub={hub} onEdit={() => setEditing(true)} onClose={() => setMenuOpen(false)} />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
