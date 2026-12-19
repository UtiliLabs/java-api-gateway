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
export const modeLabel: Record<LogMode, string> = {OFF: '미저장', PLAIN: '평문', ENCRYPTED: '암호화'};
export const captureLabel: Record<Capture, string> = {
  NONE: '수집 안 함',
  HEADER: 'Header',
  BODY: 'Body',
  HEADER_BODY: 'Header / Body'
};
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
    'cleanupTime'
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
