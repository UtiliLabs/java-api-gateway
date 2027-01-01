import type {UiPort} from '../../../shared/api/ui-port';
import {ApiFailure, route, type AdminHttp} from '../../../shared/api/http/admin-http';
import type {ListSource} from '../../../shared/api/http/list-http';
import {codeName} from '../../../shared/codes/built-in-codes';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';
import type {DetailView} from '../../../shared/ui/pages/detail-view';

/** 저장 시점에 서버가 공개 가능한 범위로 줄인 작업 이력이다. */
interface AuditEvent {
  id: string;
  occurredAt: string;
  storedAt: string;
  actor: string | null;
  action: string;
  targetType: string;
  target: string | null;
  outcome: string;
  code: string | null;
  reason: string | null;
  summary: string | null;
  changes: readonly {field: string; before: string | null; after: string | null}[];
  correlation: string | null;
  approval: string | null;
  job: string | null;
  deployment: string | null;
  environment: string;
}
const item = (e: AuditEvent) => ({
  row: [e.id, formatTimestamp(e.occurredAt), e.actor || '시스템', codeName('AUDIT_ACTION', e.action),
    e.target || '—', codeName('AUDIT_RESULT', e.outcome)],
  audit: {storedAt: e.storedAt}
});

function detail(e: AuditEvent): DetailView {
  const [id, when, actor, action, target, outcome] = item(e).row;
  return {
    title: `${action} · ${id}`,
    sections: [
      {title: '기본 정보', fields: [
        ['감사 ID', id], ['발생일시', when], ['행위자', actor], ['행위', {status: action, group: 'AUDIT_ACTION', plain: true}],
        ['대상 유형', e.targetType], ['대상 ID', target], ['결과', {status: outcome, group: 'AUDIT_RESULT'}],
        ['오류 코드', e.code || '—'], ['사유', e.reason || '—'], ['요약', e.summary || '—']
      ]},
      ...(e.changes.length ? [{title: '변경 내용', table: {
        columns: ['항목', '변경 전', '변경 후'],
        rows: e.changes.map(c => [c.field, c.before ?? '—', c.after ?? '—'])
      }}] : []),
      {title: '연관 정보', fields: [
        ['환경', codeName('ENV', e.environment)], ['추적 ID', e.correlation || '—'],
        ['승인 ID', e.approval || '—'], ['작업 ID', e.job || '—'], ['적용 ID', e.deployment || '—'],
        ['등록일시', formatTimestamp(e.storedAt)]
      ]}
    ]
  };
}

/** 기간 검색과 단건 조회를 구분한다. 단건은 현재 환경의 감사 ID로만 서버에 요청한다. */
export function adminAuditApi(http: AdminHttp): Pick<UiPort, 'historyContext' | 'readDetail'> & {source: ListSource<AuditEvent>} {
  const find = (id: string) => http.get<AuditEvent>(route`audit-events/${id}`);
  const now = () => new Date(http.now().getTime() + 9 * 3_600_000).toISOString().slice(0, 19);
  return {
    source: {
      path: 'audit-events', item, find: async id => item(await find(id)),
      fields: {
        '감사 ID': {key: 'id'}, '발생일시': {key: 'occurredAt'}, '행위자': {key: 'actor', sortable: false},
        '행위': {key: 'action', code: 'AUDIT_ACTION'}, '대상 ID': {key: 'target'},
        '결과': {key: 'outcome', code: 'AUDIT_RESULT'}, '등록일시': {key: 'storedAt'}
      }
    },
    async historyContext(screen) {
      return screen === 'admin-audit' ? {screen, now, anchor: now(), timestamps: {}} : null;
    },
    async readDetail(screen, id) {
      if (screen !== 'admin-audit') return null;
      try {
        return detail(await find(id));
      } catch (e) {
        if (e instanceof ApiFailure && e.status === 404) return null;
        throw e instanceof ApiFailure ? new Error(e.summary) : e;
      }
    }
  };
}
