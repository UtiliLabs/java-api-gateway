import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {ConfigProvider} from 'antd';
import {App} from '../src/app/App';
import {reviewDesign} from './DesignWorkspace';
import {createReviewPort} from './mock-port';
import {antdTheme, applyTheme, resolveTheme} from '../src/shared/config/ui-theme';
import '../src/styles/theme.css';
/** npm 기반 로컬 검토 진입점. 운영 빌드의 입력에서 제외한다. */
const node = document.getElementById('root');
if (!node) throw new Error('검토 루트가 없습니다.');
// 검토 전용: 주소에 ?brand=%23RRGGBB&nav=%23RRGGBB 를 붙이면 기업 CI 색을 바로 미리 볼 수 있다(운영은 기동 설정 사용).
const query = new URLSearchParams(location.search);
const theme = applyTheme(resolveTheme({primary: query.get('brand') || undefined, nav: query.get('nav') || undefined}));
createRoot(node).render(
  <ConfigProvider theme={antdTheme(theme)}>
    <App
      port={createReviewPort()}
      reviewDesign={reviewDesign}
      qaMode={query.get('qa') === '1'}
    />
  </ConfigProvider>
);
