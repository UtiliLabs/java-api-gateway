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
export interface DbLogSnapshot {
  id: 'LOG-DEFAULT';
  revision: number;
  active: DbLogValues;
  candidate: DbLogValues | null;
  permissions: readonly string[];
  limits: DbLogLimits;
  cleanup?: DbLogCleanup;
}
export interface DbLogCommand {
  revision: number;
  values: DbLogValues;
  /** 보존 단축 저장일 때 확인한 미리보기의 digest. 없거나 다르면 서버가 409로 거절한다. */
  previewDigest?: string;
}
/** 미리보기 기준 요약(검토 대역·서버 공통 규칙): revision과 두 보존 값이 같으면 같은 값. */
export const retentionDigest = (revision: number, v: Pick<DbLogValues, 'historyRetentionDays' | 'retentionDays'>) =>
  `r${revision}:h${v.historyRetentionDays ?? 'inf'}:d${v.retentionDays}`;
export interface DbLogPort {
  read(): Promise<DbLogSnapshot>;
  validate(command: DbLogCommand): Promise<void>;
  save(command: DbLogCommand): Promise<DbLogSnapshot>;
  /** 저장 전 영향 미리보기(무부작용). 현재 적용값보다 짧아지는 보존 항목의 예상 삭제 기간·건수를 돌려준다. */
  previewRetention(command: DbLogCommand): Promise<RetentionImpact>;
}
/** 보존 값 표시(무기한 포함). */
export const retentionLabel = (days: number | null) => (days === null ? '무기한 (자동 정리 안 함)' : `${days.toLocaleString('ko-KR')}일`);
/** 현재 적용값보다 짧아지는가(무기한 → 일수도 단축). 단축이면 저장 전에 예상 삭제 대상을 확인받는다. */
export function retentionShortened(active: DbLogValues, next: DbLogValues): boolean {
  const shorter = (a: number | null, b: number | null) => b !== null && (a === null || b < a);
  return shorter(active.historyRetentionDays, next.historyRetentionDays) || shorter(active.retentionDays, next.retentionDays);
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
export const logModes: LogMode[] = ['OFF', 'PLAIN', 'ENCRYPTED'];
export const captures: Capture[] = ['NONE', 'HEADER', 'BODY', 'HEADER_BODY'];
export const modeLabel: Record<LogMode, string> = {OFF: '저장 안 함', PLAIN: '평문', ENCRYPTED: '암호화'};
export const captureLabel: Record<Capture, string> = {
  NONE: '수집 안 함',
  HEADER: 'Header',
  BODY: 'Body',
  HEADER_BODY: 'Header / Body'
};
/** 저널 적재 설정 허용 범위. 서버 권위 검증과 같은 값이며 기본값은 P07 PoC 확정 전 초기값이다(04 U59). */
export const journalLimits = {
  loadIntervalSec: [1, 60],
  loadBatchRows: [100, 10000],
  loadDelayWarnSec: [30, 3600],
  journalWarnPct: [50, 80],
  journalCriticalPct: [60, 95]
} as const;
/** 상위 OFF/ENCRYPTED 우선순위. 방향별 OFF는 암호화 상위에서도 유지된다. */
export function effectiveMode(common: LogMode, direction: LogMode): LogMode {
  return common === 'OFF' || direction === 'OFF' ? 'OFF' : common === 'ENCRYPTED' ? 'ENCRYPTED' : direction;
}
/** 저장 허용 범위는 별도 권위 정책이 결정한다. 여기서는 형식·실효 모드와 주입된 한도만 검증한다. */
export function validateDbLog(values: DbLogValues, limits: DbLogLimits): void {
  const allowed = [
    'mode',
    'requestMode',
    'responseMode',
    'requestCapture',
    'responseCapture',
    'historyRetentionDays',
    'retentionDays',
    'maxBytes',
    'cleanupTime',
    'loadIntervalSec',
    'loadBatchRows',
    'loadDelayWarnSec',
    'journalWarnPct',
    'journalCriticalPct'
  ];
  if (Object.keys(values).length !== allowed.length || Object.keys(values).some(k => !allowed.includes(k)))
    throw new DbLogError(422, '허용되지 않은 설정 항목입니다.');
  if (
    ![values.mode, values.requestMode, values.responseMode].every(v => logModes.includes(v)) ||
    ![values.requestCapture, values.responseCapture].every(v => captures.includes(v))
  )
    throw new DbLogError(422, '저장 방식 또는 수집 범위를 확인하세요.');
  if (
    !Number.isSafeInteger(limits.maxRetentionDays) ||
    limits.maxRetentionDays < 1 ||
    !Number.isSafeInteger(limits.maxHistoryRetentionDays) ||
    limits.maxHistoryRetentionDays < 1 ||
    !Number.isSafeInteger(limits.maxCaptureBytes) ||
    limits.maxCaptureBytes < 1
  )
    throw new DbLogError(503, '허용 한도를 확인하지 못했습니다.');
  if (
    !Number.isSafeInteger(values.retentionDays) ||
    values.retentionDays < 1 ||
    values.retentionDays > limits.maxRetentionDays
  )
    throw new DbLogError(422, `상세 로그 보존을 1~${limits.maxRetentionDays}일 정수로 입력하세요.`);
  const h = values.historyRetentionDays;
  if (h !== null && (!Number.isSafeInteger(h) || h < 1 || h > limits.maxHistoryRetentionDays))
    throw new DbLogError(422, `최소 거래 이력 보존을 1~${limits.maxHistoryRetentionDays}일 정수로 입력하거나 무기한을 고르세요.`);
  // 상세 로그만 남고 거래 이력이 사라지면 상세를 찾을 길이 없다 — 상세 보존은 이력 보존을 넘지 않는다.
  if (h !== null && values.retentionDays > h)
    throw new DbLogError(422, '상세 로그 보존은 최소 거래 이력 보존보다 길 수 없습니다.');
  if (!Number.isSafeInteger(values.maxBytes) || values.maxBytes < 1 || values.maxBytes > limits.maxCaptureBytes)
    throw new DbLogError(422, '최대 수집 크기를 허용 범위 내 byte 정수로 입력하세요.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(values.cleanupTime))
    throw new DbLogError(422, '정리 시간을 HH:mm 형식으로 입력하세요.');
  for (const [k, [lo, hi]] of Object.entries(journalLimits) as [keyof typeof journalLimits, readonly [number, number]][])
    if (!Number.isSafeInteger(values[k]) || values[k] < lo || values[k] > hi)
      throw new DbLogError(422, `적재·저널 설정을 허용 범위(${lo}~${hi}) 내 정수로 입력하세요.`);
  // 위험 임계는 경고보다 최소 5%p 높아야 경고 후 대응할 시간이 생긴다.
  if (values.journalCriticalPct < values.journalWarnPct + 5)
    throw new DbLogError(422, '저널 위험 임계는 경고 임계보다 5%p 이상 높아야 합니다.');
  // 지연 경보가 적재 주기의 3배보다 짧으면 정상 적재도 지연으로 오인한다.
  if (values.loadDelayWarnSec < values.loadIntervalSec * 3)
    throw new DbLogError(422, '적재 지연 경보는 적재 주기의 3배 이상이어야 합니다.');
  if (
    limits.keyReady !== true &&
    (values.mode === 'ENCRYPTED' ||
      [values.requestMode, values.responseMode].some(m => effectiveMode(values.mode, m) === 'ENCRYPTED'))
  )
    throw new DbLogError(422, '암호화 키 준비 상태를 확인하세요.');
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
