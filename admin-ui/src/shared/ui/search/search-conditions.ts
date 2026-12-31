import {codeMatches, type CodeGroupId} from '../../codes/code-book';
import type {Row} from '../../api/ui-port';
import {displayTimestamp} from '../timestamp-display';
import {compactChannelRefs} from '../../config/adapter-channels';

/**
 * 목록 공통 검색 조건 모델 (04 §11.2, 02 공통 검색 규격).
 *
 * - 화면별로 가장 자주 쓰는 조건 최대 3개를 기본 노출(primary)하고, 나머지는 조건명 선택으로 추가·교체·삭제한다.
 * - 조건명을 바꾸면 값은 해당 유형의 빈 값으로 초기화한다(이전 유형 값 잔존 금지).
 * - 이 모델은 표시 행 기반의 검토/화면 필터이다. 실제 서버 조회는 같은 조건을 권한·환경 범위와 함께
 *   서버 허용 목록으로 재검증해야 하며, 화면 검색이 인가나 데이터 범위를 대신하지 않는다.
 */

/** 검색값 입력 유형. 데이터 타입에 맞는 입력 컨트롤이 자동 선택된다. */
export type SearchFieldKind = 'text' | 'select' | 'reference' | 'dateRange' | 'datetimeRange' | 'numberRange';

/** 화면별 검색 항목 정의. 업무 표시명(label)은 02 field 표시명을 재사용한다. */
export interface SearchField {
  /** 화면 안에서 고유한 키. 미지정 시 `열 번호:표시명`으로 산출한다. */
  readonly key?: string;
  /** 사용자 표시 조건명. */
  readonly label: string;
  /** 입력 유형. 문자열/ID=text, 코드성=select, 참조=reference, 날짜·일시·수치 범위는 각 range. */
  readonly kind: SearchFieldKind;
  /** 비교할 표시 열 번호. values 접근자가 있으면 생략할 수 있다. */
  readonly column?: number;
  /**
   * select 선택지의 공통 코드 그룹(04 U61). 선택 상자 값은 이 그룹에서만 온다(하드코딩·조회 결과 표본 금지).
   */
  readonly codeGroup?: CodeGroupId;
  /**
   * 서버가 등록 목록으로 내려 준 선택지(예: 통계의 거래·Adapter·인스턴스 목록). 화면 코드에 값을 적지 않는다.
   * reference는 생략하면 현재 조회 결과의 값을 입력 제안으로만 쓴다(입력은 자유).
   */
  readonly options?: readonly string[];
  /**
   * 문자 비교 방식. 기본은 포함 검색(LIKE '%값%'). prefix는 앞부분 일치(LIKE '값%')로, 건수가 큰 이력·거래 테이블의
   * ID 조건에 쓴다(서버 B-tree `text_pattern_ops` 색인을 타서 24시간 창 안에서도 전체 훑기가 없다). exact는 완전 일치.
   */
  readonly match?: 'exact' | 'prefix';
  /**
   * 숫자 뒤 x를 자릿수 자리표시로 본다('5xx' = 5로 시작). 응답 코드처럼 대역 검색이 계약된 항목에만 켠다(04 U83).
   * 끄면(기본) 거래 코드·거래 ID·업무 코드의 X는 원문 그대로 비교한다.
   */
  readonly digitWildcard?: boolean;
  /**
   * 표시 열에서 비교 대상 부분만 추출한다. idPrefix: `ID · 이름`의 ID, idList: ` / ` 구분 목록,
   * countList: `Server 2 · Client 1`처럼 '이름 건수' 목록의 이름들.
   */
  readonly projection?: 'idPrefix' | 'idList' | 'countList';
  /** 입력 안내 문구. 없으면 일치 방식에 따른 기본 문구('포함 검색' 등). */
  readonly placeholder?: string;
  /**
   * 기간 검색의 최대 구간(시간). 이력형 목록(실행 현황 등)은 24시간 상한을 공통으로 적용한다(04 U56, 의견서 UI-18).
   * 정확히 상한은 허용, 초과하면 조회하지 않고 기존 결과를 유지한다. 서버도 같은 값으로 다시 거절한다.
   */
  readonly maxSpanHours?: number;
  /** 기본 노출 조건 여부. 화면당 최대 3개. */
  readonly primary?: boolean;
  /** 열 이외의 비교값(참조 값 등)을 제공하는 접근자. */
  readonly values?: (row: Row) => readonly string[];
}

/** 범위 값. 비어 있는 쪽은 경계 없음. */
export interface RangeValue {
  readonly from: string;
  readonly to: string;
}
export type SearchValue = string | RangeValue;
/** 화면에 배치된 조건 한 칸(조건명 + 값). */
export interface SearchSlot {
  readonly field: string;
  readonly value: SearchValue;
}

/** 기본 노출 조건 상한 (04 §11.2). */
export const MAX_PRIMARY_CONDITIONS = 3;

export const fieldKey = (f: SearchField): string => f.key ?? `${f.column ?? 'v'}:${f.label}`;
export const isRangeKind = (kind: SearchFieldKind): boolean =>
  kind === 'dateRange' || kind === 'datetimeRange' || kind === 'numberRange';
export const emptyValue = (kind: SearchFieldKind): SearchValue => (isRangeKind(kind) ? {from: '', to: ''} : '');
export const isEmptyValue = (v: SearchValue): boolean =>
  typeof v === 'string' ? !v.trim() : !v.from.trim() && !v.to.trim();

/**
 * 기본 조건 칸. 사용자가 저장한 항목(labels)이 있으면 그 순서대로, 없으면 화면이 정한 primary를 쓴다.
 * primary 지정이 없으면 앞의 최대 3개를 사용하되, 다른 패널에 끼워 넣은 경우(explicit)는 지정한 것만 보인다.
 * 지금 화면에 없는 이름은 버린다(항목 이름 변경·권한 변화에도 안전).
 */
export function defaultSlots(fields: readonly SearchField[], labels?: readonly string[], explicit = false): SearchSlot[] {
  const own = (labels || []).flatMap(l => fields.find(f => f.label === l) ?? []);
  const primary = fields.filter(f => f.primary);
  const chosen = own.length ? own : (primary.length || explicit ? primary : fields).slice(0, MAX_PRIMARY_CONDITIONS);
  return chosen.map(f => ({field: fieldKey(f), value: emptyValue(f.kind)}));
}

/** 범위의 시작·종료 역전과 수치 형식을 검사한다. 오류가 없으면 빈 문자열. */
export function validateSlots(slots: readonly SearchSlot[], fields: readonly SearchField[]): string {
  for (const slot of slots) {
    const f = fields.find(x => fieldKey(x) === slot.field);
    if (!f || typeof slot.value === 'string') continue;
    const {from, to} = slot.value;
    if (f.kind === 'numberRange') {
      if ((from && !Number.isFinite(Number(from))) || (to && !Number.isFinite(Number(to))))
        return `${f.label}: 숫자로 입력하세요.`;
      if (from && to && Number(from) > Number(to)) return `${f.label}: 최소값이 최대값보다 큽니다.`;
    } else if (from && to && from > to) return `${f.label}: 시작이 종료보다 늦습니다.`;
    else if (f.maxSpanHours && f.kind === 'datetimeRange' && (from || to)) {
      if (!from || !to) return `${f.label}: 시작과 종료를 모두 입력하세요(최대 ${f.maxSpanHours}시간).`;
      const span = Date.parse(to.slice(0, 19) + 'Z') - Date.parse(from.slice(0, 19) + 'Z');
      if (span > f.maxSpanHours * 3600000)
        return `${f.label}: 조회 기간은 최대 ${f.maxSpanHours}시간입니다. 기존 조회 결과를 유지합니다(서버도 ${f.maxSpanHours}시간을 넘는 조회를 거절합니다).`;
    }
  }
  return '';
}

/** 표시값에서 비교 대상 부분을 추출한다. */
function project(value: string, f: SearchField): readonly string[] {
  if (f.projection === 'idPrefix') return [value.split(' · ')[0]];
  if (f.projection === 'countList') return value.split(' · ').map(x => x.replace(/\s+\d+$/, '').trim()).filter(Boolean);
  if (f.projection === 'idList') return value.split(/\s*\/\s*|\s*,\s*/).filter(Boolean);
  return [value];
}

/** 일시 표시값을 `yyyy-MM-dd HH:mm:ss` 비교 형식으로 정규화한다. 날짜가 없으면 빈 문자열. */
function comparableTime(raw: string, label: string): string {
  const shown = displayTimestamp(raw, label);
  return /^\d{4}-\d{2}-\d{2}/.test(shown) ? shown : '';
}
/** `1,234`, `8초`, `25 TPS` 등에서 수치를 추출한다. */
function numeric(raw: string): number {
  const m = /-?\d+(?:\.\d+)?/.exec(raw.replace(/,/g, ''));
  return m ? Number(m[0]) : NaN;
}

/** 한 행이 모든 조건을 만족하는지 판단한다(AND). 빈 값 조건은 무시한다. */
export function rowMatches(
  row: Row,
  slots: readonly SearchSlot[],
  fields: readonly SearchField[],
  valueAt: (row: Row, column: number) => string
): boolean {
  return slots.every(slot => {
    if (isEmptyValue(slot.value)) return true;
    const f = fields.find(x => fieldKey(x) === slot.field);
    if (!f) return true;
    const raw = [
      ...(f.column !== undefined ? project(valueAt(row, f.column), f) : []),
      ...(f.values ? f.values(row) : [])
    ];
    const v = slot.value;
    if (typeof v !== 'string') {
      if (f.kind === 'numberRange') {
        return raw.some(x => {
          const n = numeric(x);
          return Number.isFinite(n) && (!v.from || n >= Number(v.from)) && (!v.to || n <= Number(v.to));
        });
      }
      return raw.some(x => {
        const t = comparableTime(x, f.label);
        if (!t) return false;
        if (f.kind === 'dateRange') {
          const d = t.slice(0, 10);
          return (!v.from || d >= v.from) && (!v.to || d <= v.to);
        }
        const from = v.from ? v.from.replace('T', ' ').padEnd(19, ':00').slice(0, 19) : '';
        const to = v.to ? v.to.replace('T', ' ').padEnd(19, ':59').slice(0, 19) : '';
        const s = t.slice(0, 19);
        return (!from || s >= from) && (!to || s <= to);
      });
    }
    const q = v.trim().toLocaleLowerCase();
    if (f.kind === 'select') return raw.some(x => (f.codeGroup ? codeMatches(x, v as string) : x === v));
    if (f.match === 'exact') return raw.some(x => x.toLocaleLowerCase() === q);
    // 화면에 보이는 값(통신 설정 ID로 줄인 값)과 저장 값 모두를 비교한다: 목록 칸을 복사해 붙여 넣어도 같은 행이 나와야 한다.
    const forms = (x: string) => {
      const c = compactChannelRefs(x).text;
      return c === x ? [x.toLocaleLowerCase()] : [x.toLocaleLowerCase(), c.toLocaleLowerCase()];
    };
    // 앞부분 일치. 자리표시를 허용한 항목(응답 코드)만 '5xx'·'50x'의 숫자 뒤 x를 자릿수로 본다.
    // 그 밖의 항목은 X·하이픈·앞자리 0을 원문 그대로 비교한다(거래 ID '20261213X'는 X까지 일치해야 함).
    if (f.match === 'prefix') {
      const head = f.digitWildcard && /^\d+x+$/.test(q) ? q.replace(/x+$/, '') : q;
      return raw.some(x => forms(x).some(y => y.startsWith(head)));
    }
    if (f.kind === 'reference' && f.options?.some(o => o.toLocaleLowerCase() === q))
      return raw.some(x => x.toLocaleLowerCase() === q);
    // 목록에는 통신 설정 ID가 보이므로 ID로 입력해도 찾는다(04 U80).
    return raw.some(x => forms(x).some(y => y.includes(q)));
  });
}

/** 선택지가 지정되지 않은 select/reference 조건의 선택지를 현재 행에서 산출한다. */
export function optionsFor(
  f: SearchField,
  rows: readonly Row[],
  valueAt: (row: Row, column: number) => string
): readonly string[] {
  if (f.options) return f.options;
  const set = new Set<string>();
  for (const r of rows) {
    if (f.column !== undefined) for (const v of project(valueAt(r, f.column), f)) if (v && v !== '—') set.add(v);
    if (f.values) for (const v of f.values(r)) if (v && v !== '—') set.add(v);
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'ko'));
}
