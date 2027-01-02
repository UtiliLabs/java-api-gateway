// 선택 상자 공통 코드 규칙 검사(04 U61). 실행: node docs/tools/verify-select-codes.cjs
// 1) 제품 소스(admin-ui/src)의 선택형 검색 조건·양식 칸이 값을 하드코딩하지 않고 codeGroup(공통 코드) 또는 서버 등록 목록만 쓰는지
// 2) 개별 화면의 <option>에 값이 직접 적히지 않았는지(CodeOptions 사용). 전체·선택·상속 같은 안내 항목과 화면 조작용 선택만 예외
// 3) 검토 표본의 목록 값이 모두 해당 코드 그룹에 있는지(있어야 검색으로 찾을 수 있다)
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../admin-ui');
const {build} = require(path.join(root, 'node_modules/esbuild'));
const problems = [];

const walk = d => fs.readdirSync(d, {withFileTypes: true}).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const lineOf = (s, i) => s.slice(0, i).split('\n').length;
for (const f of walk(path.join(root, 'src')).filter(f => /\.tsx?$/.test(f))) {
  const s = fs.readFileSync(f, 'utf8');
  const rel = path.relative(root, f);
  for (const m of s.matchAll(/\{[^{}]*?kind: '(select|multi)'[^{}]*?\}/gs)) {
    const b = m[0];
    const at = `${rel}:${lineOf(s, m.index)}`;
    if (/options: \[/.test(b)) problems.push(`${at} 선택 값 하드코딩: ${b.replace(/\s+/g, ' ').slice(0, 110)}`);
    else if (!/codeGroup|options/.test(b)) problems.push(`${at} 선택 값 원천 없음(codeGroup 필요): ${b.replace(/\s+/g, ' ').slice(0, 110)}`);
  }
}

/** 값이 아닌 안내 항목: 전체 조회·미선택·상위 설정 따름·상위 없음(메뉴 최상위, 빈 값으로 저장). */
const guide = /^(전체( \(.+\)|\(.+\))?|선택 안 함|선택|선택하세요|상속|기존 값 유지|직접 입력|.+ 선택|기존 연결 정책 사용|환경 기본값 상속.*|최상위 \(.+\))$/;
/** 업무 데이터가 아니라 화면 조작 방식인 선택(저장·전송 값이 아님). 늘리려면 이유를 적는다. */
const uiOnly = {
  'DashboardCharts.tsx': /^최근 \d분$/, // 보는 시간 폭
  'DesignWorkspace.tsx': /^(환경 기본값 상속 \(80개\)|직접 설정|Adapter|기본 Gateway 로그|직접)$/, // 직접 입력 여부·보기 대상
  'ExcelReview.tsx': /.*/ // 검토 시나리오 선택기(운영 번들에 없음)
};
for (const dir of ['src', 'review'])
  for (const f of walk(path.join(root, dir)).filter(f => /\.tsx$/.test(f))) {
    const s = fs.readFileSync(f, 'utf8');
    // 등록 대상의 빈 선택은 저장 코드가 아니다. 업무 값이 붙으면 같은 문구라도 계속 검사한다.
    const emptyReference = m => /\svalue=""(?=\s|>)/.test(m[0]) && /^(미지정|운영 설정 전체|원본 참조 유지)$/.test(m[1]);
    for (const m of s.matchAll(/<option(?:\s[^>]*)?>\s*([^<{]+?)\s*<\/option>/g))
      if (!guide.test(m[1]) && !emptyReference(m) && !uiOnly[path.basename(f)]?.test(m[1]))
        problems.push(`${path.relative(root, f)}:${lineOf(s, m.index)} <option> 값 하드코딩: ${m[1]} → <CodeOptions group=…>`);
    for (const m of s.matchAll(/\{\[('[^'\n]*'(?:, )?)+\]\.map\([^\n]*\n\s*<option/g))
      if (!uiOnly[path.basename(f)]?.test('')) problems.push(`${path.relative(root, f)}:${lineOf(s, m.index)} 배열 하드코딩 선택 상자`);
  }

(async () => {
  const entry = `
    import {screens} from './src/app/router/catalog';
    import {fixtures} from './review/fixtures';
    import {codeSeed} from './review/catalog-seed';
    import {codeGroups, codeMatches} from './src/shared/codes/code-book';
    export {screens, fixtures, codeSeed, codeGroups, codeMatches};`;
  const out = await build({stdin: {contents: entry, resolveDir: root, loader: 'ts'}, bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent'});
  const mod = {exports: {}};
  new Function('module', 'exports', 'require', out.outputFiles[0].text)(mod, mod.exports, require);
  const {screens, fixtures, codeSeed, codeGroups, codeMatches} = mod.exports;
  const names = g => codeSeed.filter(c => c.group === g).map(c => c.name);
  let values = 0;
  for (const g of Object.keys(codeGroups)) if (!names(g).length) problems.push(`코드 그룹 ${g}: 시작 값 없음`);
  for (const s of screens)
    for (const f of s.filters || []) {
      if (!f.codeGroup || f.column === undefined) continue;
      const list = names(f.codeGroup);
      // countList 열('Server 2 · Client 1')은 화면 검색과 같은 규칙으로 이름만 떼어 비교한다(search-conditions.ts).
      const cell = v => (f.projection === 'countList' ? String(v || '').split(' · ').map(x => x.replace(/\s+\d+$/, '').trim()).filter(Boolean) : [v]);
      for (const v of new Set((fixtures[s.id] || []).flatMap(r => cell(r[f.column])))) {
        values++;
        if (v && !list.some(n => codeMatches(v, n))) problems.push(`${s.title} · ${f.label}: 목록 값 '${v}'이(가) ${f.codeGroup}에 없음`);
      }
    }
  problems.forEach(p => console.log('FAIL ' + p));
  console.log(`verify-select-codes groups=${Object.keys(codeGroups).length} values=${values} problems=${problems.length}`);
  process.exit(problems.length ? 1 : 0);
})();
