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

/** 권한 저장소 포트. 실제 서버와 검토 대역이 같은 계약을 구현한다. */
export interface RoleGrantPort {
  /** 모든 그룹의 권한(비교 보기에도 쓴다). */
  list(): Promise<readonly RoleGrants[]>;
  /**
   * 그룹 권한을 통째로 저장한다. 사유는 관리자 작업 이력에 남는다.
   * @throws Error 잠긴 그룹·없는 키·권한 없음(서버 판단)
   */
  save(group: string, keys: readonly string[], denies: readonly string[], reason: string, revision?: number): Promise<RoleGrants>;
}
