import type {Row} from '../../../shared/api/ui-port';
import type {HistoryContext} from './history-query';
export const transactionColumns = [
  '거래일자',
  '요청시간',
  '응답시간',
  '소요시간',
  '거래 ID',
  '인스턴스 ID',
  'API ID',
  'API 이름',
  '수신 URI',
  '응답 코드',
  '처리 결과',
  'SRC Adapter',
  'TGT Adapter',
  '거래 구분'
];
export const transactionIdentity = 4;
/**
 * 목록 기본 숨김 열. 응답시간은 요청시간+소요시간으로 판단 가능하고, 인스턴스 ID는 장애 분석 때만,
 * API ID는 운영자가 이름으로 찾으므로 기본으로는 API 이름만 보인다. 숨긴 열은 [컬럼 설정]에서 켜고 상세에서도 확인한다.
 * 검색 조건의 모든 항목(API 이름·API ID·수신 URI 포함)은 [컬럼 설정]에서 켤 수 있는 열과 1:1로 짝을 이룬다
 * (검색할 수 있는데 볼 수 없는 값을 두지 않는다).
 */
export const transactionListHidden = ['응답시간', '인스턴스 ID', 'API ID', '수신 URI', '거래 구분'] as const;
/** 원본 7열 표본을 보존한다. 현재 API 설정으로 과거 실제 노드/송신 Adapter를 추정하지 않는다. */
export function transactionDisplay(r: Row, c: HistoryContext | null): Row {
  const meta = c?.transactionMetadata?.[r[0]];
  const [code, ...state] = String(r[6] || '').split(' / ');
  return [
    r[2],
    r[3],
    r[4],
    r[5],
    r[0],
    meta?.nodeId || '미확인',
    r[1] || '미확인',
    meta?.apiName || c?.apiRefs?.[r[1]]?.name || '미확인',
    c?.apiRefs?.[r[1]]?.url || '미확인',
    code || '미확인',
    resultLabel(state.join(' / ')),
    meta?.srcAdapter || '미확인',
    meta?.tgtAdapter === null ? '미호출' : meta?.tgtAdapter || '미확인',
    meta?.origin || '미확인'
  ];
}

/** 처리 결과 표시명. 원천 상태값을 공통 코드 표시명(결과 미확인 등)으로 맞춘다. */
export function resultLabel(state: string): string {
  if (!state) return '상태 미확인';
  if (state === '결과 불명') return '결과 미확인';
  if (/업무 완료 \/ 전달 실패/.test(state)) return '결과 전달 실패';
  return state;
}
/** 목록 강조: 4xx·5xx 응답 코드와 3초 이상 소요시간을 표시한다(색과 함께 값 자체로도 구분). */
export function transactionCellClass(column: string, value: string): string | undefined {
  if (column === '응답 코드') return /^5/.test(value) ? 'cell-danger' : /^4/.test(value) ? 'cell-warning' : undefined;
  if (column === '소요시간') {
    const m = /([\d.]+)\s*(ms|초|s)/.exec(value);
    const sec = m ? (m[2] === 'ms' ? Number(m[1]) / 1000 : Number(m[1])) : 0;
    return sec >= 3 ? 'cell-slow' : undefined;
  }
  return undefined;
}
