import * as React from 'react';
import {createPortal} from 'react-dom';
import {CurrentRecordContext} from './record-links';

/** 머리말 오른쪽 버튼 자리(화면 본문 안의 부품이 자기 버튼을 머리말에 올릴 때 쓴다). */
const HeaderSlotContext = React.createContext<HTMLElement | null>(null);

/**
 * 본문 내용(예: 연간 달력의 날짜·연도 확정 버튼)에서 같은 화면의 업무 조치를 여는 통로(04 U99).
 * 업무 조치 부품이 등록하며, 권한이 없는 조치는 hidden, 상태 때문에 못 쓰면 사유 문자열, 쓸 수 있으면 ''를 준다.
 * start는 업무 조치의 같은 입력 흐름(사유·본인 확인·확인창)을 preset 값으로 연다. 서버가 실행 직전에 다시 판정한다.
 */
export interface ActionBridge {
  readonly state: (actionId: string) => 'hidden' | string;
  readonly start: (actionId: string, preset?: Readonly<Record<string, string>>) => void;
  /** 조치의 표시 이름(버튼 글자). */
  readonly label: (actionId: string) => string;
}
export const ActionBridgeContext = React.createContext<{bridge: ActionBridge | null; set: (b: ActionBridge | null) => void}>({bridge: null, set: () => undefined});

/**
 * 상세·등록·수정 화면의 공통 틀(모든 메뉴): 머리말(제목 | 버튼) → 본문(섹션들).
 * 등록·수정의 실행 버튼([취소]·[검증]·[저장] 등, footer)도 머리말 오른쪽 끝에 두고 아래 버튼 줄은 두지 않는다(04 U95).
 * 머리말은 스크롤해도 위에 고정되므로 긴 양식에서도 [저장]이 늘 보인다.
 * 제목은 상세면 '이름 · ID', 등록이면 '거래 등록'처럼 대상 + 동작이다. 메뉴 이름·부제·설명 줄은 두지 않는다.
 * 버튼 순서는 [목록으로] [복사등록] [수정]으로 모든 화면이 같다. 권한·동작은 호출한 업무가 소유한다.
 */
export function RecordFrame({
  title,
  label,
  recordId = '',
  actions,
  footer,
  headingRef,
  children
}: {
  /** 생략하면 머리말 없는 틀(탭 안의 작업 화면)이 된다. */
  title?: React.ReactNode;
  /** 화면 낭독기용 화면 이름. */
  label: string;
  /** 지금 열린 항목의 ID. 본문에서 이 ID는 링크로 만들지 않는다. */
  recordId?: string;
  /** 머리말 왼쪽부터의 버튼([목록으로]·[취소] 등). 본문 부품의 버튼은 그 뒤에 이어진다. */
  actions?: React.ReactNode;
  /** 등록·수정의 실행 버튼. 머리말 버튼 뒤(오른쪽 끝)에 그린다. 주 버튼은 맨 끝에 둔다. 제목이 없어도 실행 버튼이 있으면 머리말을 만든다. */
  footer?: React.ReactNode;
  headingRef?: (node: HTMLHeadingElement | null) => void;
  children: React.ReactNode;
}) {
  const [slot, setSlot] = React.useState<HTMLElement | null>(null);
  const [bridge, setBridge] = React.useState<ActionBridge | null>(null);
  const bridgeValue = React.useMemo(() => ({bridge, set: setBridge}), [bridge]);
  return (
    <section className="panel record-page" aria-label={label}>
      {(title || footer) && (
        <header className="record-head">
          {title && (
            <h2 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>
              {title}
            </h2>
          )}
          <div className="record-head-actions">
            {actions}
            <span className="record-head-slot" ref={setSlot} />
            {footer}
          </div>
        </header>
      )}
      <HeaderSlotContext.Provider value={slot}>
        <ActionBridgeContext.Provider value={bridgeValue}>
          <CurrentRecordContext.Provider value={recordId}>
            <div className="record-body">{children}</div>
          </CurrentRecordContext.Provider>
        </ActionBridgeContext.Provider>
      </HeaderSlotContext.Provider>
    </section>
  );
}

/** 본문 안의 부품이 머리말 오른쪽에 버튼을 올린다(예: 업무 조치 부품의 [복사등록]·[수정]). 틀 밖에서는 그 자리에 그대로 그린다. */
export function HeaderActions({children}: {children: React.ReactNode}) {
  const slot = React.useContext(HeaderSlotContext);
  return slot ? createPortal(children, slot) : null;
}
