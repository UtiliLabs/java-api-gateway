import type {Row} from '../api/ui-port';

const installed = new WeakSet<Row>();

/** 서버가 삭제 보호 대상으로 명시한 그룹 행에만 표시한다. 같은 코드의 사용자 정의 그룹은 보호하지 않는다. */
export function markInstalledGroup(row: Row) {
  installed.add(row);
}

/** 행이 교체되면 최신 조회 결과로 판단하고 이전 행은 붙잡지 않는다. */
export function isInstalledGroup(row: Row) {
  return installed.has(row);
}
