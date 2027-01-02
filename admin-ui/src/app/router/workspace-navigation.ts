import * as React from 'react';
import {createRequest, navOwner, screen, screens, screenTabs, standaloneTabs, tabFamily, tabParent} from './catalog';
import {Permissions} from './permissions';
import type {RouteTo} from '../../shared/ui/pages/detail-view';
import type {WorkspaceState as State} from '../shell/workspace-state';
/** 화면(탭 화면이면 탭) 이름. 복귀 버튼 문구에 쓴다. */
const screenLabel = (id: string) => screenTabs[id]?.find(([x]) => x === id)?.[1] || screen(id).title;

/** 메뉴 전환·복귀와 입력 완료 후의 목록 상태만 갱신한다. 접근 권한과 미저장 확인은 조립부의 판정을 쓴다. */
export function createNavigation(
  state: () => State,
  update: React.Component<unknown, State>["setState"],
  guard: (dirty: boolean, saving: boolean) => void,
  requestLeave: (run: () => void) => void,
  featureOn: (id: string) => boolean
) {
  /** 거래 통계의 행에서 같은 거래 코드·조건·기간으로 거래 로그 조회를 연다(24시간 초과 기간은 거래 로그가 마지막 24시간으로 줄이고 알린다). */
  const openLogs = (conditions: readonly {label: string; value: string}[]) => route('transaction-logs', conditions);
  /** openId: 이동한 목록에서 바로 열 상세 키(알림 종의 처리할 일, 04 U61). */
  const route: RouteTo = (id, linkConditions, openId) => {
    // 화면 안의 링크(상세·조건)로 다른 화면에 가면 출발 화면을 기억한다. 메뉴 이동(조건·상세 없음)은 복귀 정보를 지운다.
    const current = state();
    const from = current.id,
      returnTo =
        (openId || linkConditions?.length) && !createRequest(openId) && navOwner(id) !== navOwner(from) && from
          ? {id: from, label: screenLabel(from), conditions: state().linkConditions, scrollY: window.scrollY}
          : // 같은 메뉴 안의 하위 화면으로 넘겨 여는 경우(거래 코드 → 처리 단계 거래)는 처음 출발한 화면으로의 복귀를 유지한다.
            openId && navOwner(id) === navOwner(from)
            ? state().returnTo
            : undefined;
    // 알림 설정 관리의 탭 이동: 수신 그룹 상세 링크는 [수신 대상] 탭, 조건·항목을 가진 규칙 링크는 [발송 규칙] 탭으로 연다.
    let notificationTab: 'recipients' | 'rules' | undefined;
    if (id === 'notification-recipients') {
      id = 'notifications';
      notificationTab = 'recipients';
    } else if (id === 'notifications' && (linkConditions?.length || openId)) notificationTab = 'rules';
    if (id !== 'my-account' && id !== 'my-password' && !screens.some(s => s.id === id)) return;
    const personal = id === 'my-account' || id === 'my-password';
    // 하위 화면(처리 단계 거래)은 따로 목록이 없다: 상세·입력이 아니면 상위 메뉴 목록을 연다(04 U76).
    const createReq = createRequest(openId),
      create = !!createReq;
    if (tabParent[id] && !standaloneTabs.has(id) && !openId) id = tabParent[id];
    if (!current.session) return;
    if (!personal) {
      const p = new Permissions(current.session.permissions);
      const visible = (routeId: string) => p.can(routeId, 'view') && featureOn(routeId);
      // 상위 메뉴만 열 때는 허용된 첫 탭으로 진입한다. 상세 키나 검색 조건은 다른 탭으로 넘기지 않는다.
      if (!visible(id) && id === navOwner(id) && !openId && !linkConditions?.length)
        id = tabFamily(id).find(visible) ?? id;
      if (!visible(id)) {
        update({error: '이 화면을 열 수 없습니다. 현재 사용 가능한 메뉴를 선택하세요.'});
        return;
      }
      if (create && !p.can(id, 'edit')) {
        update({error: '등록 권한이 없습니다. 목록에서 거래나 설정을 조회할 수 있습니다.'});
        return;
      }
    }
    requestLeave(() => {
      guard(false, false);
      update(s => ({
        id,
        notificationTab,
        linkConditions,
        openId: create ? undefined : openId,
        returnTo,
        error: '',
        operationRow: undefined,
        operationIntent: undefined,
        accountForm: undefined,
        specForm: create ? {screen: id, intent: 'create', ...(createReq?.preset ? {variant: {label: '저장', preset: createReq.preset}} : {})} : undefined,
        formNotice: undefined,
        design: false,
        navigationRevision: (s.navigationRevision || 0) + 1
      }));
      window.scrollTo(0, 0);
    });
  };
  /** 출발 화면으로 돌아간다(UI-14). 출발 탭과 그 화면이 받았던 조건을 다시 넘기고 스크롤 위치를 되살린다. */
  const goBack = () => {
    const back = state().returnTo;
    if (!back) return;
    requestLeave(() => {
      guard(false, false);
      update(s => ({
        id: back.id,
        linkConditions: back.conditions,
        openId: undefined,
        returnTo: undefined,
        error: '',
        operationRow: undefined,
        operationIntent: undefined,
        accountForm: undefined,
        specForm: undefined,
        formNotice: undefined,
        design: false,
        navigationRevision: (s.navigationRevision || 0) + 1
      }));
      // 목록이 다시 그려진 뒤 스크롤을 되살린다(조회가 끝나기 전이면 가능한 만큼).
      window.setTimeout(() => window.scrollTo(0, back.scrollY), 120);
    });
  };
  const openOperation = (row?: readonly string[], intent?: 'create' | 'edit' | 'copy') =>
    requestLeave(() => {
      guard(false, false);
      update({design: true, operationRow: row, operationIntent: intent});
      window.scrollTo(0, 0);
    });
  const closeOperation = () =>
    requestLeave(() => {
      guard(false, false);
      update({design: false, operationRow: undefined, operationIntent: undefined});
    });
  const refreshData = () => update(s => ({dataRevision: s.dataRevision + 1}));
  const closeAccountForm = (changed: boolean, notice?: string) => {
    guard(false, false);
    update(s => ({accountForm: undefined, formNotice: notice, dataRevision: changed ? s.dataRevision + 1 : s.dataRevision}));
  };
  const closeSpecForm = (changed: boolean, notice?: string, savedId?: string) => {
    guard(false, false);
    // 처리 단계 거래 신규 등록: 저장하면 요청 거래와 같이 그 거래 상세('변경 중인 내용')를 열고, 취소하면 거래 등록 관리 목록으로 돌아간다.
    const current = state();
    if (current.specForm?.intent === 'create' && tabParent[state().id] && state().id !== 'log-settings-file') {
      const child = state().id;
      update({specForm: undefined});
      if (changed && savedId) route(child, undefined, savedId);
      else route(navOwner(child));
      // 이동이 안내를 지우므로 이동 뒤에 다시 넣는다.
      if (changed && notice) update({formNotice: notice});
      return;
    }
    update(s => ({
      specForm: undefined,
      formNotice: changed ? notice : undefined,
      dataRevision: changed ? s.dataRevision + 1 : s.dataRevision
    }));
  };
  const openSpecForm = (form: NonNullable<State['specForm']>) =>
    requestLeave(() => update({specForm: form, formNotice: undefined}));
  /** 상세에서 처리한 뒤 목록·상세를 다시 읽는다. 대상이 사라졌으면 상세가 닫히므로 결과를 목록 위 안내로 보인다. */
  const recordChanged = (removedNotice?: string) => {
    update({formNotice: removedNotice});
    refreshData();
  };
  return {route, goBack, openLogs, openOperation, closeOperation, refreshData, closeAccountForm,
    closeSpecForm, openSpecForm, recordChanged};
}
