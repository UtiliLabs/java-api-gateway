import {approvalTarget} from '../src/shared/config/menu-policy';
/** 검토용 권한 그룹도 설치 SQL의 기본값을 읽는다. 운영 권한은 서버의 실효 권한으로만 판정한다. */
import {allPermissionKeys, permissionMenus} from '../src/app/router/permissions';
import {markInstalledGroup} from '../src/shared/auth/built-in-groups';
import {templateKeys} from './permission-templates';
import type {RoleGrantPort, RoleGrants} from '../src/features/admin-accounts/model/role-grants';
import {grantProblems} from '../src/features/admin-accounts/model/role-grants';

import {recommendedChoices, type ApprovalRule, type OperatingChoices, type RoleScope} from '../src/shared/api/contracts/role-grants';

type Rows = () => Record<string, string[][]>;
/** 설치된 행위 목록과 동일한 초기 키를 선택한다. */
export function seedGrants(group: string): string[] {
  return group === 'ADMIN' ? allPermissionKeys() : templateKeys(group, false);
}

/** 미부여와 명시 거부를 구분한다. */
export const seedDenies = (group: string): string[] => templateKeys(group, true);

export interface PermissionStore extends RoleGrantPort {
  /** 그룹 복사등록 시 권한만 위임하고 사용자 배정은 복사하지 않는다. */
  copy(source: string, group: string): void;
  /** 로그인 세션용 실효 권한: 사용 중인 그룹 허용의 합 − 거부(사용 중지 그룹은 제외). */
  /** 현재 검토 계정의 그룹과 대상 예외를 함께 판정한다. */
  permits(menu: string, action: string, code?: string): boolean;
  keysOf(groups: readonly string[]): readonly string[];
  /** 그룹 하나의 허용·거부(권한 미리보기). */
  grants(group: string): {keys: readonly string[]; denies: readonly string[]};
  approvalFor(menu: string): ApprovalRule | undefined;
  currentChoices(): OperatingChoices;
  reset(): void;
}

export function createPermissionStore(rows: Rows, user: () => string): PermissionStore {
  /** 요청자의 실효 권한(저장 직전 재판정용). */
  const myKeys = () => store.keysOf((rows()['admin-accounts'] || []).filter(a => a[0] === user()).map(a => a[2]));
  let saved: Record<string, {keys: string[]; denies: string[]; updatedBy: string; updatedAt: string}> = {};
  const policies = new Map<string, ApprovalRule>();
  const scopes = new Map<string, RoleScope>();
  const groups = () => rows()['role-groups'] || [];
  groups().forEach(markInstalledGroup);
  const entry = (g: string) => saved[g] ?? {keys: seedGrants(g), denies: seedDenies(g), updatedBy: '설치 시드', updatedAt: '2026-10-01 09:00:00'};
  const view = (r: string[]): RoleGrants => {
    const e = entry(r[0]);
    return {
      group: r[0],
      name: r[1],
      locked: r[0] === 'ADMIN',
      keys: r[0] === 'ADMIN' ? allPermissionKeys() : e.keys,
      denies: r[0] === 'ADMIN' ? [] : e.denies,
      accounts: (rows()['admin-accounts'] || []).filter(a => a[2] === r[0]).length,
      updatedBy: e.updatedBy,
      updatedAt: e.updatedAt
    };
  };
  // 검토 카탈로그의 신청·승인 기능을 기준으로 기본값을 구성한다. 실제 서버 카탈로그는 운영 포트가 제공한다.
  const rules = (group: string) => {
    const row = groups().find(item => item[0] === group);
    if (!row) throw new Error('그룹을 찾을 수 없습니다.');
    const grants = view(row);
    return permissionMenus().filter(menu => menu.actions.includes('approve') && menu.actions.includes('request'))
      .flatMap(menu => menu.actions.filter(key => key === 'edit' || key === 'status').map(key => menu.id + ':' + key))
      .filter(action => grants.keys.includes(action) && !grants.denies.includes(action)).map(action => {
      const required=approvalTarget(action);
      return policies.get(group + ':' + action) ?? {action, required, instant:required, inherited:true,
        defaultRequired:required, defaultInstant:required, editable:false};
    });
  };
  let choices: OperatingChoices = {...recommendedChoices, revision: 1};
  const store: PermissionStore = {
    async menus() { return permissionMenus(); },
    approvalFor(menu) {
      const action = menu + ':edit';
      const current = rows()['admin-accounts'].find(a => a[0] === user());
      return current && rules(current[2]).find(rule => rule.action === action);
    },
    async policies(group) {
      if (!myKeys().includes('role-groups:view')) throw new Error('조회 권한이 없습니다.');
      const own = new Set(myKeys());
      const row = groups().find(item => item[0] === group);
      const edit = !!row && own.has('role-groups:grant') && view(row).keys.every(key => own.has(key));
      return rules(group).map(rule => ({...rule, editable: edit && own.has(rule.action)
        && own.has(rule.action.split(':')[0] + ':approve')}));
    },
    async savePolicy(group, rule, reason) {
      const own = new Set(myKeys());
      const row = groups().find(item => item[0] === group);
      const original = rules(group).find(item => item.action === rule.action);
      if (!row || !original || !own.has('role-groups:grant') || !own.has(rule.action)
          || !own.has(rule.action.split(':')[0] + ':approve') || view(row).keys.some(key => !own.has(key)))
        throw new Error('이 기능의 결재 설정을 변경할 권한이 없습니다.');
      if (reason.trim().length < 2 || reason.length > 500 || (!rule.required && rule.instant))
        throw new Error('결재 설정과 변경 사유를 확인하세요.');
      const key = group + ':' + rule.action;
      if (rule.inherited) policies.delete(key);
      else policies.set(key,{...original, required:rule.required, instant:rule.instant, inherited:false});
      return view(row);
    },
    async choices() {
      if (!myKeys().includes('role-groups:view')) throw new Error('운영 선택 조회 권한이 없습니다.');
      return {...choices};
    },
    async saveChoices(next, reason) {
      const own = new Set(myKeys());
      if (!own.has('role-groups:grant') || (next.realTest && !choices.realTest && !own.has('apis:test-real'))
          || (next.immediateApproval && !choices.immediateApproval && !own.has('transaction-logs:approve'))
          || (next.sharedRestart && !choices.sharedRestart && !own.has('adapters:operate'))
          || (next.blockNode !== choices.blockNode && !own.has('instances:operate'))) throw new Error('운영 선택 변경 권한이 없습니다.');
      if (next.revision !== choices.revision) throw new Error('다른 관리자가 먼저 변경했습니다. 다시 조회하세요.');
      if (reason.trim().length < 2 || reason.length > 500) throw new Error('사유를 2~500자로 입력하세요.');
      choices = {...next, revision: next.revision + 1};
      return {...choices};
    },
    currentChoices: () => choices,
    copy(source, group) {
      const own = new Set(myKeys());
      if (source === 'ADMIN' || !own.has('role-groups:grant') || !groups().some(r => r[0] === source))
        throw new Error('이 그룹의 권한은 복사할 수 없습니다.');
      const exceptions = [...scopes.entries()].filter(([id]) => id.startsWith(source + ':'));
      if (exceptions.length && !own.has('role-groups:scope')) throw new Error('대상 범위 변경 권한이 필요합니다.');
      const grants = entry(source);
      const keys = grants.keys.filter(key => own.has(key) && own.has(key.split(':')[0] + ':view'));
      // 권한과 결재 설정의 위임 가능 여부를 확인한 뒤에만 검토 데이터도 한 번에 바꾼다.
      const copied = rules(source).filter(rule => !rule.inherited && keys.includes(rule.action));
      if (copied.some(rule => !own.has(rule.action.split(':')[0] + ':approve')))
        throw new Error('원본 그룹의 결재 설정을 함께 복사할 권한이 없습니다.');
      for (const rule of copied) policies.set(group + ':' + rule.action, {...rule});
      saved[group] = {keys, denies: [...grants.denies], updatedBy: user(), updatedAt: new Date().toISOString()};
      for (const [, item] of exceptions)
        scopes.set(group + ':' + item.id, {...item, keys: item.keys.filter(k => own.has(k))});
    },
    async list() {
      if (!user()) throw new Error('세션이 종료되었습니다. 다시 로그인하세요.');
      return groups().map(view);
    },
    async scopes(group, query) {
      const own = new Set(myKeys());
      if (!own.has('role-groups:view')) throw new Error('권한이 없습니다.');
      return ['common-codes', 'common-messages'].filter(menu => own.has(menu + ':view')).flatMap(menu => {
        const codes = new Set((rows()[menu] || []).map(r => menu === 'common-codes' ? r[1] : r[0]));
        return [...codes].filter(code => code.toLowerCase().includes(query.toLowerCase())).map(code => {
          const id = menu + ':' + code;
          return scopes.get(group + ':' + id) ?? {id, menu, code, keys: [], denies: []};
        });
      }).slice(0, 100);
    },
    async saveScope(group, target, reason) {
      const own = new Set(myKeys());
      const row = groups().find(r => r[0] === group);
      if (!row || group === 'ADMIN' || !own.has('role-groups:grant') || !own.has('role-groups:scope')
          || target.keys.some(key => !own.has(key))) throw new Error('대상 범위를 바꿀 권한이 없습니다.');
      if (reason.trim().length < 2) throw new Error('변경 사유를 입력하세요.');
      scopes.set(group + ':' + target.id, target);
      return view(row);
    },
    async save(group, keys, denies, reason) {
      const me = user();
      if (!me) throw new Error('세션이 종료되었습니다. 다시 로그인하세요.');
      // 서버처럼 저장 직전에 다시 판정한다. 화면 비활성은 안내일 뿐이다(AGENTS §3.4).
      const own = new Set(myKeys());
      if (!own.has('role-groups:grant')) throw new Error('권한이 없습니다(권한 그룹 관리 · 권한 부여).');
      if (keys.some(k => !own.has(k))) throw new Error('내게 없는 권한은 다른 그룹에 줄 수 없습니다.');
      const r = groups().find(x => x[0] === group);
      if (!r) throw new Error('권한 그룹을 찾을 수 없습니다.');
      if (group === 'ADMIN') throw new Error('시스템 관리자 그룹은 항상 전체 권한이며 바꿀 수 없습니다.');
      if (reason.trim().length < 2) throw new Error('변경 사유를 입력하세요.');
      const problems = grantProblems(permissionMenus(), keys, denies);
      if (problems.length) throw new Error(problems[0]);
      // 권한 회수·부여는 DB 저장 후 보안 세대를 올려 모든 인스턴스 세션 검사에 즉시 반영된다(대역: 저장만).
      saved = {
        ...saved,
        [group]: {keys: [...new Set(keys)].sort(), denies: [...new Set(denies)].sort(), updatedBy: me, updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19)}
      };
      return view(r);
    },
    permits(menu, action, code) {
      const ids = rows()['admin-accounts'].filter(a => a[0] === user()).map(a => a[2]);
      const active = groups().filter(r => ids.includes(r[0]) && r[3] === '사용').map(view);
      const key = menu + ':' + action;
      const rules = [...scopes].filter(([id, item]) => item.menu === menu && active.some(g => id === g.group + ':' + item.id)
        && (code === undefined || item.code === code)).map(([, item]) => item);
      if ([...active, ...rules].some(r => r.denies.includes(key))) return false;
      return active.some(g => g.keys.includes(key)) || (code !== undefined && rules.some(r => r.keys.includes(key)));
    },
    keysOf(ids) {
      const active = groups().filter(x => ids.includes(x[0]) && x[3] === '사용').map(view);
      const deny = new Set(active.flatMap(g => g.denies));
      return [...new Set(active.flatMap(g => g.keys))].filter(k => !deny.has(k));
    },
    grants(group) {
      const r = groups().find(x => x[0] === group);
      return r ? view(r) : {keys: [], denies: []};
    },
    reset() {
      choices = {...recommendedChoices, revision: 1};
      policies.clear();
      scopes.clear();
      groups().forEach(markInstalledGroup);
      saved = {};
    }
  };
  return store;
}
