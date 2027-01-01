/* UI 구조 검수. 조립부에서 기능과 공통 코드로 향하는 의존 방향 및 기능 공개 경계를 지킨다. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require(require.resolve('typescript', {paths: [require('path').resolve(__dirname, '../../admin-ui')]}));
const root = path.resolve(__dirname, '../../admin-ui');
const src = path.join(root, 'src');
const shared = path.join(src, 'shared');
const features = path.join(src, 'features');
const app = path.join(src, 'app');
function within(file, directory) { return file === directory || file.startsWith(directory + path.sep); }
function files(dir) { return fs.readdirSync(dir, {withFileTypes:true}).flatMap(e => e.isDirectory() ? files(path.join(dir,e.name)) : [path.join(dir,e.name)]); }
function imports(file, text) {
  const out = [];
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const visit = node => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      out.push(node.moduleSpecifier.text);
    }
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      if (node.arguments.length && ts.isStringLiteral(node.arguments[0])) out.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree); return out;
}
function violation(file, spec) {
  if (!spec.startsWith('.')) return null; // 현재 상대경로 import 규약; 별칭 도입 시 검사 확장.
  const target = path.resolve(path.dirname(file), spec);
  if (within(file, src) && within(target, path.join(root,'review'))) return '제품 소스에서 검토 대역 참조';
  if (within(file, shared) && (within(target,features) || within(target,app))) return '공통 코드에서 업무/라우팅 역참조';
  if (within(file, features) && within(target, app)) return '업무 화면에서 조립부 역참조';
  if (within(file, features) && within(target, features)) {
    const owner = path.relative(features, file).split(path.sep)[0];
    const [other, ...parts] = path.relative(features, target).split(path.sep);
    // 다른 업무는 공개 진입점만 소비한다. 내부 모델을 타입으로만 참조해도 동일하게 검사한다.
    if (owner !== other && parts.length && !/^index(\.tsx?)?$/.test(parts.join('/'))) return '다른 업무 내부 참조';
  }
  return null;
}
let count = 0, sharedCount = 0, edges = 0;
for (const file of files(src).filter(f => /\.tsx?$/.test(f))) {
  count++; if (within(file,shared)) sharedCount++;
  for (const spec of imports(file,fs.readFileSync(file,'utf8'))) {
    edges++; assert.equal(violation(file,spec),null,`${file}: ${spec}`);
  }
}
const cases = [
  [path.join(features,'a/pages/Example.tsx'), "import type {A} from '../../b/model/secret';", true],
  [path.join(features,'a/pages/Example.tsx'), "export {A} from '../../../app/router/catalog';", true],
  [path.join(features,'a/pages/Example.tsx'), "import {A} from '../../b';", false],
  [path.join(shared,'api/Example.ts'), "import type {A} from '../../features/b';", true],
  [path.join(shared,'ui/pages/Example.tsx'), "import A from '../../../features/a';", true],
  [path.join(shared,'ui/pages/Example.tsx'), "export {A} from '../../../app/a';", true],
  [path.join(src,'app/Example.tsx'), "const a = import('../../review/mock-port');", true],
  [path.join(shared,'ui/pages/Example.tsx'), "import {A} from '../forms/A';", false],
  [path.join(src,'app/router/Example.tsx'), "import {A} from '../../features/a';", false]
];
for (const [file,text,blocked] of cases) assert.equal(imports(file,text).some(spec => !!violation(file,spec)),blocked);
console.log(JSON.stringify({scope:'현행 상대경로 정적 import/export 및 문자열 dynamic import/require 경계; 운영 번들 인수 아님',sourceFiles:count,sharedFiles:sharedCount,importEdges:edges,ruleCases:cases.length,violations:0},null,2));
