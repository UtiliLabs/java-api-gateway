import {defineConfig, type Plugin} from 'vite';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

/**
 * 로컬 검토용 실행 HTML 빌드 설정. 생성한 index.html은 Git에서 관리하고 WAR에서 제외한다.
 *
 * - 입력은 review.html → review/main.tsx 이며 운영 진입점(product.html)과 같은 src/ TSX·CSS를 사용한다.
 * - 승인 스택(React 19·Ant Design 6)으로 번들링하여 이전 React 16 UMD 대체 런타임과의 차이를 없앤다.
 * - 단일 청크/단일 CSS로 출력하고, tools/standalone-preview.cjs가 admin-ui/index.html 한 파일로 인라인한다.
 * - 번들에 포함된 외부 패키지의 이름·버전·라이선스를 THIRD-PARTY-NOTICE.txt로 함께 생성한다.
 */
const root = resolve(__dirname, '..');

/** 번들에 실제 포함된 node_modules 패키지의 라이선스 목록을 산출물과 함께 내보낸다. */
function thirdPartyNotice(): Plugin {
  return {
    name: 'review-third-party-notice',
    generateBundle(_options, bundle) {
      const packages = new Map<string, string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const id of Object.keys(chunk.modules)) {
          const parts = id.split(/[\\/]/);
          const at = parts.lastIndexOf('node_modules');
          if (at < 0) continue;
          const name = parts[at + 1].startsWith('@') ? parts[at + 1] + '/' + parts[at + 2] : parts[at + 1];
          if (packages.has(name)) continue;
          try {
            const pkg = JSON.parse(
              readFileSync(resolve(root, 'node_modules', ...name.split('/'), 'package.json'), 'utf8')
            );
            packages.set(name, `${name}@${pkg.version} — ${typeof pkg.license === 'string' ? pkg.license : 'UNKNOWN'}`);
          } catch {
            packages.set(name, `${name} — 라이선스 확인 필요`);
          }
        }
      }
      const lines = [...packages.values()].sort();
      this.emitFile({
        type: 'asset',
        fileName: 'THIRD-PARTY-NOTICE.txt',
        source:
          '검토 실행 HTML에 포함된 외부 패키지 (각 패키지의 LICENSE 전문은 node_modules 원본을 따른다)\n' +
          lines.join('\n') +
          '\n'
      });
    }
  };
}

export default defineConfig({
  root,
  base: './',
  logLevel: 'warn',
  plugins: [thirdPartyNotice()],
  build: {
    // 단독 실행의 기본 경로다. review:html은 OS 임시 경로를 지정하고 조립 직후 정리한다.
    outDir: resolve(root, '../build/review-html'),
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    modulePreload: false,
    rollupOptions: {
      input: resolve(root, 'review.html'),
      output: {inlineDynamicImports: true}
    }
  }
});
