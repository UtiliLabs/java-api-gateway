/**
 * 검토 대역 내부 연결점(운영 번들 제외). 명세 기반 등록 저장소(record-store)와 설정 변경·적용 시안(DesignWorkspace)이
 * 같은 후보·승인·동기화 흐름을 보도록 서로 직접 import하지 않고 이 연결점으로만 알린다.
 * 실제 제품에서는 서버의 config_version(후보) → 승인 → release/node ACK가 이 역할을 한다.
 */
export const reviewEvents: {
  /** 운영 선택을 변경한 직후 검토 명령 실행 직전에도 다시 읽는다. */
  canSync?:(menu:string,code:string)=>boolean;
  approvalFor?: (menu: string) => import('../src/shared/api/contracts/role-grants').ApprovalRule | undefined;
  choices?: () => import('../src/shared/api/contracts/role-grants').OperatingChoices;
  confirmChannel?: (password: string) => boolean;
  /** 변경 후보 저장 → 상세 '변경 중인 내용'과 승인·적용 메뉴에 후보로 등록. */
  stage?: (
    route: string,
    id: string,
    name: string,
    created: boolean,
    follow?: {mode: 'request' | 'instant'; user: string},
    enabled?: boolean,
    /** 신청 당시 현재 값과 후보 값의 차이 [항목, 현재, 변경 후](의견서 UI-13). */
    changes?: readonly (readonly [string, string, string])[]
  ) => string | void;
  /** 적용 완료 → 목록 행을 실제 반영된 값으로 갱신(거래·정책은 새 목록 행을 함께 준다, 삭제면 행을 뺀다). */
  applied: Set<(route: string, id: string, enabled: boolean, row?: readonly string[], removed?: boolean) => void>;
  /** 사용 중지·재개·삭제처럼 양식 없이 만든 변경 → 목록 적용 상태를 '변경 후보'로. */
  mark?: (route: string, id: string) => void;
  /** 변경 취소 → 보관한 변경을 버리고 목록 적용 상태를 되돌린다. 적용한 적 없는 신규 항목(neverApplied)은 목록에서 지운다. */
  discard?: (route: string, id: string, neverApplied: boolean) => void;
  /** 신규 정책 저장 → 목록에 바로 보인다(적용 전). 적용한 적 없는 정책을 다시 저장하면 그 행을 바꾼다. */
  policyDraft?: (route: string, row: readonly string[]) => void;
  /** 인스턴스 관리 확인 창에서 현 세션의 조치 권한과 본인 확인을 함께 재검사한다. */
  verifyControl?: (value: string) => boolean;
  /** 변경을 적용한 후 인스턴스 현황과 상세도 동일한 서버군 허용 상태를 읽는다. */
  virtualNodes?: (enabled: boolean, acknowledged: readonly string[]) => void;
  /**
   * 동기화 1회 완료 → 설정 적용 이력에 새 적용 기록(적용 ID·버전·대상·인스턴스별 결과·시각)을 남기고 인스턴스 설정 버전을 갱신한다.
   * 반환값은 새 적용 ID.
   */
  deployed?: (event: DeployEvent) => string;
  /** 다른 메뉴 목록의 현재 행(검토 대역). [거래 등록 관리]가 처리 단계 거래 행을 같은 목록에 보이는 데 쓴다(04 U76). */
  listRows?: (screen: string) => readonly (readonly string[])[];
  /** 변경 처리 흐름 띠의 단계별 건수(04 U85). */
  /** 설정 전체 엑셀(04 U83): 설정 시안의 현재 항목(Adapter·거래·정책). */
  workbookItems?: () => Record<string, import('./design-model').Item>;
  /** 설정 전체 엑셀 저장 → 항목별 변경 후보 등록(단건 저장과 같은 후보 → 승인 → 동기화). 반환은 안내 문구. */
  workbookStage?: (
    route: string,
    entries: readonly {
      id: string;
      name: string;
      created: boolean;
      enabled: boolean;
      /** 저장 화면에서 받은 파일 공통 변경 사유. */
      reason?: string;
      policy?: import('./policy-review-model').PolicyDraft;
      adapter?: import('./design-model').AdapterConfig;
      api?: import('./messaging-model').ApiRouteDraft;
    }[]
  ) => string;
} = {applied: new Set()};
/** 동기화 결과 요약(검토 대역). 제품에서는 release·node ACK 권위 기록이 같은 정보를 제공한다. */
export interface DeployEvent {
  scope: '선택 항목' | '메뉴 단위' | '시스템 전체' | '롤백';
  changes: {route: string; id: string; kind: '신규 등록' | '수정' | '사용 중지' | '사용 재개' | '삭제' | '롤백'}[];
  /**
   * 인스턴스별 결과. 순차 적용이면 order(1부터)·처리시간이 있고, 앞 인스턴스가 실패하면 뒤 인스턴스는 stopped(적용하지 않음)다.
   * reason은 실패·미적용 사유(운영자에게 그대로 보인다).
   */
  nodes: {id: string; boot: number; applied: boolean; order?: number; durationMs?: number; stopped?: boolean; reason?: string}[];
  /** 적용 방식(04 U86). 없으면 전체 동시 적용. */
  mode?: 'ALL' | 'ROLLING';
  /** 롤백이면 내용을 가져올 설정 버전(04 U103: 신청·승인 없이 바로 실행). */
  rollback?: {to: string; reason: string};
}
