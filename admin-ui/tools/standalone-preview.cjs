/**
 * 검토 전용 React·CSS와 라이선스 안내를 단일 HTML로 만든다. 운영 WAR에는 포함하지 않는다.
 * npm run review:html은 임시 폴더에서 전체 조립을 마친 뒤에만 기존 검토 파일을 갱신한다.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const {execFileSync} = require('node:child_process');
const {tmpdir} = require('node:os');
const output = path.join(root, 'index.html');

/** 외부에서 빌드 경로를 지정하면 그 경로는 읽기만 하고 정리 대상에서 제외한다. */
function generatePreview() {
  if (process.argv[2]) return assemble(path.resolve(process.argv[2]));
  const work = fs.mkdtempSync(path.join(tmpdir(), 'jag-review-'));
  try {
    execFileSync(process.execPath, [
      path.join(root, 'node_modules/vite/bin/vite.js'), 'build',
      '--config', path.join(__dirname, 'review-html.config.ts'), '--outDir', work
    ], {cwd: root, stdio: 'inherit'});
    assemble(work);
  } finally {
    fs.rmSync(work, {recursive: true, force: true});
  }
}

/** 번들이 불완전하거나 인라인할 수 없으면 이전 검토 파일을 유지한다. */
function assemble(built) {
  const html = fs.readFileSync(path.join(built, 'review.html'), 'utf8');
  const scriptRef = /<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/.exec(html);
  const styleRef = /<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+\.css)">/.exec(html);
  if (!scriptRef || !styleRef) throw Error('빌드 HTML에서 단일 JS/CSS 참조를 찾지 못했습니다. review-html.config.ts 출력 형식을 확인하세요.');
  const assets = fs.readdirSync(path.join(built, 'assets'));
  if (assets.filter(f => f.endsWith('.js')).length !== 1) throw Error('JS 청크가 하나가 아닙니다: ' + assets.join(', '));

  const js = fs.readFileSync(path.join(built, scriptRef[1]), 'utf8');
  const css = fs.readFileSync(path.join(built, styleRef[1]), 'utf8');
  // 인라인 종료 문자열이 있으면 HTML 구조가 깨지므로 조립을 중단한다.
  if (/<\/script\b/i.test(js)) throw Error('인라인 script 종료 문자열 금지');
  // 상세와 목록이 공유하는 고정 영역의 누락을 HTML 교체 전에 차단한다.
  for (const token of ['--stick-gap:', '--stick-fill:', '--stick-radius:', 'var(--stick-gap)']) {
    if (!css.includes(token)) throw Error('공통 고정 영역 스타일 누락: ' + token);
  }
  // 전체 메뉴용 검색 줄과 고정 영역이 누락된 시안은 배포하지 않는다.
  for (const selector of ['.search-actions', '.search-conditions>.search-slots', '.history-search form>.history-fields']) {
    if (!css.replace(/\s*>\s*/g, '>').includes(selector)) throw Error('공통 검색 배치 누락: ' + selector);
  }
  if (/\.search-actions\s*\{[^}]*margin-left:\s*auto/.test(css)) throw Error('검색 버튼을 오른쪽 끝으로 밀 수 없습니다.');
  if (/<\/style\b/i.test(css)) throw Error('인라인 style 종료 문자열 금지');

  const notice = fs.readFileSync(path.join(built, 'THIRD-PARTY-NOTICE.txt'), 'utf8').replace(/--/g, '- -');
  const hash = "'sha256-" + crypto.createHash('sha256').update(js).digest('base64') + "'";
  const csp = `default-src 'none'; script-src ${hash}; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'`;

  const page = '<!doctype html>\n<!--\nJAG 관리자 UI 로컬 검토 실행본 (생성 파일, 직접 편집 금지). 원천: admin-ui/src, admin-ui/review\n' + notice + '-->\n'
    + '<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + `<meta http-equiv="Content-Security-Policy" content="${csp}">`
    + '<title>JAG · 관리자</title><style>' + css + '</style></head><body><div id="root"></div>'
    + '<script type="module">' + js + '</script></body></html>\n';
  fs.writeFileSync(output, page, 'utf8');
  console.log(`단일 HTML 생성: ${path.relative(path.resolve(root, '..'), output)} (${(page.length / 1024).toFixed(0)} KB, CSP ${hash.slice(0, 20)}…)`);
}

generatePreview();
