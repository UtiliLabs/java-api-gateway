import * as React from 'react';
import {recordOfId} from '../../config/id-standards';
import type {DetailRef} from './detail-view';

/** 이동 대상을 받아 여는 함수를 돌려준다. 메뉴 조회 권한이 없거나 꺼진 기능이면 undefined(글자로만 보인다, 04 U88). */
export type RecordLinker = (to: Pick<DetailRef, 'route' | 'openId' | 'conditions'>) => (() => void) | undefined;
/** 앱 셸이 제공하는 공통 이동 규칙. 없으면(단독 렌더링) 링크를 만들지 않는다. */
export const RecordLinkContext = React.createContext<RecordLinker | null>(null);
/** 지금 열려 있는 항목의 ID. 자기 자신으로 가는 링크는 만들지 않는다. */
export const CurrentRecordContext = React.createContext('');

/** 등록 ID 모양의 글자(영문 유형 코드-…-번호). 실제 대상 메뉴는 id-standards가 정한다. */
const ID = /[A-Z]{3}-[A-Z0-9][A-Z0-9_-]*\d/y;

/**
 * 등록 ID를 눌러 그 상세를 여는 공통 글자(모든 상세 화면). 화면마다 '연관 조회' 줄을 따로 두지 않고, 이미 보이는 ID가 링크가 된다.
 * 링크로 만드는 자리: 값의 맨 앞, 화살표(→) 바로 뒤, 여는 괄호 바로 뒤, 쉼표로 나열된 값. 문장 중간의 ID는 글자로 둔다(파란 글자가 흩어지지 않게).
 * 괄호 안 나열('3대 (JAG-01, JAG-02)')도 첫 값부터 링크가 되어 같은 목록의 ID가 모두 같은 모양으로 보인다.
 */
export function LinkedText({text}: {text: string}) {
  const link = React.useContext(RecordLinkContext);
  const self = React.useContext(CurrentRecordContext);
  if (!link || !text) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let from = 0;
  for (const at of anchors(text)) {
    ID.lastIndex = at;
    const id = ID.exec(text)?.[0];
    const target = id ? recordOfId(id) : null;
    const open = target && target.openId !== self ? link(target) : undefined;
    if (!id || !open) continue;
    if (at > from) parts.push(text.slice(from, at));
    parts.push(
      <button key={at} type="button" className="text-link" onClick={open}>
        {id}
      </button>
    );
    from = at + id.length;
  }
  return parts.length ? (
    <span className="linked-text">
      {parts}
      {text.slice(from)}
    </span>
  ) : (
    <>{text}</>
  );
}
/** 링크를 걸 수 있는 자리(맨 앞, '→ ' 뒤, '(' 뒤, ', ' 뒤)의 글자 위치. */
function anchors(text: string): number[] {
  const at = [0];
  for (const m of text.matchAll(/(?:→ |, |\()/g)) at.push(m.index + m[0].length);
  return at;
}

/** 지정한 화면을 여는 글자. 권한이 없으면 글자로만 남는다. */
export function RefText({value}: {value: DetailRef}) {
  const open = React.useContext(RecordLinkContext)?.(value);
  return open ? (
    <button type="button" className="text-link" onClick={open}>
      {value.text}
    </button>
  ) : (
    <>{value.text}</>
  );
}
