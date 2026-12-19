import * as React from 'react';

interface Props {
  eyebrow: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  headingRef?: (node: HTMLHeadingElement | null) => void;
}

/** 모든 독립 상세·편집 화면의 공통 머리말. 업무별 제목·버튼·권한은 호출자가 소유한다. */
export function RecordHeader({eyebrow, title, description, actions, headingRef}: Props) {
  return (
    <header className="record-head">
      <div className="record-title">
        <div className="eyebrow blue">{eyebrow}</div>
        <h2 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>
          {title}
        </h2>
        {description != null && <p>{description}</p>}
      </div>
      {actions}
    </header>
  );
}
