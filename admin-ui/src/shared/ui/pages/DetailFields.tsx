import * as React from 'react';
import {CodeBookContext, codeLabel} from '../../codes/code-book';
import {displayTimestamp} from '../timestamp-display';
import {stateTone} from '../display-labels';
import type {DetailRef, DetailStatus} from './detail-view';
import {LinkedText, RefText} from './record-links';

/** 항목 값: 상세 읽기 모델의 값(DetailValue) 또는 화면이 직접 만든 요소. */
export type FieldValue = string | DetailStatus | readonly DetailStatus[] | DetailRef | React.ReactElement | null | undefined;
interface Props {
  /** [항목 이름, 값] 목록. 비어 있으면 아무것도 그리지 않는다(빈 상자를 만들지 않는다). */
  fields: readonly (readonly [string, FieldValue])[];
}

/** 화면 폭 절반 칸에 한 줄로 들어가는 값 길이(한글 기준 글자 수). 넘으면 그 항목은 한 줄 전체를 쓴다. */
const HALF = 28;
/** 글자 폭: 한글·전각 1, 영문·숫자·기호 0.55. */
const widthOf = (v: string) => [...v].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0);
const isStatus = (v: FieldValue): v is DetailStatus => !!v && typeof v === 'object' && 'status' in v;
const isRef = (v: FieldValue): v is DetailRef => !!v && typeof v === 'object' && 'route' in v && 'text' in v;

/** 상태 칩. 표·항목이 같은 모양을 쓴다. 색은 원래 값으로 정하고 글자는 운영자가 바꾼 표시 이름을 먼저 쓴다. */
export function StatusChip({status, tone, group, plain}: DetailStatus) {
  const label = codeLabel(React.useContext(CodeBookContext), group, status);
  return plain ? <>{label}</> : <span className={'status ' + (tone || stateTone(status))}>{label}</span>;
}

/**
 * 두 칸 배치에서 한 줄 전체를 쓸 항목을 정한다. 긴 값은 한 줄을 다 쓰고, 그 때문에 옆자리가 비는 항목도 한 줄로 넓혀
 * 표에 빈 칸이 생기지 않게 한다. 항목 순서는 바꾸지 않는다.
 */
export function wideFields(values: readonly FieldValue[]): boolean[] {
  const wide = values.map(v => {
    const text = typeof v === 'string' ? v : isRef(v) ? v.text : Array.isArray(v) ? v.map((x: DetailStatus) => x.status + '      ').join('') : isStatus(v) ? v.status : '';
    return text.includes('\n') || widthOf(text) > HALF;
  });
  let left = -1;
  for (let i = 0; i < wide.length; i++) {
    if (wide[i]) {
      if (left >= 0) wide[left] = true;
      left = -1;
    } else left = left >= 0 ? -1 : i;
  }
  if (left >= 0) wide[left] = true;
  return wide;
}

/**
 * 읽기 전용 항목 표(모든 상세 화면 공통): '항목 이름 | 값'을 한 줄로 두고 한 줄에 두 항목씩 배치한다.
 * 등록 ID로 시작하는 값은 그 상세를 여는 링크가 된다. 민감정보 마스킹과 항목 선택은 호출한 업무가 끝낸 뒤 넘긴다.
 */
export function DetailFields({fields}: Props) {
  if (!fields.length) return null;
  const wide = wideFields(fields.map(([, v]) => v));
  return (
    <dl className="details">
      {fields.map(([label, value], n) => (
        <div key={n + label} className={wide[n] ? 'wide' : undefined}>
          <dt>{label}</dt>
          <dd>{show(value, label)}</dd>
        </div>
      ))}
    </dl>
  );
}
function show(value: FieldValue, label: string): React.ReactNode {
  if (value == null || value === '') return '—';
  if (typeof value === 'string') return <LinkedText text={displayTimestamp(value, label)} />;
  if (Array.isArray(value)) return <span className="chips">{value.map((x: DetailStatus) => <StatusChip key={x.status} {...x} />)}</span>;
  if (isStatus(value)) return <StatusChip {...value} />;
  if (isRef(value)) return <RefText value={value} />;
  return value as React.ReactElement;
}
