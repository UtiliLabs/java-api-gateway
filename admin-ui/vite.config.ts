import {defineConfig} from 'vite';
/**
 * 운영 빌드 설정. 입력은 실제 인증 진입점(product.html → src/app/main.tsx)뿐이며
 * 검토 진입점(review.html, review/)과 생성 실행 HTML(index.html)은 번들에 포함하지 않는다.
 * 산출 HTML은 배포 관례에 맞춰 dist/index.html로 이름을 바꾼다.
 */
export default defineConfig({
  base: './',
  publicDir: false,
  server: {host: '127.0.0.1'},
  build: {rollupOptions: {input: 'product.html'}},
  plugins: [{
    name: 'product-entry-name',
    apply: 'build',
    // 난독화 뒤의 문자열 검사만으로는 대역 코드가 섞인 사실을 알 수 없어 실제 입력도 제한한다.
    moduleParsed(module) {
      const path = module.id.replaceAll('\\', '/').split('?')[0];
      if (!path.includes('/node_modules/') &&
          /(?:^|\/)(?:review|__mocks__|fixtures?|__tests__)(?:\/|$)|(?:^|[\/.\-])(?:mock|fixture)(?:[.\-]|$)|\.(?:test|spec)\./i.test(path)) {
        this.error('운영 화면 입력에 검토·시험 모듈이 포함됐습니다.');
      }
    },
    // Vite HTML 플러그인이 product.html을 내보낸 뒤 실행되어야 하므로 post 단계에 둔다.
    enforce: 'post',
    generateBundle(_options, bundle) {
      const entry = bundle['product.html'];
      if (!entry || bundle['index.html']) this.error('운영 HTML 진입점은 하나여야 합니다.');
      delete bundle['product.html'];
      entry.fileName = 'index.html';
      bundle['index.html'] = entry;
    }
  }]
});
