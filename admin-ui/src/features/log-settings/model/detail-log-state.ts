/**
 * 거래 상세의 '상세 로그'(Header·Body·추출값·단계 진단) 상태(04 U84). 상세가 보이지 않는 이유를 하나로 뭉뚱그리지 않고
 * 운영자가 다음 행동을 고를 수 있게 구분한다. 최소 거래 이력은 어느 상태에서도 남는다(04 U81).
 * 상태 판정은 서버 권위(기록 당시 저장 방식·수집 범위·정리 기록·요청자 권한)이며 화면은 받은 값을 표시만 한다.
 */
export type DetailLogState = 'STORED' | 'EXPIRED' | 'NOT_CAPTURED' | 'OFF' | 'FORBIDDEN';
export const detailLogStateLabel: Record<DetailLogState, string> = {
  STORED: '저장됨',
  EXPIRED: '보존 기간 만료',
  NOT_CAPTURED: '미수집',
  OFF: '저장 안 함',
  FORBIDDEN: '조회 권한 없음'
};
/** 상태별 안내(왜 없는지 · 무엇을 하면 되는지). */
export const detailLogStateHelp: Record<DetailLogState, string> = {
  STORED: '기록 당시 정책대로 저장된 상세 로그입니다.',
  EXPIRED: '상세 로그 보존 기간이 지나 자동 정리되었습니다. 거래 ID·결과·SRC/TGT·처리 시간 등 최소 거래 이력은 남아 있습니다.',
  NOT_CAPTURED: '기록 당시 수집 범위에서 제외된 항목입니다(예: Header만 수집). 앞으로 필요하면 [로그 설정 관리]에서 수집 범위를 넓히세요.',
  OFF: "기록 당시 상세 로그 저장 방식이 '저장 안 함'이었습니다. 최소 거래 이력만 기록되었습니다.",
  FORBIDDEN: '상세 로그(전문) 조회 권한이 없습니다. 필요하면 권한 그룹 관리자에게 요청하세요.'
};
