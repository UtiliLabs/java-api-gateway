import {defineConfig} from 'vite';
/** Production build uses only the real authentication entry; offline index is never bundled. */
export default defineConfig({base:'./',server:{host:'127.0.0.1'},build:{rollupOptions:{input:'product.html'}},plugins:[{name:'product-entry-name',generateBundle(_options,bundle){const entry=bundle['product.html'];if(entry){delete bundle['product.html'];entry.fileName='index.html';bundle['index.html']=entry;}}}]});
