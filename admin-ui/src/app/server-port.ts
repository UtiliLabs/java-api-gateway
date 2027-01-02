import {adminAccountApi, accountList} from '../features/admin-accounts/api/admin-account-api';
import {accountDetail} from '../features/admin-accounts/model/account-detail';
import {roleGroupApi} from '../features/admin-accounts/api/role-group-api';
import {adminAuditApi} from '../features/history-query/api/admin-audit-api';
import {createPagePort} from '../shared/api/http/list-http';
import {myAccountApi} from '../features/my-account/api/my-account-api';
import {sessionApi, type Opening} from '../features/session/api/session-api';
import {catalogApi} from '../features/catalog-management/api/catalog-api';
import {menuApi} from '../features/menu-management/api/menu-api';
import type {AdminHttp} from '../shared/api/http/admin-http';
import {TablePreferenceApi} from '../shared/api/http/table-preference-api';
import {unconnectedPort, type Session, type UiPort} from '../shared/api/ui-port';

/** 세션을 복원하거나 새로 열 때만 사용자별 표 설정을 읽는다. 권한 값은 화면 표시용이다. */
export async function serverPort(http: AdminHttp, {brand, session}: Opening): Promise<UiPort> {
  let environment = '';
  let rights = new Set<string>();
  const allowed = (key: string) => rights.has(key);
  const preferences = new TablePreferenceApi(http);
  let sessionEpoch = 0;
  const bind = async (user: Session | null) => {
    sessionEpoch++;
    http.bindSession(!!user);
    environment = user?.environment ?? '';
    rights = new Set(user?.permissions);
    await preferences.bind(user);
  };
  await bind(session);
  const auth = sessionApi(http);
  // 탭 사이에는 계정명·인증 값 없이 화면을 비우라는 신호만 보낸다. 권위 판정은 서버가 맡는다.
  const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('jag-admin-' + location.pathname);
  const clearOthers = () => tabs?.postMessage('invalidate');
  const self = myAccountApi(http);
  const closed = async () => {
    clearOthers();
    await bind(null);
  };
  const accounts = adminAccountApi(http, allowed);
  const groups = roleGroupApi(http, () => environment);
  const audit = adminAuditApi(http);
  const records = (screen?: string) => screen === 'role-groups' ? groups.records : unconnectedPort.records!;
  return {
    ...unconnectedPort,
    purpose: brand.purpose,
    theme: {primary: brand.primary, nav: brand.navigation},
    signIn: {
      ...auth,
      async start(id, password) {
        // 추가 인증 선택 설치에서는 비밀번호 확인만으로 최종 세션이 발급될 수 있다.
        const step = await auth.start(id, password);
        clearOthers();
        if ('session' in step) await bind(step.session);
        return step;
      },
      async verify(code, recovery) {
        const step = await auth.verify(code, recovery);
        if ('session' in step) await bind(step.session);
        return step;
      },
      async current() {
        const started = sessionEpoch;
        const current = await auth.current();
        // 이전 탭 복귀 확인이 새 로그인보다 늦게 끝날 수 있다.
        if (started !== sessionEpoch) throw new Error('이미 종료된 로그인입니다.');
        rights = new Set(current?.permissions);
        return current;
      },
      async signOut() {
        await auth.signOut();
        await closed();
      },
      onEnded(listener) {
        const invalidate = () => { void bind(null); listener(); };
        if (tabs) tabs.onmessage = ev => { if (ev.data === 'invalidate') invalidate(); };
        auth.onEnded(invalidate);
      }
    },
    tablePreferences: preferences,
    adminAccounts: accounts,
    roleGrants: groups.roleGrants,
    pages: createPagePort(http, {
      'admin-accounts': accountList, 'role-groups': groups.source, 'admin-audit': audit.source
    }),
    historyContext: audit.historyContext,
    async readDetail(screen, id) {
      if (screen === 'role-groups') return groups.detail(id);
      if (screen === 'admin-accounts') return accountDetail(await accounts.read(id), environment);
      return audit.readDetail!(screen, id);
    },
    records: {
      lists: screen => records(screen).lists(screen),
      revisionOf: groups.records.revisionOf,
      ids: screen => records(screen).ids(screen),
      read: (screen, id) => records(screen).read(screen, id),
      save: (screen, ...args) => records(screen).save(screen, ...args),
      act: (screen, ...args) => records(screen).act(screen, ...args)
    },
    menus: menuApi(http, allowed),
    catalog: catalogApi(http, allowed),
    account: {
      ...self,
      async changePassword(change) {
        await self.changePassword(change);
        await closed();
      },
      async confirmMfa(pending, code) {
        const codes = await self.confirmMfa(pending, code);
        await closed();
        return codes;
      }
    }
  };
}
