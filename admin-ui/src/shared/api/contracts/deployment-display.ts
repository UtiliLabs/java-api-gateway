export type DeploymentState = 'APPLIED' | 'FAILED' | 'PENDING' | 'UNKNOWN';
export interface NodeDeployment {
  id: string;
  boot: string;
  targetVersion: string;
  actualVersion?: string;
  appliedAt?: string;
  state: DeploymentState;
  verified: boolean;
  reason?: string;
  /** 순차 적용(04 U86)에서 이 인스턴스의 적용 순서(1부터). 전체 동시 적용이면 없다. */
  order?: number;
  /** 준비부터 적용 확인까지 걸린 시간(밀리초). 적용하지 않았으면 없다. */
  durationMs?: number;
}
/** 적용 종류: 일반 적용, 실패·미확인 인스턴스만 다시 적용, 이전 버전 내용으로 되돌리는 새 적용. */
export type DeploymentKind = 'APPLY' | 'RETRY' | 'ROLLBACK' | 'NODE_RESYNC';
export interface DeploymentEvidence {
  id: string;
  /** 없으면 일반 적용(APPLY). */
  kind?: DeploymentKind;
  /** 예약 적용의 실행 예정 시각(ISO-8601). 실행 전에는 인스턴스 결과가 모두 대기다. */
  scheduledAt?: string;
  /** 요청 시 고정한 최소 정상 업무 서버 수다. */
  minimum?: number;
  /** 예약이 실행 전에 취소됐으면 true(새 적용이 먼저 실행되면 서버가 자동 취소한다). */
  cancelled?: boolean;
  /** RETRY: 다시 적용한 원래 적용 ID. ROLLBACK: 내용을 가져온 설정 버전. */
  retryOf?: string;
  rollbackTo?: string;
  /** 적용 방식(04 U86): 전체 동시 적용(기본) 또는 순차 적용. 없으면 전체 동시 적용. */
  mode?: 'ALL' | 'ROLLING';
  /** 적용 직전의 운영 설정 버전(현재 버전 → 목표 버전 표시용). */
  fromVersion?: string;
  environment: string;
  version: string;
  changes: string;
  requestedAt: string;
  requestedBy: string;
  /** 과거 적용 근거는 유지하고 현재 인스턴스 조회 권한만 별도로 표시한다. */
  targets: readonly {id: string; boot: string; canViewInstance?: boolean}[];
  results: readonly NodeDeployment[];
  sample: boolean;
}
