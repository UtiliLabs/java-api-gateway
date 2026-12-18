import {defineConfig} from 'vite';
/** 운영 빌드는 실제 인증 진입점(product.html)만 사용한다. 검토 전용 index는 번들에 포함하지 않는다. */
export default defineConfig({base:'./',server:{host:'127.0.0.1'},build:{rollupOptions:{input:'product.html'}},plugins:[{name:'product-entry-name',generateBundle(_options,bundle){const entry=bundle['product.html'];if(entry){delete bundle['product.html'];entry.fileName='index.html';bundle['index.html']=entry;}}}]});
