/**
 * 업무 상세 읽기 모델의 진입점(검토 대역, 운영 번들 제외). 메뉴 ID로 상세 생성 함수를 고르기만 한다.
 * 상세 내용은 메뉴 묶음별 파일이 만든다: security-detail · policy-detail · transaction-detail · execution-detail · operation-detail · ops-detail.
 * (거래·Adapter 상세는 설정 화면 DesignWorkspace와 protocol-detail이 맡는다.)
 * 실제 제품은 관리 API가 권한·마스킹을 적용해 같은 형태(DetailView)를 준다.
 */
import {latestAppliedVersion} from '../src/features/deployment-history/model/deployment-display';
import type {AccountSecurity} from '../src/features/admin-accounts/model/admin-account-contract';
import type {DetailView} from '../src/shared/ui/pages/detail-view';
import type {Row, Rows, ValueReader} from './detail-parts';
import {calendarDetail, executionDetail, jobDetail, scheduleDetail} from './execution-detail';
import {recipientRows} from './notification-recipients';
import {accountDetail, auditEventDetail, instanceDetail, roleGroupDetail, serviceControlDetail, transferDetail, type GrantReader} from './operation-detail';
import {fileLogDetail, notificationRuleDetail, recipientDetail} from './ops-detail';
import {communicationDetail, policyDetail} from './policy-detail';
import {authEventDetail, authPolicyDetail, clientDetail, keyDetail, scopeDetail, tokenDetail} from './security-detail';
import {transactionDetail} from './transaction-detail';

export type {GrantReader};
export function createDetailReader(
  rows: () => Rows,
  /** 현재 운영 값(적용 전 변경은 섞지 않는다). */
  values: ValueReader,
  accountSecurity?: (id: string) => AccountSecurity | null,
  /** 권한 그룹별 허용·거부(계정 상세의 '쓸 수 있는 메뉴·버튼'). */
  grants?: GrantReader
) {
  const build = (screen: string, r: Row, d: Rows): DetailView | null => {
    const v = values(screen, r[0]) || {};
    switch (screen) {
      case 'clients': return clientDetail(r, d, v);
      case 'auth-policies': return authPolicyDetail(r, d, v, values);
      case 'scopes': return scopeDetail(r, d, v, values);
      case 'keys-certificates': return keyDetail(r, v);
      case 'tokens': return tokenDetail(r);
      case 'auth-history': return authEventDetail(r, d);
      case 'transaction-logs': return transactionDetail(r, d);
      case 'value-extraction':
      case 'value-validation':
      case 'value-assignment':
      case 'response-mapping':
      case 'traffic-control': return policyDetail(screen, r, d);
      case 'communication-policies': return communicationDetail(r, d, v);
      // 운영 설정 버전 = 적용 이력에서 실제로 적용된 최신 버전(예약·취소 제외).
      case 'instances': return instanceDetail(r, d, latestAppliedVersion(d['deployment-history'] || []));
      case 'service-controls': return serviceControlDetail(r, d, v);
      case 'admin-accounts': return accountDetail(r, d, accountSecurity?.(r[0]) || null, grants);
      case 'role-groups': return roleGroupDetail(r, d, v);
      case 'config-transfer': return transferDetail(r);
      case 'admin-audit': return auditEventDetail(r, d);
      case 'log-settings-file': return fileLogDetail(r, v);
      case 'notifications': return notificationRuleDetail(r, v);
      case 'notification-recipients': return recipientDetail(r, d, v);
      case 'jobs': return jobDetail(r, d, v);
      case 'schedules': return scheduleDetail(r, d, v);
      case 'calendars': return calendarDetail(r, d, v);
      case 'executions': return executionDetail(r, d);
      default: return null;
    }
  };
  return async (screen: string, id: string): Promise<DetailView | null> => {
    const d = rows();
    const r = (screen === 'notification-recipients' ? recipientRows : d[screen] || []).find(x => x[0] === id);
    return r ? build(screen, r, d) : null;
  };
}
