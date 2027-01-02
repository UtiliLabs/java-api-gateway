import {UiPort} from '../../shared/api/ui-port';
import {RecordActions} from '../../shared/ui/pages/RecordActions';
import {routeTarget} from '../../shared/ui/forms/record-spec';
import {recordSpecs} from './record-specs';
import {Permissions, actionPermission} from './permissions';
import {PermissionMatrix} from '../../features/admin-accounts/components/PermissionMatrix';
import type {ReviewDesign} from '../shell/workspace-state';
import type {createNavigation} from './workspace-navigation';
/** 메뉴별 등록 명세와 상세 조치의 연결부다. 등록 화면과 목록이 같은 권한·이탈 가드를 사용한다. */
export function bindRecordActions(
  port: UiPort,
  reviewDesign: ReviewDesign | undefined,
  {route, openSpecForm, recordChanged}: Pick<ReturnType<typeof createNavigation>, "route" | "openSpecForm" | "recordChanged">,
  guard: (dirty: boolean, saving: boolean) => void,
  requestLeave: (run: () => void) => void
) {
  /** 상세 맨 위 '변경 중인 내용'(저장 → 승인 → 적용을 거치는 메뉴). 진행 중인 변경이 없으면 아무것도 그리지 않는다. */
  const changeOf = (screenId: string, permissions: Permissions, user: string) => {
    const design = port.review ? reviewDesign : undefined;
    const DesignView = design?.View;
    if (!DesignView || !design?.lifecycle?.(screenId)) return undefined;
    return (row: readonly string[]) => (
      <DesignView
        key={'change:' + row[0]}
        embedded="change"
        permissions={permissions}
        user={user}
        id={screenId}
        active
        selectedRow={row}
        route={route}
        onChanged={recordChanged}
        onGuard={guard}
        requestLeave={requestLeave}
      />
    );
  };
  /**
   * 명세 기반 등록·조치 연결(02 부록 A). 목록 등록 버튼과 상세 '업무 조치'(명세 조치 + 승인·적용)를 한 곳에서 조립한다.
   * 알림 설정 관리처럼 한 메뉴에 여러 목록(수신 대상·발송 규칙)이 있어도 같은 방식으로 붙인다.
   */
  const specHooks = (screenId: string, permissions: Permissions, user: string) => {
    const spec = recordSpecs[screenId];
    const records = port.records;
    if (!spec || !records) return {};
    const design = port.review ? reviewDesign : undefined;
    const DesignView = design?.View;
    // 저장 → 승인 → 적용을 거치는 메뉴: 진행 중인 변경은 상세 맨 위에, 사용 중지·삭제는 '업무 조치' 표에 줄로 이어 붙인다.
    const lifecycle = !!DesignView && !!design?.lifecycle?.(screenId);
    const change = (row: readonly string[]) => (lifecycle ? design?.change?.(screenId, row[0]) : null);
    return {
      detailChange: changeOf(screenId, permissions, user),
      // 등록 권한이 없으면 신규 등록 버튼 자체를 두지 않는다(04 U88).
      createActions:
        spec.form && spec.createVariants && permissions.can(screenId, 'edit')
          ? spec.createVariants.map(v => ({
              label: v.label,
              danger: v.danger,
              maintenance: screenId==='service-controls' && v.preset?.type==='점검 제한',
              run: () => openSpecForm({screen: screenId, intent: 'create', variant: v})
            }))
          : undefined,
      onCreate: spec.form && permissions.can(screenId, 'edit') ? () => openSpecForm({screen: screenId, intent: 'create'}) : undefined,
      // 권한 그룹은 메뉴·버튼 권한 표가 이 화면의 핵심이라 업무 내용 자리에 둔다(04 U85).
      detailContent:
        screenId === 'role-groups' && port.roleGrants
          ? (row: readonly string[]) => (
              <PermissionMatrix
                key={'perm:' + row[0]}
                port={port.roleGrants!}
                group={row[0]}
                canEdit={permissions.can('role-groups', 'grant')}
                canScope={permissions.can('role-groups', 'scope')}
                onGuard={guard}
              />
            )
          : undefined,
      detailOperations:
        spec.actions?.length || spec.editable || lifecycle
          ? (row: readonly string[]) => (
              <RecordActions
                key={row[0]}
                screen={screenId}
                row={row}
                actions={spec.actions || []}
                port={records}
                // 다른 메뉴로 가는 조치는 그 메뉴 조회 권한, 나머지는 이 메뉴의 행위 권한으로 판단한다(없으면 버튼이 보이지 않음, 04 U88).
                allowed={a =>
                  a === 'edit'
                    ? permissions.can(screenId, 'edit')
                    : a.route
                      ? permissions.can(routeTarget(a.route(row)).route, 'view')
                      : a.id === 'delete-draft'
                        ? permissions.can(screenId === 'api-requests' ? 'apis' : screenId, 'delete-draft')
                          && permissions.can(screenId === 'api-requests' ? 'apis' : screenId, 'edit')
                        : permissions.can(screenId, actionPermission(screenId, a))
                          && (a.id !== 'year-upload' || permissions.can(screenId, 'edit'))
                          && (a.id !== 'reprocess-approve' || permissions.can(screenId, 'request'))
                }
                onEdit={spec.editable && spec.form ? intent => openSpecForm({screen: screenId, intent, source: row[0]}) : undefined}
                allowCopy={screenId !== 'role-groups' || (row[0] !== 'ADMIN' && permissions.can(screenId, 'grant'))}
                editWhy={screenId === 'role-groups' && row[0] === 'ADMIN' ? '시스템 관리자 그룹은 변경할 수 없습니다.' : change(row)?.editBlocked}
                onChanged={recordChanged}
                onGuard={guard}
                navigate={t => route(t.route, t.conditions, t.openId)}
              >
                {/* 변경이 진행 중이면 맨 위 '변경 중인 내용'에서 먼저 끝낸다. 권한이 하나도 없으면 줄을 만들지 않는다. */}
                {lifecycle && DesignView && !change(row) && (permissions.can(screenId, 'status') || permissions.can(screenId, 'delete')) && (
                  <DesignView
                    embedded="rows"
                    permissions={permissions}
                    user={user}
                    id={screenId}
                    active
                    selectedRow={row}
                    route={route}
                    onChanged={recordChanged}
                    onGuard={guard}
                    requestLeave={requestLeave}
                  />
                )}
              </RecordActions>
            )
          : undefined
    };
  };
  return {changeOf, specHooks};
}
