import React from 'react';

/**
 * 한 메뉴 화면 안의 탭 줄. 탭 묶음은 앱 카탈로그(`screenTabs`)가 정해 tabs로 넘기고, 목록 화면(ScreenPage)과
 * 설정 변경·적용 화면이 같은 모양·동작으로 그린다(공통 UI는 라우팅 카탈로그를 직접 읽지 않는다).
 * - available: 이 설치(기능 모듈)·사용자(조회 권한)가 쓸 수 있는 탭인가. 꺼진 탭은 그리지 않는다.
 * - 남은 탭이 하나뿐이면 탭 줄 자체를 그리지 않는다(예: 게이트웨이 전용 설치의 거래 등록 관리).
 */
export function ScreenTabs(props: {
  current: string;
  /** [화면 ID, 탭 이름] 목록(없으면 탭 줄 없음). */
  tabs?: readonly (readonly [string, string])[];
  route: (id: string) => void;
  available?: (id: string) => boolean;
  /** 탭 옆 대기 건수(예: 적용 대기 4). 0·미확인은 숨김. */
  counts?: Readonly<Record<string, number | undefined>>;
}) {
  const tabs = (props.tabs ?? []).filter(([id]) => props.available?.(id) ?? true);
  if (tabs.length < 2) return null;
  return (
    <div className="tabs" role="tablist" aria-label="업무 구분">
      {tabs.map(([id, label]) => (
        <button
          key={id}
          className={id === props.current ? 'selected' : ''}
          role="tab"
          aria-selected={id === props.current}
          onClick={() => props.route(id)}
          onKeyDown={e => {
            // WAI-ARIA 탭 관례: ←·→로 옆 탭에 포커스를 옮기고 Enter·Space로 연다.
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            const all = [...(e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])];
            const at = all.indexOf(e.currentTarget);
            all[(at + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length]?.focus();
            e.preventDefault();
          }}
        >
          {label}
          {!!props.counts?.[id] && <b className="tab-count" aria-label={`${props.counts[id]}건`}>{props.counts[id]}</b>}
        </button>
      ))}
    </div>
  );
}
