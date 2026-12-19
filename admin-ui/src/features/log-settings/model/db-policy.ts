/** 01 LOG-003, 02 A.17 및 04 §10.1의 환경 공통 DB 로그 후보 계약. 저장과 적용은 분리한다. */
export type LogMode = 'OFF' | 'PLAIN' | 'ENCRYPTED';
export type Capture = 'NONE' | 'HEADER' | 'BODY' | 'HEADER_BODY';
export interface DbLogValues {
  mode: LogMode;
  requestMode: LogMode;
  responseMode: LogMode;
  requestCapture: Capture;
  responseCapture: Capture;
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
  maxRetentionDays: number;
  maxCaptureBytes: number;
  keyReady: boolean;
}
export interface DbLogSnapshot {
  id: 'LOG-DEFAULT';
  revision: number;
  active: DbLogValues;
  candidate: DbLogValues | null;
  permissions: readonly string[];
  limits: DbLogLimits;
}
export interface DbLogCommand {
  revision: number;
  values: DbLogValues;
}
export interface DbLogPort {
  read(): Promise<DbLogSnapshot>;
  validate(command: DbLogCommand): Promise<void>;
  save(command: DbLogCommand): Promise<DbLogSnapshot>;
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
    !Number.isSafeInteger(limits.maxCaptureBytes) ||
    limits.maxCaptureBytes < 1
  )
    throw new DbLogError(503, '허용 한도를 확인하지 못했습니다.');
  if (
    !Number.isSafeInteger(values.retentionDays) ||
    values.retentionDays < 1 ||
    values.retentionDays > limits.maxRetentionDays
  )
    throw new DbLogError(422, '보존 기간을 허용 범위 내 정수로 입력하세요.');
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
  }
};
