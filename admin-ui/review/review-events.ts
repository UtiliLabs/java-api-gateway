/**
 * 검토 대역 내부 연결점(운영 번들 제외). 명세 기반 등록 저장소(record-store)와 설정 변경·적용 시안(DesignWorkspace)이
 * 같은 후보·승인·동기화 흐름을 보도록 서로 직접 import하지 않고 이 연결점으로만 알린다.
 * 실제 제품에서는 서버의 config_version(후보) → 승인 → release/node ACK가 이 역할을 한다.
 */
export const reviewEvents: {
  /** 변경 후보 저장 → 설정 동기화 관리·상세 '변경·적용 처리'에 후보로 등록. */
  stage?: (route: string, id: string, name: string, created: boolean, follow?: {mode: 'request' | 'instant'; user: string}, enabled?: boolean) => string | void;
  /** 동기화 완료 → 목록의 적용 상태를 '적용 완료'로, 사용 여부를 실제 반영된 값으로 갱신. */
  applied: Set<(route: string, id: string, enabled: boolean) => void>;
  /**
   * 동기화 1회 완료 → 설정 적용 이력에 새 적용 기록(적용 ID·버전·대상·인스턴스별 결과·시각)을 남기고 인스턴스 설정 버전을 갱신한다.
   * 반환값은 새 적용 ID(상세 패널의 '최근 적용' 표시용).
   */
  deployed?: (event: DeployEvent) => string;
} = {applied: new Set()};
/** 동기화 결과 요약(검토 대역). 제품에서는 release·node ACK 권위 기록이 같은 정보를 제공한다. */
export interface DeployEvent {
  scope: '선택 항목' | '메뉴 단위' | '시스템 전체';
  changes: {route: string; id: string; kind: '신규 등록' | '수정' | '사용 중지' | '사용 재개' | '삭제'}[];
  nodes: {id: string; boot: number; applied: boolean}[];
}
