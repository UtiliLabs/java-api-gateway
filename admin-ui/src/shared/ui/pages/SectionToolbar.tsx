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
