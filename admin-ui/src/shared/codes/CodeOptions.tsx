import * as React from 'react';
import {CodeBookContext, missingCodeReason, type CodeGroupId, type CodeItem} from './code-book';

interface Props {
  /** 공통 코드 그룹. 값은 여기 적지 않는다. */
  group: CodeGroupId;
  /** 저장 값으로 코드(기본) 또는 표시 이름을 쓴다(표시 이름으로 저장하던 화면 호환). */
  by?: 'code' | 'name';
  /** 이 화면에서 허용하는 코드만(예: 대상 프로토콜에 맞는 경로 조건). 생략하면 그룹 전체. */
  only?: readonly string[];
  /** 지금 고를 수 없는 코드(보이되 비활성). */
  disabled?: readonly string[];
  /** 문맥 설명을 덧붙인 표시 이름이 필요할 때만. 기본은 공통 코드의 표시 이름. */
  label?: (item: CodeItem) => string;
}

/**
 * 개별 화면 선택 상자의 옵션 목록(04 U61): 값·이름·순서를 [공통 코드 관리]에서 가져온다.
 * '전체'·'선택하세요'·'상속'처럼 값이 아닌 안내 항목만 화면이 앞에 직접 둔다.
 * 그룹이 비어 있으면 고를 수 없는 사유 한 줄만 보인다(값을 지어내지 않는다).
 */
export function CodeOptions({group, by = 'code', only, disabled, label}: Props) {
  const items = (React.useContext(CodeBookContext)[group] || []).filter(c => !only || only.includes(c.code));
  if (!items.length)
    return (
      <option value="" disabled>
        {missingCodeReason(group)}
      </option>
    );
  return (
    <>
      {items.map(c => (
        <option key={c.code} value={by === 'name' ? c.name : c.code} disabled={disabled?.includes(c.code)}>
          {label ? label(c) : c.label ?? c.name}
        </option>
      ))}
    </>
  );
}
