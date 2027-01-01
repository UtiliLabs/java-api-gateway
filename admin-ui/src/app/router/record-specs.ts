export {cronProblem} from '../../shared/config/schedule-cron';
export type {ActionSpec} from '../../shared/ui/forms/record-spec';
import type {ScreenSpec} from '../../shared/ui/forms/record-spec';
export {processSources, processTargets, processType, targetSource, internalRunBlock, secretLiteral} from './menus/execution/process-fields';
import {clients} from './menus/security/clients-record';
import {scopes} from './menus/security/scopes-record';
import {authPolicies} from './menus/security/auth-policies-record';
import {fileLogs} from './menus/operations/log-settings-file-record';
import {keys} from './menus/security/keys-certificates-record';
import {tokens} from './menus/security/tokens-record';
import {communication} from './menus/policy/communication-policies-record';
import {notifications} from './menus/operations/notifications-record';
import {recipients} from './menus/operations/notification-recipients-record';
import {serviceControls} from './menus/operations/service-controls-record';
import {transactions} from './menus/history/transaction-logs-record';
import {transfer} from './menus/deployment/config-transfer-record';
import {instances} from './menus/operations/instances-record';
import {apiRequests} from './menus/gateway/api-requests-record';
import {deployments} from './menus/deployment/deployment-history-record';
import {roleGroups} from './menus/administration/role-groups-record';
import {jobs} from './menus/execution/jobs-record';
import {schedules} from './menus/execution/schedules-record';
import {calendars} from './menus/execution/calendars-record';
import {executions} from './menus/execution/executions-record';

/**
 * 메뉴별 등록 양식·상세 조치 명세(02 부록 A 버튼·행위 계약 · UI-xx 세부 입력 계약 원천).
 * 원천 ID: Client UI-15 · Scope UI-40-02 · 인증 정책 UI-40-01/41-01 · 키·인증서 A.08 · 통신·비동기 UI-28 ·
 * 알림 UI-32/33 · 서비스 통제 UI-35 · 토큰 UI-16 · 거래 로그 UI-27/29 · 설정 이관 UI-26 ·
 * 거래 실행 관리(처리 단계 거래·스케줄·캘린더·실행 현황, 04 U69).
 * 버튼 이름·확인창 제목·결과 문구는 같은 이름을 쓰고 화면별 별칭을 만들지 않는다.
 */
export const recordSpecs: Readonly<Record<string, ScreenSpec>> = {
  instances,
  clients,
  scopes,
  'auth-policies': authPolicies,
  'keys-certificates': keys,
  'log-settings-file': fileLogs,
  tokens,
  'communication-policies': communication,
  notifications,
  'notification-recipients': recipients,
  'service-controls': serviceControls,
  'transaction-logs': transactions,
  'config-transfer': transfer,
  'api-requests': apiRequests,
  'deployment-history': deployments,
  'role-groups': roleGroups,
  jobs,
  schedules,
  calendars,
  executions
};
