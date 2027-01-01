import * as React from 'react';

/**
 * 상세·등록 화면의 섹션(모든 메뉴 공통). 제목 한 줄(앞에 작은 브랜드색 네모 표식 하나, CSS)과 내용으로 이루어지며, 색 띠·바깥 상자를 두지 않는다.
 * 내용은 항목 표(DetailFields)·목록 표(DetailTable)·조치 표(ActionTable)처럼 스스로 테두리를 가진 묶음 하나씩을 세로로 쌓는다.
 * 묶음 안에 또 다른 섹션이나 상자를 넣지 않는다(상자는 한 겹).
 */
export function Section({
  title,
  caption,
  action,
  alert,
  children
}: {
  title: string;
  /** 제목 옆 짧은 보조 설명(건수·기준 시각). 사용법 설명은 화면 도움말에 둔다. */
  caption?: React.ReactNode;
  /** 이 섹션에만 해당하는 버튼(제목 줄 오른쪽). 화면 전체 조치는 '업무 조치' 섹션에 둔다. */
  action?: React.ReactNode;
  /** 먼저 읽어야 하는 섹션(원인 분석 등). 제목 글자색으로만 구분한다. */
  alert?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section className={'detail-section' + (alert ? ' alert' : '')} aria-label={title}>
      <div className="section-title">
        <h3>{title}</h3>
        {caption && <small>{caption}</small>}
        {action && <div className="section-title-actions">{action}</div>}
      </div>
      {children}
    </section>
  );
}
