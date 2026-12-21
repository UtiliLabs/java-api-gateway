import type {RecordAuditMetadata} from '../src/shared/ui/tables/audit-columns';
import {logRegistrationScreens, managedAuditScreens} from '../src/shared/ui/tables/audit-columns';
import {historyContext} from './history-periods';
import {deploymentExamples} from './deployment-fixture';
/**
 * 검토 전용 등록·수정 감사 메타데이터. 서버 권위 값이 아니며 화면 배치·형식·정렬 검수에만 사용한다.
 * 같은 화면·식별자에는 항상 같은 값을 돌려주도록 결정적으로 생성한다(무작위·현재 시각 미사용).
 */
const actors = [
  ['admin', '시스템 관리자'],
  ['ops01', '김도현'],
  ['ops02', '이서연'],
  ['dev01', '강민준']
] as const;
/** 문자열 → 0 이상 정수(FNV-1a). 표본 분산용이며 보안 용도가 아니다. */
function seed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}
const pad = (n: number) => String(n).padStart(2, '0');
/** KST 고정 오프셋 ISO-8601 문자열. 기준일(2026-10-01 09:00 KST)에서 분 단위로 이동한다. */
function kst(minutes: number): string {
  const d = new Date(Date.UTC(2026, 9, 1, 0, 0, 0) + minutes * 60_000 + 9 * 3_600_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(
    d.getUTCMinutes()
  )}:${pad(d.getUTCSeconds())}+09:00`;
}
/**
 * 관리 대상 목록(04 감사 4열)의 표본 메타데이터. 수정 이력이 없는 행은 실제 저장 관례대로
 * 수정자·수정일시를 등록자·등록일시와 같게 둔다(빈 값 '—'를 만들지 않는다).
 */
export function managedAudit(screen: string, id: string): RecordAuditMetadata {
  const h = seed(screen + '|' + id);
  const created = (h % 50) * 1_440 + (h % 9) * 60 + (h % 47),
    creator = actors[h % actors.length];
  if (h % 5 === 0) {
    return {
      createdBy: creator[0],
      createdByName: creator[1],
      createdAt: kst(created),
      updatedBy: creator[0],
      updatedByName: creator[1],
      updatedAt: kst(created)
    };
  }
  const editor = actors[(h >>> 3) % actors.length],
    updated = created + 60 + ((h >>> 5) % 20) * 1_440 + ((h >>> 9) % 300);
  return {
    createdBy: creator[0],
    createdByName: creator[1],
    createdAt: kst(created),
    updatedBy: editor[0],
    updatedByName: editor[1],
    updatedAt: kst(updated)
  };
}
/** 로그성 목록의 DB 저장 시각. 발생(요청) 시각 직후에 저장된 것으로 두며, 원천 시각이 없으면 값을 만들지 않는다. */
export function storedAudit(screen: string, id: string): RecordAuditMetadata {
  const occurred =
    screen === 'deployment-history'
      ? deploymentExamples().find(e => e.id === id)?.requestedAt
      : historyContext(screen)?.timestamps?.[id];
  if (!occurred) return {};
  const t = Date.parse(occurred) + 1_000 + (seed(id) % 900);
  const d = new Date(t + 9 * 3_600_000);
  return {
    storedAt: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(
      d.getUTCMinutes()
    )}:${pad(d.getUTCSeconds())}+09:00`
  };
}
/** 화면별 감사 메타데이터 선택. 감사 열 대상이 아닌 화면은 undefined를 돌려준다. */
export function auditFor(screen: string, id: string): RecordAuditMetadata | undefined {
  if (managedAuditScreens.has(screen)) return managedAudit(screen, id);
  if (logRegistrationScreens.has(screen)) return storedAudit(screen, id);
  return undefined;
}
