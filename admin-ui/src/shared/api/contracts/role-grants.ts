/** 권한 그룹 하나의 권한 현황. */
export interface RoleGrants {
  /** 그룹 ID(ADMIN·OPS 등). */
  readonly group: string;
  /** 권한표를 조회한 버전이다. 서버 저장에서는 반드시 같은 버전을 제시한다. */
  readonly revision?: number;
  readonly name: string;
  /** 시스템 관리자 그룹: 항상 전체 권한이며 바꿀 수 없다(마지막 관리자 보호). */
  readonly locked: boolean;
  /** 허용(ALLOW)한 권한 키 목록. */
  readonly keys: readonly string[];
  /** 명시 거부(DENY)한 권한 키 목록. 다른 그룹이 허용해도 거부가 우선한다. */
  readonly denies: readonly string[];
  /** 이 그룹을 쓰는 계정 수(바꾸면 영향 받는 사람 수). */
  readonly accounts: number;
  readonly updatedBy: string;
  readonly updatedAt: string;
}

/** 한 설정 대상에 한정된 예외다. 전체 범위 권한과 별도로 읽고 저장한다. */
export interface RoleScope {
  readonly id: string;
  readonly code: string;
  readonly menu: string;
  readonly keys: readonly string[];
  readonly denies: readonly string[];
}

/** 그룹 권한과 함께 적용되는 현재 설치의 운영 선택이다. */
export interface OperatingChoices {
  readonly revision: number;
  readonly immediateApproval: boolean;
  readonly realTest: boolean;
  readonly sharedRestart: boolean;
  readonly blockNode: boolean;
}

/** 새 설치 및 명시적 기본값 복귀의 표준이다. 저장 버전은 항상 마지막 조회 결과를 사용한다. */
export const recommendedChoices = {
  immediateApproval: false, realTest: false, sharedRestart: true, blockNode: false
} as const;

/** 권한 저장소 포트. 실제 서버와 검토 대역이 같은 계약을 구현한다. */
export interface RoleGrantPort {
  /** 권한표에 사용할 수 있는 행위는 서버가 등록한 키로 한정한다. */
  menus(): Promise<readonly import('../../auth/permission-actions').PermissionMenu[]>;
  /** 그룹별 결재 대상은 현재 서버의 행위 카탈로그에서 읽는다. */
  policies(group: string): Promise<readonly ApprovalRule[]>;
  /** 한 기능의 정책만 변경하고 그룹의 갱신된 버전을 반환한다. */
  savePolicy(group: string, rule: ApprovalRule, reason: string, revision?: number): Promise<RoleGrants>;
  /** 권한 그룹별 값과 구분되는 환경 전체의 운영 선택을 읽는다. */
  choices(): Promise<OperatingChoices>;
  /** 같은 버전의 운영 선택만 저장하며 권한표는 수정하지 않는다. */
  saveChoices(values: OperatingChoices, reason: string): Promise<OperatingChoices>;
  /** 현재 환경에 등록된 대상과 예외를 그룹별로 조회한다. */
  scopes(group: string, query: string): Promise<readonly RoleScope[]>;
  /** 한 대상의 변경만 반영하고 최신 그룹 버전을 돌려준다. */
  saveScope(group: string, target: RoleScope, reason: string, revision?: number): Promise<RoleGrants>;
  /** 모든 그룹의 권한(비교 보기에도 쓴다). */
  list(): Promise<readonly RoleGrants[]>;
  /**
   * 그룹 권한을 통째로 저장한다. 사유는 작업 이력에 남는다.
   * @throws Error 잠긴 그룹·없는 키·권한 없음(서버 판단)
   */
  save(group: string, keys: readonly string[], denies: readonly string[], reason: string, revision?: number): Promise<RoleGrants>;
}

/** 기능 키별 필수 결재와 권한자 즉시 승인 허용 여부다. */
export interface ApprovalRule {
  action: string;
  required: boolean;
  instant: boolean;
  inherited: boolean;
  defaultRequired: boolean;
  defaultInstant: boolean;
  /** 현재 사용자의 위임 범위와 대상 행위·승인 권한을 함께 확인한 결과다. */
  editable: boolean;
}
