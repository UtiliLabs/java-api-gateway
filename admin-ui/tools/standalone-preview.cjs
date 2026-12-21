/*
 * 로컬 검토 실행 HTML 조립기 (내부 전용, Git/WAR 제외).
 *
 * 입력: tools/review-html.config.ts로 빌드한 .jag-local/rebuild-ui/ (review.html + 단일 JS/CSS + THIRD-PARTY-NOTICE.txt)
 * 출력: admin-ui/index.html — 서버 없이 파일로 열 수 있는 단일 HTML. 동일 src/ TSX·CSS, React 19·Ant Design 6 번들.
 *
 * 보안: 인라인 script는 SHA-256 해시로만 허용하는 CSP를 생성하고 외부 연결(connect-src)·폼 전송을 금지한다.
 *       생성 파일을 직접 편집하지 않는다. 원천 TSX/CSS를 고친 뒤 다시 조립한다(REQUIREMENTS §2.4).
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const built = path.resolve(process.argv[2] || path.join(root, '../.jag-local/rebuild-ui'));
const output = path.join(root, 'index.html');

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
