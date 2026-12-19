import type {SearchField} from '../../../shared/ui/search/search-conditions';
import {deploymentColumns} from './deployment-display';

const at = (label: string) => deploymentColumns.indexOf(label);

/**
 * 설정 적용 이력 검색 항목. 기본 3개는 02 표 424(적용 ID · 적용 요청자 · 현재 적용 상태)를 따른다.
 * 검색 항목 이름은 목록 열 이름과 같다(같은 값을 두 이름으로 부르지 않는다).
 * 요청일시·설정 버전·변경 대상 및 미확인 대상 수는 추가 조건이다. ACK 수신과 적용 완료는 상태 값으로만 구분하며
 * 화면 검색이 서버의 대상별 적용 증거를 대신하지 않는다.
 */
export const deploymentSearchFields: readonly SearchField[] = [
  {column: at('적용 ID'), label: '적용 ID', kind: 'text', primary: true},
  {column: at('적용 요청자'), label: '적용 요청자', kind: 'reference', primary: true},
  {column: at('현재 적용 상태'), label: '현재 적용 상태', kind: 'select', codeGroup: 'DEPLOY_STATE', primary: true},
  {column: at('요청일시'), label: '요청일시', kind: 'datetimeRange'},
  {column: at('설정 버전'), label: '설정 버전', kind: 'text'},
  {column: at('변경 대상 및 주요 내용'), label: '변경 대상 및 주요 내용', kind: 'text'},
  {column: at('미확인'), label: '미확인', kind: 'numberRange'}
];
