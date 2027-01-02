/**
 * 목록 컬럼 정렬 규칙(모든 목록 공통, 머리글(th)과 값(td)에 같은 클래스를 쓴다. 컬럼 설정의 머리글·내용 맞춤이 있으면 그 값이 우선한다).
 * - 숫자(건수·수량·시간·비율·버전 번호): 오른쪽 정렬 + 고정폭 숫자 → 자릿수 비교가 쉽다.
 * - 식별자·이름·설명·주소·경로·메시지처럼 길이가 제각각인 문자열: 왼쪽 정렬(읽기 시작점이 같아야 한다).
 * - 그 밖의 짧은 고정 값(일시, 상태 배지, 사용 여부, 프로토콜, 수정자·등록자, 적용 결과 등): 가운데 정렬.
 * 컬럼명과 현재 페이지 값으로 판정하며 값 자체는 변경하지 않는다.
 */
export type ColumnAlign = 'left' | 'center' | 'num';
const NUMERIC = /^[-+]?\d[\d,]*(\.\d+)?\s?(건|개|대|회|ms|초|분|%|KB|MB|GB|TPS|건\/초)?$/;
/** 길이가 제각각인 문자열 열(왼쪽 정렬). */
const LEFT_NAME = /(ID|이름|명|명칭|설명|내용|주소|경로|URL|URI|서버|메시지|사유|대상|Topic|Queue|조건|코드|Method|메뉴|그룹|Adapter|거래|Client|Scope|범위|항목|정책|설정)$/;
/** 짧은 값의 최대 길이. 이보다 긴 값이 섞이면 왼쪽 정렬해 줄 시작을 맞춘다. */
const SHORT = 16;
export function columnAlign(column: string, values: readonly string[], status: (v: string) => boolean): ColumnAlign {
  const filled = values.map(v => (v ?? '').trim()).filter(v => v && v !== '—' && v !== '-');
  if (!filled.length) return LEFT_NAME.test(column) ? 'left' : 'center';
  // 응답 코드 같은 숫자 코드는 크기 비교 대상이 아니므로 가운데 정렬한다.
  if (/코드$/.test(column) && filled.every(v => /^\d{1,4}$/.test(v))) return 'center';
  // 앞자리 0이 있거나 여러 개를 쉼표로 이은 코드(0101,0102)는 금액·건수가 아니라 이름표다.
  if (/코드$/.test(column)) return 'left';
  // 연도·회차·순번은 숫자 모양이어도 크기를 비교하는 값이 아니라 이름표이므로 가운데 정렬한다.
  if (/(연도|년도|회차|순번|순서)$/.test(column)) return 'center';
  // 변경 비교(현재 → 변경 후)는 항목마다 값 종류가 달라 왼쪽에서 나란히 읽는다.
  if (/^(현재|변경 전|변경 후|이전 값|새 값)$/.test(column)) return 'left';
  if (filled.every(v => NUMERIC.test(v))) return 'num';
  if (/(일시|일자)$/.test(column)) return 'center';
  if (filled.every(status)) return 'center';
  if (LEFT_NAME.test(column) || filled.some(v => ID_LIKE.test(v.split(/\s/)[0]))) return 'left';
  return filled.every(v => v.length <= SHORT) ? 'center' : 'left';
}
export const alignClass = (a: ColumnAlign) => (a === 'left' ? '' : a === 'num' ? 'col-num' : 'col-center');

/** 식별자 형태(SAH-INT-001, JAG-01, CLI_ORD.01 등). 일반 문장은 요약하지 않는다. */
const ID_LIKE = /^[A-Za-z][A-Za-z0-9_.:-]*\d[A-Za-z0-9_.:-]*$/;
/**
 * 목록 셀의 다중 식별자 값(쉼표 또는 ' / ' 구분)을 "첫 값 외 N개"로 요약한다(모든 목록 공통).
 * 전체 값은 title과 상세 화면에서 확인한다. 식별자가 아닌 문장·주소 조합은 그대로 둔다.
 */
export function summarizeMulti(value: string): string {
  const parts = value.includes(',') ? value.split(',') : value.split(' / ');
  const list = parts.map(v => v.trim()).filter(Boolean);
  if (list.length < 2 || !list.every(v => ID_LIKE.test(v))) return value;
  return `${list[0]} 외 ${list.length - 1}개`;
}

/** 상태 배지로 보이는 짧은 값. */
const STATE_LIKE = /^(정상|사용|미사용|적용 완료|적용 대기|실패|성공|오류|주의|경고|활성|비활성|중지|완료|대기|해당 없음|예|아니요)$/;
/**
 * 상세·대시보드 같은 보조 표의 열 정렬 클래스(목록과 같은 규칙). 머리글(th)과 값(td)에 같은 클래스를 쓴다.
 * @param columns 열 이름
 * @param rows 표에 보일 값(문자열 행)
 */
export function tableAlign(columns: readonly string[], rows: readonly (readonly string[])[]): readonly string[] {
  return columns.map((c, i) => alignClass(columnAlign(c, rows.map(r => String(r[i] ?? '')), v => STATE_LIKE.test(v))));
}
