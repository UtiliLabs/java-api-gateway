import * as React from 'react';

/**
 * 비활성 버튼의 사유 묶음(모든 상세 조치 공통). 버튼 위에 마우스를 올리면 사유가 보이고(title),
 * 마우스 없이도 확인할 수 있게 한 줄 요약을 눌러 펼친다. 화면이 길어지지 않도록 기본은 접어 둔다.
 * @param items [버튼 이름, 사유] 목록. 비어 있으면 아무것도 그리지 않는다.
 */
export function BlockedHints({items}: {items: readonly (readonly [string, string])[]}) {
  if (!items.length) return null;
  return (
    <details className="action-hints">
      <summary>사용할 수 없는 버튼 {items.length}개 · 이유 보기</summary>
      <ul>
        {items.map(([label, reason]) => (
          <li key={label}>
            <b>{label}</b> {reason}
          </li>
        ))}
      </ul>
    </details>
  );
}
