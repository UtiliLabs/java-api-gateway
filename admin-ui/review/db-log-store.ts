import {
  DbLogCommand,
  DbLogError,
  DbLogLimits,
  DbLogPort,
  DbLogSnapshot,
  DbLogValues,
  validateDbLog
} from '../src/features/log-settings/model/db-policy';
/** I095/I097의 가상 활성값. 한도·키 준비는 검토 시나리오 값이며 실제 운영 승인값이 아니다. */
export const initialDbLog: DbLogValues = {
  mode: 'PLAIN',
  requestMode: 'PLAIN',
  responseMode: 'PLAIN',
  requestCapture: 'HEADER_BODY',
  responseCapture: 'HEADER_BODY',
  retentionDays: 30,
  maxBytes: 65536,
  cleanupTime: '03:00',
  loadIntervalSec: 5,
  loadBatchRows: 1000,
  loadDelayWarnSec: 60,
  journalWarnPct: 70,
  journalCriticalPct: 85
};
export function createDbLogStore(
  assertSession: () => void,
  permissions: () => readonly string[] = () => ['proc.read', 'proc.edit', 'proc.validate'],
  limits: () => DbLogLimits = () => ({maxRetentionDays: 365, maxCaptureBytes: 1048576, keyReady: true})
): DbLogPort & {reset(): void; currentRevision(): number} {
  let revision = 1,
    candidate: DbLogValues | null = null;
  const permit = (p: string) => {
    assertSession();
    const current = permissions();
    if (!current.includes('proc.read') || !current.includes(p))
      throw new DbLogError(403, 'DB 로그 정책 권한이 없습니다.');
  };
  const read = (): DbLogSnapshot => {
    permit('proc.read');
    return {
      id: 'LOG-DEFAULT',
      revision,
      active: {...initialDbLog},
      candidate: candidate ? {...candidate} : null,
      permissions: [...permissions()],
      limits: {...limits()}
    };
  };
  const check = (cmd: DbLogCommand, permission: string) => {
    permit(permission);
    if (cmd.revision !== revision) throw new DbLogError(409, '설정이 변경되었습니다. 최신 후보를 확인하세요.');
    validateDbLog(cmd.values, limits());
  };
  // 검증은 무부작용, 저장은 후보만 생성한다. 활성 설정과 기존 기록을 변경하는 경로가 없다.
  return {
    async read() {
      return read();
    },
    async validate(cmd) {
      check(cmd, 'proc.validate');
    },
    async save(cmd) {
      check(cmd, 'proc.edit');
      candidate = {...cmd.values};
      revision++;
      return read();
    },
    currentRevision() {
      return revision;
    },
    reset() {
      revision = 1;
      candidate = null;
    }
  };
}
