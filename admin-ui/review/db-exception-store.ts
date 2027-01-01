import {DbLogError, DbLogPort, modeLabel} from '../src/features/log-settings/model/db-policy';
import {
  DbExceptionPort,
  ExceptionCommand,
  ExceptionRecord,
  ExceptionSnapshot,
  ExceptionTarget,
  validateException,
  effectiveException
} from '../src/features/log-settings/model/db-exception';
import {uiCodeRows} from './code-groups-seed';
/** 적용 범위 코드의 표시 이름(목록 '범위' 열). */
const scopeName = (kind: string) => uiCodeRows.find(r => r[0] === 'LOG_SCOPE' && r[1] === kind)?.[2] || kind;
/** 검토용 후보 저장소. 실제 활성 예외나 운영 적용을 생성하지 않는다. */
export function createDbExceptionStore(
  assertSession: () => void,
  common: DbLogPort & {currentRevision(): number},
  targets: () => readonly ExceptionTarget[],
  permissions: () => readonly string[] = () => ['proc.read', 'proc.create', 'proc.edit', 'proc.validate']
): DbExceptionPort & {reset(): void; listRows(): Promise<string[][]>} {
  let revision = 1,
    records: ExceptionRecord[] = [];
  const permit = (p: string) => {
    assertSession();
    if (!permissions().includes('proc.read') || !permissions().includes(p))
      throw new DbLogError(403, 'DB 예외 정책 권한이 없습니다.');
  };
  const read = async (): Promise<ExceptionSnapshot> => {
    permit('proc.read');
    const c = await common.read();
    permit('proc.read');
    return {
      common: c,
      revision,
      permissions: [...permissions()],
      targets: targets().map(t => ({...t})),
      records: records.map(r => ({revision: r.revision, values: {...r.values}}))
    };
  };
  const check = async (cmd: ExceptionCommand, validation: boolean) => {
    const p = cmd.previousId === null ? 'proc.create' : 'proc.edit';
    permit(p);
    if (validation) permit('proc.validate');
    const s = await read();
    permit(p);
    if (validation) permit('proc.validate');
    validateException(cmd, s);
    return s;
  };
  return {
    read,
    async validate(cmd) {
      await check(cmd, true);
    },
    async save(cmd) {
      const safe = {...cmd, values: {...cmd.values}};
      const s = await check(safe, false);
      /* await 이후 다른 저장·권한 변경을 재확인한다. */ permit(safe.previousId === null ? 'proc.create' : 'proc.edit');
      if (s.revision !== revision || safe.commonRevision !== common.currentRevision())
        throw new DbLogError(409, '예외 정책이 그 사이 바뀌었습니다. 다시 조회하세요.');
      const next = {revision: revision + 1, values: {...safe.values}};
      records =
        safe.previousId === null ? [...records, next] : records.map(r => (r.values.id === safe.previousId ? next : r));
      revision++;
      return read();
    },
    reset() {
      revision = 1;
      records = [];
    },
    async listRows() {
      const s = await read();
      return s.records.map(r => {
        const {request, response, resolved} = effectiveException(r.values, s.common);
        return [
          r.values.id,
          `${scopeName(r.values.kind)} · ${r.values.targetId}`,
          `${modeLabel[request]} / ${modeLabel[response]}`,
          `상세 ${resolved.retentionDays}일`,
          resolved.cleanupTime,
          '변경 저장'
        ];
      });
    }
  };
}
