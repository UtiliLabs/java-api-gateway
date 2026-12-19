/* 내부 UI 구조 검수. 공통 UI가 업무 또는 라우팅 구현을 역참조하지 않도록 한다. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require(require.resolve('typescript', {paths: [require('path').resolve(__dirname, '../../admin-ui')]}));
const root = path.resolve(__dirname, '../../admin-ui');
const src = path.join(root, 'src');
const shared = path.join(src, 'shared/ui');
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
  if (within(file, shared) && (within(target,path.join(src,'features')) || within(target,path.join(src,'app')))) return '공통 표시 UI에서 업무/라우팅 역참조';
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
  [path.join(shared,'pages/Example.tsx'), "import A from '../../../features/a';", true],
  [path.join(shared,'pages/Example.tsx'), "export {A} from '../../../app/a';", true],
  [path.join(src,'app/Example.tsx'), "const a = import('../../review/mock-port');", true],
  [path.join(shared,'pages/Example.tsx'), "import {A} from '../forms/A';", false],
  [path.join(src,'app/router/Example.tsx'), "import {A} from '../../features/a';", false]
];
for (const [file,text,blocked] of cases) assert.equal(imports(file,text).some(spec => !!violation(file,spec)),blocked);
console.log(JSON.stringify({scope:'현행 상대경로 정적 import/export 및 문자열 dynamic import/require 경계; 운영 번들 인수 아님',sourceFiles:count,sharedUiFiles:sharedCount,importEdges:edges,ruleCases:cases.length,violations:0},null,2));
