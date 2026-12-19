import * as React from 'react';
import {normalizePurpose, productName} from '../config/product-identity';

/**
 * 제품 표기 `JAG(용도)`를 일관되게 렌더링한다.
 * 화면 텍스트는 항상 `JAG(GateWay)` 형식이며, 괄호 안 용도만 작은 글자로 구분한다.
 * 긴 용도는 말줄임 처리하고 전체 값은 title로 제공한다.
 */
export function ProductBrand(props: {purpose: string; badge?: string}) {
  const purpose = normalizePurpose(props.purpose);
  return (
    <>
      <span className="brand-name" title={productName(purpose)}>
        JAG<span className="brand-purpose">({purpose})</span>
      </span>
      {props.badge && <span className="brand-badge">{props.badge}</span>}
    </>
  );
}
