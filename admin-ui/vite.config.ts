import {defineConfig} from 'vite';
/**
 * 운영 빌드 설정. 입력은 실제 인증 진입점(product.html → src/app/main.tsx)뿐이며
 * 검토 진입점(review.html, review/)과 생성 실행 HTML(index.html)은 번들에 포함하지 않는다.
 * 산출 HTML은 배포 관례에 맞춰 dist/index.html로 이름을 바꾼다.
 */
export default defineConfig({
  base: './',
  server: {host: '127.0.0.1'},
  build: {rollupOptions: {input: 'product.html'}},
  plugins: [{
    name: 'product-entry-name',
    // Vite HTML 플러그인이 product.html을 내보낸 뒤 실행되어야 하므로 post 단계에 둔다.
    enforce: 'post',
    generateBundle(_options, bundle) {
      const entry = bundle['product.html'];
      if (entry) { delete bundle['product.html']; entry.fileName = 'index.html'; bundle['index.html'] = entry; }
    }
  }]
});
