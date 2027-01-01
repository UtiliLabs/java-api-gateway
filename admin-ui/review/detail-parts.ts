/**
 * 상세 읽기 모델을 만드는 공통 부품(검토 대역, 운영 번들 제외).
 * - specSections: 등록 양식 명세(record-specs)의 항목을 같은 이름·같은 묶음·같은 순서의 상세 섹션으로 만든다. 등록·수정·상세·변경 비교가
 *   명세 하나를 쓰므로 같은 값이 화면마다 다른 이름으로 보이지 않는다.
 * - 표본 값 함수(pick·num·hex): 같은 ID면 언제나 같은 값이 나온다. 화면을 다시 열어도 값이 바뀌지 않는다.
 * 화면 배치·표시 항목 검수용이며 실제 서버 값·보안 판단이 아니다. 비밀·토큰·개인키 원문은 만들지 않는다.
 */
import type {DetailField, DetailSection, DetailValue} from '../src/shared/ui/pages/detail-view';
import {visibleFields, type FieldSpec, type Values} from '../src/shared/ui/forms/record-spec';
import {recordSpecs} from '../src/app/router/record-specs';
import {tradeScope} from './api-references';

export type Row = readonly string[];
/** 화면 ID별 목록 행(서버가 준 목록의 대역). */
export type Rows = Readonly<Record<string, readonly Row[]>>;
/** 등록 화면이 쓰는 현재 운영 값(목록 열에 없는 값 포함). 등록 양식이 없는 메뉴는 null. */
export type ValueReader = (screen: string, id: string) => Values | null;

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
export const pick = <T,>(s: string, list: readonly T[]) => list[hash(s) % list.length];
export const num = (s: string, min: number, max: number) => min + (hash(s) % (max - min + 1));
export const fmt = (n: number) => n.toLocaleString('ko-KR');
/** 콜론으로 나눈 16진수 n바이트(지문·일련번호 표본). */
export const hex = (s: string, n: number) => Array.from({length: n}, (_, i) => (hash(s + i) % 256).toString(16).padStart(2, '0').toUpperCase()).join(':');
/** 목록의 짧은 일시(MM-DD HH:mm[:ss])에 표본 연도와 초를 붙인다. */
export const full = (v: string) => (/^\d{2}-\d{2} /.test(v) ? `2026-${v}${v.length === 11 ? ':00' : ''}` : v);
/** 목록에서 ID로 이름을 찾는다. */
export const nameOf = (d: Rows, screen: string, id: string) => (d[screen] || []).find(r => r[0] === id)?.[1] || '';

/** 숫자 + 단위. 큰 시간 값은 사람이 읽는 단위를 함께 보인다(예: 86,400,000 ms (1일)). */
function numberText(value: string, unit = ''): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  const text = `${fmt(n)}${/^[A-Za-z]/.test(unit) ? ' ' : ''}${unit}`;
  const sec = unit === '초' ? n : unit === 'ms' ? n / 1000 : 0;
  const readable = sec < 60 || (unit === '초' && sec < 3600) ? '' : sec % 86400 === 0 ? `${sec / 86400}일` : sec % 3600 === 0 ? `${sec / 3600}시간` : sec % 60 === 0 ? `${sec / 60}분` : '';
  return readable ? `${text} (${readable})` : text;
}
/** 양식 항목 값 → 상세 표시 값. 비어 있는 선택 항목은 null(상세에서 뺀다). */
function shown(f: FieldSpec, raw: string): DetailValue | null {
  if (f.kind === 'check') return raw === 'Y' ? '사용' : '미사용';
  if (f.kind === 'secret') return '등록됨';
  if (!raw) return f.required ? '—' : null;
  if (f.key === 'enabled') return {status: raw};
  if (f.kind === 'number') return numberText(raw, f.unit);
  if (f.kind === 'datetime') return raw.replace('T', ' ');
  if (f.kind === 'textarea') return raw.split('\n').map(x => x.trim()).filter(Boolean).join(', ');
  return raw;
}

interface SpecOptions {
  /** 이름 바로 뒤에 둘 항목(목록 상태 등). 사용 여부가 있는 양식은 사용 여부가 그 자리에 먼저 온다. */
  readonly lead?: readonly DetailField[];
  /** 상세에 보이지 않을 양식 항목 key(다른 섹션이 표로 보이는 값 등). */
  readonly omit?: readonly string[];
  /** 묶음 이름 → 그 묶음 끝에 더할 항목(서버가 관측한 값). */
  readonly extra?: Readonly<Record<string, readonly DetailField[]>>;
}
/**
 * 등록 양식 명세로 상세 섹션을 만든다. 첫 섹션은 언제나 '기본 정보'이고 ID·이름·사용 여부로 시작한다.
 * 파일·확인 체크처럼 저장하지 않는 항목은 빼고, 비밀은 '등록됨'만 보인다. SQL·본문처럼 긴 원문은 원문 블록으로 둔다.
 */
export function specSections(screen: string, v: Values, {lead = [], omit = [], extra = {}}: SpecOptions = {}): DetailSection[] {
  const groups = new Map<string, {fields: DetailField[]; blocks: {label: string; content: string}[]}>();
  const group = (title: string) => {
    if (!groups.has(title)) groups.set(title, {fields: [], blocks: []});
    return groups.get(title)!;
  };
  const basic = group('기본 정보');
  const head: DetailField[] = [];
  for (const f of visibleFields(recordSpecs[screen]?.form || [], v)) {
    if (omit.includes(f.key) || f.kind === 'file' || (f.kind === 'check' && f.required)) continue;
    const raw = String(v[f.key] ?? '').trim();
    if (f.kind === 'textarea' && f.wide) {
      if (raw) group(f.section || '기본 정보').blocks.push({label: f.label, content: raw});
      continue;
    }
    const value = shown(f, raw);
    if (value === null) continue;
    if (f.key === 'id' || f.key === 'name') head.push([f.label, value]);
    else if (f.key === 'enabled') head.push([f.label, value]);
    else group(f.section || '기본 정보').fields.push([f.label, value]);
  }
  basic.fields.unshift(...head, ...lead);
  for (const [title, fields] of Object.entries(extra)) group(title).fields.push(...fields);
  return [...groups]
    .filter(([, g]) => g.fields.length || g.blocks.length)
    .map(([title, g]) => ({
      title,
      // 설명은 언제나 묶음의 마지막 줄이다(긴 글이 값 사이에 끼지 않게).
      ...(g.fields.length ? {fields: g.fields.sort((a, b) => Number(a[0] === '설명') - Number(b[0] === '설명'))} : {}),
      ...(g.blocks.length ? {blocks: g.blocks} : {})
    }));
}
/** 거래 목록 표. 호출할 수 있는 거래·사용 거래·영향 거래가 어느 메뉴에서든 같은 모양을 쓴다. */
export function tradeSection(title: string, trades: readonly string[], d: Rows, scope = false): DetailSection {
  return {
    title,
    caption: `${trades.length}건`,
    table: {
      columns: ['거래 코드', '거래 이름', 'SRC Endpoint', ...(scope ? ['Scope'] : [])],
      rows: trades.map(t => {
        const r = (d.apis || []).find(x => x[0] === t);
        return [t, r?.[1] || '미등록', r?.[2] || '—', ...(scope ? [tradeScope(t)] : [])];
      })
    }
  };
}
