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

/** 복사본을 반환해 다른 그룹의 변경이나 초기화가 설치 기준에 영향을 주지 않게 한다. */
export function templateKeys(group: string, denied: boolean): string[] {
  return (templates.get(group) ?? []).filter(key => key.startsWith('!') === denied).map(key => key.replace(/^!/, ''));
}
