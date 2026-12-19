import * as React from 'react';

/** 업무 목록의 제목·설명·조작 영역. 버튼 조건은 각 업무가 결정한다. */
export function SectionToolbar({
  title,
  description,
  actions
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  // 보일 것이 없으면 그리지 않는다: 빈 줄이 남으면 제목과 첫 패널 사이 간격만 벌어진다(04 U60 간격 결함).
  const hasActions = actions != null && actions !== false && !(Array.isArray(actions) && actions.every(a => a == null || a === false));
  if (title == null && description == null && !hasActions) return null;
  return (
    <div className="section-toolbar">
      {(title != null || description != null) && (
        <div>
          {title != null && <h3>{title}</h3>}
          {description != null && <p>{description}</p>}
        </div>
      )}
      <div className="toolbar-actions">{actions}</div>
    </div>
  );
}
