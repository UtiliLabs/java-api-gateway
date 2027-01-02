import type {Row} from '../../../shared/api/ui-port';
import type {HistoryContext} from './history-query';
import {isHttpText} from '../../../shared/ui/protocol-label';
import {recordedChannelRef} from '../../../shared/config/adapter-channels';
/**
 * 거래 로그 열 순서(의견서 UI-15): 거래일자·요청시간 바로 다음에 처리시간을 두고, 장애 판단에 먼저 보는 처리 결과·응답 코드를 그 뒤에 둔다.
 * 거래 ID는 가로 이동 때 고정되는 열이라 그 뒤의 거래 이름·SRC Endpoint·통신 설정이 스크롤로 보인다.
 * 사용자가 [컬럼 설정]에서 정한 표시 열은 이름으로 저장되어 순서 변경과 무관하게 유지된다.
 */
export const transactionInfoColumns = ['INFO1', 'INFO2', 'INFO3', 'INFO4', 'INFO5'] as const;
export const transactionColumns = [
  '거래일자',
  '요청시간',
  '처리시간',
  '응답시간',
  '처리 결과',
  '응답 코드',
  '거래 ID',
  '인스턴스 ID',
  '거래 코드',
  '거래 이름',
  '프로토콜',
  'SRC Endpoint',
  'SRC 통신 설정',
  'TGT 통신 설정',
  '거래 구분',
  'Client ID',
  '실행 계기',
  '실행 주체',
  '외부 거래 ID(EID)',
  'GID 출처',
  ...transactionInfoColumns,
  'GID'
];
export const transactionIdentity = transactionColumns.indexOf('거래 ID');
/**
 * 목록 기본 숨김 열. 응답시간은 요청시간+처리시간으로 판단 가능하고, 인스턴스 ID는 장애 분석 때만,
 * 거래 코드는 운영자가 이름으로 찾으므로 기본으로는 거래 이름만 보인다. 숨긴 열은 [컬럼 설정]에서 켜고 상세에서도 확인한다.
 * 프로토콜과 SRC Endpoint는 기본으로 보인다: 응답 코드가 HTTP 상태인지 TCP 응답 전문 코드인지, 거래를 무엇(경로·전문 코드·토픽·큐)으로
 * 찾았는지를 목록에서 바로 읽기 위해서다(04 U66). 검색 조건의 모든 항목(거래 이름·거래 코드·SRC Endpoint 포함)은 [컬럼 설정]에서 켤 수 있는 열과 1:1로 짝을 이룬다
 * (검색할 수 있는데 볼 수 없는 값을 두지 않는다).
 */
export const transactionListHidden = ['응답시간', '인스턴스 ID', '거래 코드', '거래 구분', 'Client ID', '실행 계기', '실행 주체',  '외부 거래 ID(EID)', 'GID', 'GID 출처', ...transactionInfoColumns] as const;
/**
 * 원본 7열 표본을 보존한다. 현재 거래 설정으로 과거 실제 노드/송신 통신 설정을 추정하지 않는다.
 * SRC·TGT 통신 설정은 거래 처리 때 기록한 '통신 설정 ID · 당시 설정명'이다(04 U79: 실제 대상 서버·설정 버전은 상세에서 본다).
 */
export function transactionDisplay(r: Row, c: HistoryContext | null): Row {
  const meta = c?.transactionMetadata?.[r[0]];
  const [code, ...state] = String(r[6] || '').split(' / ');
  return [
    r[2],
    r[3],
    elapsedSeconds(String(r[5] ?? '')),
    r[4],
    resultLabel(state.join(' / ')),
    // 응답 코드는 프로토콜 이름 없이 값만 둔다(HTTP 200 · TCP 0000 · 응답 없음 —). 뜻은 프로토콜 열로 읽는다.
    code || '미확인',
    r[0],
    meta?.nodeId || '미확인',
    r[1] || '미확인',
    meta?.apiName || c?.apiRefs?.[r[1]]?.name || '미확인',
    meta?.protocol || '미확인',
    c?.apiRefs?.[r[1]]?.url || '미확인',
    // 처리 때 기록한 '통신 설정 ID · 당시 설정명'(04 U81). 목록은 ID만, 마우스를 올리면 당시 설정명이 보인다.
    meta?.srcAdapter ? multiRef(meta.srcAdapter) : '미확인',
    meta?.tgtAdapter === null ? '미호출' : meta?.tgtAdapter ? multiRef(meta.tgtAdapter) : '미확인',
    meta?.origin || '미확인',
    meta?.clientId || '미확인',
    meta?.trigger || '미확인',
    meta?.actor || '미확인',
    meta?.eid || '미기록',
    meta?.gidSource || '미기록',
    ...transactionInfoColumns.map((_, index) => meta?.info?.[index] ?? '—'),
    meta?.gid || '미기록'
  ];
}

/** 복수 SRC(' / ' 구분)도 하나씩 기록 형식으로 바꾼다. 검색은 생략된 두 번째 이후 값도 찾는다. */
const multiRef = (v: string) => v.split(' / ').map(recordedChannelRef).join(' / ');

/**
 * 목록의 처리시간 표시값. 단위는 열 도움말에 '초'로 고정하고 값에는 숫자만 둔다(사용자 요청, 목록 폭 절약).
 * ms 원천은 초로 환산하고, 숫자가 아닌 값(미확인 등)은 그대로 둔다. 상세 화면은 단위를 붙여 그대로 보여 준다.
 */
export function elapsedSeconds(value: string): string {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(ms|초|s)?\s*$/.exec(value);
  if (!m) return value;
  return m[2] === 'ms' ? String(Number(m[1]) / 1000) : m[1];
}

/** 처리 결과 표시명. 원천 상태값을 공통 코드 표시명(결과 미확인 등)으로 맞춘다. */
export function resultLabel(state: string): string {
  if (!state) return '상태 미확인';
  if (state === '결과 불명') return '결과 미확인';
  if (/업무 완료 \/ 전달 실패/.test(state)) return '결과 전달 실패';
  return state;
}
/**
 * 목록 강조: HTTP 4xx·5xx 응답 코드와 3초 이상 처리시간을 표시한다(색과 함께 값 자체로도 구분).
 * TCP 응답 전문 코드는 상대 시스템이 정한 값이라 숫자 모양으로 성공·실패를 추정하지 않는다(5001이 HTTP 5xx가 아니다).
 * 처리 결과 열이 실패·결과 미확인을 따로 보여 준다.
 */
export function transactionCellClass(column: string, value: string, cell?: (name: string) => string | undefined): string | undefined {
  if (column === '응답 코드') {
    if (cell && !isHttpText(cell('프로토콜'))) return undefined;
    return /^5\d\d$/.test(value) ? 'cell-danger' : /^4\d\d$/.test(value) ? 'cell-warning' : undefined;
  }
  if (column === '처리시간') {
    const m = /([\d.]+)\s*(ms|초|s)?/.exec(value);  // 목록 원래 값은 숫자(초). 화면은 '0.037초'처럼 단위를 붙여 그린다(04 U100)
    const sec = m ? (m[2] === 'ms' ? Number(m[1]) / 1000 : Number(m[1])) : 0;
    return sec >= 3 ? 'cell-slow' : undefined;
  }
  return undefined;
}
