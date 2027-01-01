/**
 * 최초 설치용 공통 코드·메시지 SQL을 만든다. 원천은 셋이다.
 * ① review/catalog-seed.ts의 코드 표 ② src/shared/messages/catalog.ts의 화면 문구 ③ 서버 소스의 기본 거절 문구.
 * 배포한 migration은 고치지 않는다. 배포한 뒤에 늘어난 코드와 문구는 별도 버전 SQL로 더한다.
 *
 * 사용: node tools/installation-codes.mjs        파일을 새로 만든다. 이미 있으면 거절한다
 *       node tools/installation-codes.mjs --check  현재 파일이 원천과 같은지 비교한다
 */
import {runnerImport} from 'vite';
import {fileURLToPath} from 'node:url';
import {readdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const java = fileURLToPath(new URL('../../src/main/java/', import.meta.url));
const target = new URL('../../src/main/resources/db/migration/V0_006__common_catalog.sql', import.meta.url);
const load = async path => (await runnerImport(root + path, {root, configFile: false, envFile: false})).module;
const {codeSeed, messageSeed} = await load('review/catalog-seed.ts');
const {sampleCode} = await load('review/code-groups-seed.ts');
const {codeGroups} = await load('src/shared/codes/code-book.ts');

/** 그룹 이름을 되풀이하기만 하는 설명은 넣지 않는다. */
const note = text => (/ · (화면 선택 값|표준 코드)$/.test(text) ? null : text);
const groups = new Map(Object.entries(codeGroups).map(([id, g]) => [id, {name: g.label, locked: g.protected, codes: []}]));
for (const e of codeSeed) {
  if (!groups.has(e.group)) groups.set(e.group, {name: e.text.split(' · ')[0], locked: e.protected, codes: []});
  if (sampleCode(e.id)) continue;
  groups.get(e.group).codes.push({code: e.id.slice(e.group.length + 1), name: e.name, description: note(e.text), enabled: true});
}

/** 값을 끼워 넣지 않은 거절 문구만 모은다. 한 코드에 문구가 둘이면 운영자가 고쳤을 때 뜻이 섞이므로 거절한다. */
async function serverMessages() {
  const found = new Map();
  const failure = /(?:\b(?:rejected|conflict|forbidden|unavailable)\(|new SafeFailure\((?:SafeFailure\.)?Kind\.[A-Z]+,)\s*"([A-Z][A-Z0-9_]*\.[A-Z][A-Z0-9_]*)",\s*"((?:[^"\\]|\\.)*)"\s*[,)]/g;
  for (const file of (await readdir(java, {recursive: true})).filter(f => f.endsWith('.java'))) {
    for (const [, id, literal] of (await readFile(join(java, file), 'utf8')).matchAll(failure)) {
      const text = JSON.parse('"' + literal + '"');
      if (found.has(id) && found.get(id) !== text) throw new Error(`거절 코드 ${id}의 문구가 둘입니다: ${file}`);
      found.set(id, text);
    }
  }
  return found;
}
const messages = new Map(messageSeed.map(m => [m.id, {name: m.name, text: m.text, enabled: true, locked: true, variables: m.variables}]));
for (const [id, text] of await serverMessages()) {
  if (messages.has(id) && messages.get(id).text !== text) throw new Error(`화면과 서버의 ${id} 문구가 다릅니다.`);
  messages.set(id, {name: id.split('.')[1], text, enabled: true, locked: true, variables: []});
}

const sorted = map => [...map].sort(([a], [b]) => (a < b ? -1 : 1));
const quote = x => "'" + x.replaceAll("'", "''") + "'";
const rows = [
  ...sorted(groups).map(([id, document]) => ['COMMON_CODE', id, 'common-codes', document]),
  ...sorted(messages).map(([id, document]) => ['COMMON_MESSAGE', id, 'common-messages', document])
];
for (const [, id, , document] of rows) {
  const codes = (document.codes ?? []).map(c => c.code);
  if (id.length > 64 || new Set(codes).size !== codes.length || JSON.stringify(document).includes('${')) {
    throw new Error('설치할 수 없는 값입니다: ' + id);
  }
}
const sql = `-- admin-ui/tools/installation-codes.mjs가 만든 최초 공통 코드·메시지다. 배포한 버전은 수정하지 않는다.
-- 이 구성이 첫 운영 버전(세대 1)이 된다. 인스턴스는 운영 버전이 있어야 기동할 수 있다.
WITH seed(kind, code, menu, document) AS (
    VALUES
${rows.map(([kind, id, menu, document]) => `    (${quote(kind)}, ${quote(id)}, ${quote(menu)}, CAST(${quote(JSON.stringify(document))} AS jsonb))`).join(',\n')}
),
items AS MATERIALIZED (
    SELECT gen_random_uuid() AS object_id, gen_random_uuid() AS version_id, kind, code, menu, document,
           sha256(convert_to(concat_ws(':', kind, 1, CAST(document AS text)), 'UTF8')) AS digest
      FROM seed
),
objects AS (
    INSERT INTO config_object (object_id, object_type, object_code, environment, current_version_id, state)
    SELECT object_id, kind, code, '\${jagEnvironment}', version_id, 'ACTIVE' FROM items
),
versions AS (
    INSERT INTO config_version (version_id, object_id, revision, kind, schema_version, document, digest, state)
    SELECT version_id, object_id, 1, kind, 1, document, digest, 'APPROVED' FROM items
),
opened AS (
    INSERT INTO release_snapshot (snapshot_id, environment, snapshot_no, manifest_hash, state)
    SELECT gen_random_uuid(), '\${jagEnvironment}', 1,
           sha256(convert_to(string_agg(CAST(object_id AS text) || encode(digest, 'hex'), '' ORDER BY object_id), 'UTF8')),
           'ACTIVE'
      FROM items
    RETURNING snapshot_id
),
members AS (
    INSERT INTO config_reference (snapshot_id, object_id, to_version_id, relation_kind, slot)
    SELECT o.snapshot_id, i.object_id, i.version_id, 'ITEM', '' FROM items i CROSS JOIN opened o
),
changes AS (
    INSERT INTO config_change (environment, generation, object_id, new_version_id, domain_code, operation_code, digest)
    SELECT '\${jagEnvironment}', 1, object_id, version_id, menu, 'UPSERT', digest FROM items
)
INSERT INTO active_release (environment, snapshot_id, generation, updated_at)
SELECT '\${jagEnvironment}', snapshot_id, 1, CURRENT_TIMESTAMP FROM opened;
`;
const total = `코드 그룹 ${groups.size}개, 코드 ${[...groups.values()].reduce((n, g) => n + g.codes.length, 0)}개, 메시지 ${messages.size}개`;
if (process.argv.includes('--check')) {
  if ((await readFile(target, 'utf8')).replaceAll('\r\n', '\n') !== sql) throw new Error('설치 자료가 원천과 다릅니다.');
  console.info('설치 자료 일치', total);
} else {
  await writeFile(target, sql, {encoding: 'utf8', flag: 'wx'});
  console.info('설치 자료 생성', total);
}
