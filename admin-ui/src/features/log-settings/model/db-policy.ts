
import {type LogMode, type Capture, type DbLogValues, type DbLogLimits, DbLogError} from '../../../shared/api/contracts/db-policy';
export {
  type LogMode,
  type Capture,
  type DbLogValues,
  type DbLogLimits,
  type DbLogCleanup,
  type RetentionImpact,
  type DbLogSnapshot,
  type DbLogCommand,
  type DbLogPort,
  DbLogError,
  unavailableDbLog
} from '../../../shared/api/contracts/db-policy';

/** 미리보기 기준 요약(검토 대역·서버 공통 규칙): revision과 두 보존 값이 같으면 같은 값. */
export const retentionDigest = (revision: number, v: Pick<DbLogValues, 'historyRetentionDays' | 'retentionDays'>) =>
  `r${revision}:h${v.historyRetentionDays ?? 'inf'}:d${v.retentionDays}`;
/** 보존 값 표시(무기한 포함). */
export const retentionLabel = (days: number | null) => (days === null ? '무기한 (자동 정리 안 함)' : `${days.toLocaleString('ko-KR')}일`);
/** 현재 적용값보다 짧아지는가(무기한 → 일수도 단축). 단축이면 저장 전에 예상 삭제 대상을 확인받는다. */
export function retentionShortened(active: DbLogValues, next: DbLogValues): boolean {
  const shorter = (a: number | null, b: number | null) => b !== null && (a === null || b < a);
  return shorter(active.historyRetentionDays, next.historyRetentionDays) || shorter(active.retentionDays, next.retentionDays);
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
