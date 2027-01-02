import assignmentPermission from '../../src/main/resources/db/migration/V0_057__trade_assignment_permission.sql?raw';
import assignmentAccess from '../../src/main/resources/db/migration/V0_056__assignment_initial_access.sql?raw';
import source from '../../src/main/resources/db/migration/V0_033__role_templates.sql?raw';

// 검토 전용이다. SQL은 실행하지 않고 정해진 설치 권한표의 문자열 열만 읽는다.
const table = source.split('WITH templates(menu,ops,dev,viewer) AS (VALUES')[1]?.split('), rights AS (')[0];
if (!table) throw new Error('설치 권한표를 찾을 수 없습니다.');
const templates = new Map<string, string[]>([['OPS', []], ['DEV', []], ['VIEWER', []]]);
for (const line of table.trim().split(/\r?\n/)) {
  const row = /^\('([a-z-]+)', '([a-z! -]*)', '([a-z! -]*)', '([a-z! -]*)'\),?$/.exec(line.trim());
  if (!row) throw new Error('설치 권한표 형식을 확인하세요.');
  let column = 2;
  for (const keys of templates.values()) {
    for (const action of row[column++].split(' ').filter(Boolean)) {
      keys.push((action.startsWith('!') ? '!' : '') + row[1] + ':' + action.replace(/^!/, ''));
    }
  }
}

// 신규 설치에서 해제한 조회 권한을 검토 화면에도 같은 이관 SQL 기준으로 반영한다.
const removal = /r\.role_code='([A-Z]+)'[^;]+p\.action_code='([a-z-]+:[a-z-]+)'/.exec(assignmentAccess);
if (!removal) throw new Error('값 설정 초기 권한을 확인하세요.');
const initial = templates.get(removal[1]);
if (!initial?.includes(removal[2])) throw new Error('초기 그룹 권한이 일치하지 않습니다.');
templates.set(removal[1],initial.filter(key => key !== removal[2]));

// 설정 연결은 값 설정 화면의 열람 권한과 별개로 그룹에서 위임한다.
const grant = /SELECT menu_code,'([a-z-]+:[a-z-]+)'/.exec(assignmentPermission);
const owner = /r\.role_code='ADMIN' OR \(r\.role_code='([A-Z]+)'/.exec(assignmentPermission);
if (!grant || !owner || !templates.has(owner[1])) throw new Error('거래 연결 권한을 확인하세요.');
templates.get(owner[1])!.push(grant[1]);

/** 복사본을 반환해 다른 그룹의 변경이나 초기화가 설치 기준에 영향을 주지 않게 한다. */
export function templateKeys(group: string, denied: boolean): string[] {
  return (templates.get(group) ?? []).filter(key => key.startsWith('!') === denied).map(key => key.replace(/^!/, ''));
}
