import {
  DbLogCommand,
  DbLogError,
  DbLogLimits,
  DbLogPort,
  DbLogSnapshot,
  DbLogValues,
  RetentionImpact,
  retentionDigest,
  retentionShortened,
  validateDbLog
} from '../src/features/log-settings/model/db-policy';
/** I095/I097의 가상 활성값. 한도·키 준비는 검토 시나리오 값이며 실제 운영 승인값이 아니다. */
export const initialDbLog: DbLogValues = {
  mode: 'PLAIN',
  requestMode: 'PLAIN',
  responseMode: 'PLAIN',
  requestCapture: 'HEADER_BODY',
  responseCapture: 'HEADER_BODY',
  historyRetentionDays: 365,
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
  limits: () => DbLogLimits = () => ({maxRetentionDays: 365, maxHistoryRetentionDays: 3650, maxCaptureBytes: 1048576, keyReady: true}),
  today: () => Date = () => new Date()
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
      limits: {...limits()},
      // 검토 대역의 최근 정리 결과(실제 값은 서버 operation_job 기록). 상세 로그만 지우고 최소 거래 이력은 1년 미만이라 0건.
      cleanup: {
        lastRun: {at: `${day(-1)} 03:00`, node: 'JAG-01', result: '완료', historyRows: 0, detailRows: 1184302, batches: 119},
        nextRun: `${day(0)} 03:00`
      }
    };
  };
  // 대역의 일평균 적재량(검토용 가정값 · 화면 문구에 '예상'으로 표시). 실제 건수는 서버가 파티션 통계로 계산한다.
  const dailyHistory = 1200000,
    detailShare = 0.98;
  const day = (offset: number) => new Date(today().getTime() + offset * 86400000 + 9 * 3600000).toISOString().slice(0, 10);
  const span = (oldDays: number | null, newDays: number | null, share: number) => {
    if (newDays === null || (oldDays !== null && newDays >= oldDays)) return null;
    // 무기한이던 이력은 운영 시작일(대역: 2년 전)부터 남아 있다고 본다.
    const kept = oldDays === null ? 730 : oldDays;
    return {from: day(-kept), to: day(-newDays - 1), rows: Math.round((kept - newDays) * dailyHistory * share)};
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
      // 보존 단축은 저장 직전 미리보기와 같은 revision·값이어야 한다(확인한 삭제 범위와 실제 저장값 대조).
      if (retentionShortened(initialDbLog, cmd.values) && cmd.previewDigest !== retentionDigest(revision, cmd.values))
        throw new DbLogError(409, '보존 기간 단축은 확인한 삭제 대상과 저장값이 같아야 합니다. [저장]을 다시 눌러 삭제 대상을 확인하세요.');
      candidate = {...cmd.values};
      revision++;
      return read();
    },
    async previewRetention(cmd): Promise<RetentionImpact> {
      check(cmd, 'proc.read');
      const a = initialDbLog,
        v = cmd.values;
      return {
        history: span(a.historyRetentionDays, v.historyRetentionDays, 1),
        detail: span(a.retentionDays, v.retentionDays, detailShare),
        firstRun: `${day(0)} ${v.cleanupTime}`,
        digest: retentionDigest(revision, v)
      };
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
