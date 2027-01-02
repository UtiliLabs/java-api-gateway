/**
 * 01 LOG-003, 02 A.17 및 04 §10.1의 환경 공통 DB 로그 후보 계약. 저장과 적용은 분리한다.
 * 04 U81: 저장 방식(OFF/PLAIN/ENCRYPTED)은 **선택 상세 로그**(Header·Body·추출값·단계 진단·기타 상세)에만 적용한다.
 * 최소 거래 이력(거래 ID·코드, 실행 종류, 시작·종료, 소요, 결과·오류 코드, 인스턴스, 실제 SRC·TGT 통신 설정, 실행 ID,
 * 원거래 연결)은 모드와 무관하게 항상 내구 경로(노드 저널 → DB 일괄 적재)로 기록되어 거래 로그·통계의 원천이 된다.
 * 04 U84: 보존·정리는 **최소 거래 이력**(1~3650일 또는 무기한)과 **상세 로그**(1~365일)를 독립 관리한다. 무기한은 최소 거래 이력에만
 * 허용하고 기본값이 아니다. 상세 로그 정리는 최소 거래 이력·통계·추적에 영향을 주지 않으며, 감사 이력·비동기 처리 상태·미확정 거래·
 * 중복 방지 데이터는 이 정책으로 삭제하지 않는다(각자 소유 정책). 정리는 환경별 1회(작업 잠금)·분할 삭제로 실행한다.
 */
export type LogMode = 'OFF' | 'PLAIN' | 'ENCRYPTED';
export type Capture = 'NONE' | 'HEADER' | 'BODY' | 'HEADER_BODY';
export interface DbLogValues {
  mode: LogMode;
  requestMode: LogMode;
  responseMode: LogMode;
  requestCapture: Capture;
  responseCapture: Capture;
  /** 최소 거래 이력 보존(일). null = 무기한(자동 정리 안 함, 04 U84 — 최소 거래 이력에만 허용, 기본값 아님). */
  historyRetentionDays: number | null;
  /** 상세 로그(Header·Body·추출값·단계 진단) 보존(일). 최소 거래 이력 보존보다 길 수 없다. */
  retentionDays: number;
  maxBytes: number;
  cleanupTime: string;
  /** 거래 기록 저널 → DB 일괄 적재 주기(초). 04 U59, runtime-architecture §5. */
  loadIntervalSec: number;
  /** 한 번의 DB transaction에 적재하는 최대 기록 수. */
  loadBatchRows: number;
  /** 가장 오래된 미적재 기록이 이 시간(초)을 넘으면 '적재 지연' 경보. */
  loadDelayWarnSec: number;
  /** 저널 저장소 사용률 경고(%) — 알림만 발생. */
  journalWarnPct: number;
  /** 저널 저장소 사용률 위험(%) — 준비 상태 DOWN, 신규 거래 503(유실 대신 거절). */
  journalCriticalPct: number;
}
export interface DbLogLimits {
  /** 상세 로그 보존 최대(일). */
  maxRetentionDays: number;
  /** 최소 거래 이력 보존 최대(일, 무기한 제외). */
  maxHistoryRetentionDays: number;
  maxCaptureBytes: number;
  keyReady: boolean;
}
/** 보존 정리 작업의 최근·다음 실행(서버 operation_job 기준, 환경별 1회). */
export interface DbLogCleanup {
  /** 최근 실행 시각(KST)과 실행 인스턴스. 실행 이력이 없으면 null. */
  lastRun: {at: string; node: string; result: string; historyRows: number; detailRows: number; batches: number} | null;
  /** 다음 예정 시각(KST). 무기한·대상 없음이어도 상세 로그 정리는 예정된다. */
  nextRun: string;
}
/** 보존 기간 단축 시 예상 삭제 대상(서버가 현재 데이터로 계산한 예상치). 단축이 아닌 항목은 null. */
export interface RetentionImpact {
  history: {from: string; to: string; rows: number} | null;
  detail: {from: string; to: string; rows: number} | null;
  /** 첫 정리 예정 시각과 분할 처리 안내. */
  firstRun: string;
  /**
   * 미리보기 기준(설정 revision·보존 값) 요약값. 보존 단축 저장은 이 값을 함께 보내고, 서버는 저장 직전 다시 계산해
   * 다르면 409로 다시 확인받는다(의견서 P1: 미리보기와 저장값 대조).
   */
  digest: string;
}
/** 확인 창을 열 때 서버가 계산한 결재 조건과 같은 입력의 검증 증거다. */
export interface LogDecision {
  evidence:import('./value-item').ValueEvidence;
  reason:string;
  immediate:boolean;
}
export interface DbLogSnapshot {
  result?:string;
  sync?:boolean;
  id: 'LOG-DEFAULT';
  revision: number;
  active: DbLogValues;
  candidate: DbLogValues | null;
  permissions: readonly string[];
  limits: DbLogLimits;
  cleanup?: DbLogCleanup;
}
export interface DbLogCommand {
  decision?:LogDecision;
  revision: number;
  values: DbLogValues;
  /** 보존 단축 저장일 때 확인한 미리보기의 digest. 없거나 다르면 서버가 409로 거절한다. */
  previewDigest?: string;
}
export interface DbLogPort {
  prepare?(command: DbLogCommand): Promise<LogDecision>;
  read(): Promise<DbLogSnapshot>;
  validate(command: DbLogCommand): Promise<void>;
  save(command: DbLogCommand): Promise<DbLogSnapshot>;
  /** 저장 전 영향 미리보기(무부작용). 현재 적용값보다 짧아지는 보존 항목의 예상 삭제 기간·건수를 돌려준다. */
  previewRetention(command: DbLogCommand): Promise<RetentionImpact>;
}
export class DbLogError extends Error {
  constructor(
    readonly status: 403 | 409 | 422 | 503,
    message: string
  ) {
    super(message);
    this.name = 'DbLogError';
  }
}
export const unavailableDbLog: DbLogPort = {
  async read() {
    throw new DbLogError(503, 'DB 로그 정책 조회 API 미연결');
  },
  async validate() {
    throw new DbLogError(503, 'DB 로그 정책 검증 API 미연결');
  },
  async save() {
    throw new DbLogError(503, 'DB 로그 정책 저장 API 미연결');
  },
  async previewRetention() {
    throw new DbLogError(503, 'DB 로그 보존 영향 조회 API 미연결');
  }
};
