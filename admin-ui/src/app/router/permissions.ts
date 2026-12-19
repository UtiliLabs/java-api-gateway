/**
 * 메뉴·버튼 권한 카탈로그(04 U52). 어떤 메뉴에 어떤 행위(버튼 묶음)가 있는지와, 상세 조치 버튼이 어느 행위 권한에 속하는지를
 * 이 파일 한 곳에서 정한다. 권한 그룹별 부여 값은 코드가 아니라 [권한 그룹 관리]에서 저장한 DB 값이다(서버가 로그인 세션에 실효 권한으로 내려준다).
 *
 * 규칙
 * - 권한 키는 `메뉴 ID:행위`(예: `apis:status`). 그룹마다 키별 허용·거부·미부여를 두고(03 admin_role_permission),
 *   계정의 실효 권한 = 속한 그룹 허용의 합 − 거부(거부 우선, 기본 거부). 서버가 계산해 세션에 내려준다(AP03).
 * - 메뉴는 `view`가 있어야 보인다. 메뉴가 보여도 행위 권한이 없으면 버튼은 비활성이며 이유(필요한 권한 이름)를 보여 준다.
 * - 승인·동기화 권한은 바뀌는 대상 메뉴에 붙는다(예: `apis:approve`). [승인 관리]·[설정 동기화 관리]는 일하는 장소일 뿐이고,
 *   건마다 그 대상 메뉴의 권한으로 판단한다. 그래서 API 승인자와 보안 설정 승인자를 나눌 수 있다.
 * - 본인이 신청한 변경은 본인이 승인할 수 없다. 단, 시스템 관리자 자격이 있고 그 대상 승인 권한도 있으면 자체 승인할 수 있다(AP01).
 *   자격은 역할 이름이 아니라 서버가 세션에 내려준 값으로 판단한다.
 * - 화면의 활성·비활성은 안내이고 인가는 서버가 실행 직전에 다시 한다(AGENTS §3.4).
 */
import type {ActionSpec} from '../../shared/ui/forms/record-spec';
import {menu, screen} from './catalog';
import {recordSpecs} from './record-specs';
import {excelMode, excelNeedsReason} from '../../shared/config/excel-policy';

/** 행위 코드. 버튼은 모두 이 중 하나에 속한다. */
export type PermAction =
  | 'view'
  | 'edit'
  | 'status'
  | 'delete'
  | 'request'
  | 'approve'
  | 'sync'
  | 'operate'
  | 'export'
  | 'import'
  | 'sensitive';

/** 행위 이름과 어떤 버튼이 속하는지(권한 그룹 화면 열 머리·도움말·매뉴얼에 그대로 쓴다). */
export const permActions: readonly {readonly id: PermAction; readonly label: string; readonly buttons: string}[] = [
  {id: 'view', label: '조회', buttons: '메뉴 보기 · 목록 · 상세 · 점검·미리보기'},
  {id: 'edit', label: '등록·수정', buttons: '＋ 신규 등록 · 수정 · 복사 등록 · 신청 취소·재신청'},
  {id: 'status', label: '사용 중지', buttons: '사용 중지 · 사용 재개 · 차단'},
  {id: 'delete', label: '삭제', buttons: '삭제 · 폐기'},
  {id: 'request', label: '승인 신청', buttons: '검증 · 승인 신청'},
  {id: 'approve', label: '승인', buttons: '승인 · 반려 — 본인 신청은 시스템 관리자만 승인'},
  {id: 'sync', label: '동기화', buttons: '동기화 · 재적용 · 롤백'},
  {id: 'operate', label: '운영 조치', buttons: 'Drain·복귀 · 재처리 · 시험 발송 · 키 교체 · 토큰 폐기 · 잠금 해제 등'},
  {id: 'export', label: '엑셀 다운로드', buttons: '엑셀 다운로드'},
  {id: 'import', label: '엑셀 업로드', buttons: '엑셀 업로드'},
  {id: 'sensitive', label: '민감 정보', buttons: '원문 Header·Body · 개인정보 보기(사유 입력)'}
];
export const permLabel = (a: PermAction) => permActions.find(x => x.id === a)?.label ?? a;

/** 승인·동기화를 거쳐 인스턴스에 반영되는 설정 메뉴(승인 신청·승인·동기화 행위가 있다). */
export const lifecycleMenus: ReadonlySet<string> = new Set([
  'adapters', 'adapters-tgt', 'apis', 'traffic-control', 'value-extraction', 'value-validation', 'value-assignment',
  'communication-policies', 'response-mapping', 'auth-policies', 'scopes', 'clients', 'log-settings', 'common-codes', 'common-messages'
]);
/** 민감 정보 보기가 있는 메뉴(원문·개인정보). */
const sensitiveMenus = new Set(['transaction-logs', 'auth-history', 'tokens', 'admin-accounts', 'admin-audit']);
/** 화면 전용 조치가 있는 메뉴의 추가 행위(명세 조치가 아닌 전용 화면 버튼). */
const extraActions: Readonly<Record<string, readonly PermAction[]>> = {
  'admin-accounts': ['edit', 'status', 'delete', 'operate'],
  'menu-management': ['edit'],
  'approval-policies': ['edit'],
  'api-requests': ['approve'],
  'keys-certificates': ['status', 'delete'],
  notifications: ['status', 'delete'],
  'service-controls': ['operate']
};
/** 작업 장소 메뉴: 행위 권한은 건마다 대상 메뉴의 권한으로 판단하므로 자체 행위는 조회뿐이다. */
const workplaceMenus = new Set(['approvals', 'sync-management', 'dashboard']);

/** 상세 조치 ID → 행위. 화면별 예외는 `메뉴:조치` 키로 둔다. 없는 조치는 운영 조치로 본다(가장 보수적). */
const actionRights: Readonly<Record<string, PermAction>> = {
  verify: 'view', jwks: 'view', validate: 'view', preview: 'view', 'apply-status': 'view', revalidate: 'view', diff: 'view',
  'token-test': 'view', 'condition-test': 'view', diagnose: 'view',
  disable: 'status', enable: 'status', block: 'status',
  delete: 'delete', retire: 'delete', 'delete-draft': 'edit',
  withdraw: 'edit', resubmit: 'edit', stage: 'edit',
  reveal: 'sensitive',
  'deployment-history:rollback': 'sync', 'deployment-history:cancel': 'sync'
};

/** 상세 조치 버튼의 행위 권한. 화면 이동 버튼(route)은 이동한 화면이 다시 판단하므로 조회로 본다. */
export function actionPermission(screenId: string, a: Pick<ActionSpec, 'id' | 'route'>): PermAction {
  if (a.route) return 'view';
  return actionRights[screenId + ':' + a.id] ?? actionRights[a.id] ?? 'operate';
}

/** 메뉴에 실제로 있는 행위(권한 그룹 화면에서 체크할 수 있는 칸). 없는 행위는 칸을 비활성으로 둔다. */
export function menuActions(screenId: string): readonly PermAction[] {
  const set = new Set<PermAction>(['view']);
  if (workplaceMenus.has(screenId)) return [...set];
  const spec = recordSpecs[screenId];
  const s = screen(screenId);
  if (spec?.form || spec?.createVariants || s.editable) set.add('edit');
  for (const a of spec?.actions ?? []) set.add(actionPermission(screenId, a));
  if (screenId === 'notifications') for (const a of recordSpecs['notification-recipients']?.actions ?? []) set.add(actionPermission(screenId, a));
  if (lifecycleMenus.has(screenId)) ['edit', 'status', 'delete', 'request', 'approve', 'sync'].forEach(x => set.add(x as PermAction));
  for (const x of extraActions[screenId] ?? []) set.add(x);
  const excel = excelMode(screenId);
  if (excel !== 'none') set.add('export');
  if (excel === 'both') set.add('import');
  if (sensitiveMenus.has(screenId) || excelNeedsReason(screenId)) set.add('sensitive');
  return permActions.map(x => x.id).filter(x => set.has(x));
}

/** 권한 그룹 화면에 보이는 메뉴(카탈로그 순서). 하위 화면(파일 로그·수신 대상 등)은 상위 메뉴 권한을 쓴다. */
export const permissionMenus = () => menu.map(m => ({id: m.id, title: m.title, group: m.group, section: m.section, actions: menuActions(m.id)}));
/** 하위 화면 → 권한을 따르는 상위 메뉴. */
export const permissionOwner = (screenId: string) =>
  screenId === 'log-settings-file' ? 'log-settings' : screenId === 'notification-recipients' ? 'notifications' : screenId;

export const permKey = (screenId: string, a: PermAction) => permissionOwner(screenId) + ':' + a;
/** 모든 권한 키(시스템 관리자 그룹 = 전부). */
export const allPermissionKeys = () => permissionMenus().flatMap(m => m.actions.map(a => m.id + ':' + a));

/**
 * 로그인 세션의 실효 권한 판정기. permissions가 없으면(서버 미연결) 아무것도 허용하지 않는다.
 * why()는 버튼 비활성 이유 문구를 돌려준다(권한이 있으면 빈 문자열).
 */
export class Permissions {
  private readonly keys: ReadonlySet<string>;
  /** 시스템 관리자 자격(AP01): 대상 승인 권한이 있으면 본인 신청 건도 승인할 수 있다. */
  readonly selfApproval: boolean;
  constructor(keys: readonly string[] | undefined, selfApproval = false) {
    this.keys = new Set(keys ?? []);
    this.selfApproval = selfApproval;
  }
  can(screenId: string, a: PermAction): boolean {
    return this.keys.has(permKey(screenId, a));
  }
  why(screenId: string, a: PermAction): string {
    if (this.can(screenId, a)) return '';
    const owner = permissionOwner(screenId);
    return `권한 없음 · '${screen(owner).title} > ${permLabel(a)}' 권한이 필요합니다. [권한 그룹 관리]에서 부여합니다.`;
  }
}
