import type {Row} from '../../../shared/api/ui-port';
import {FieldSpec, Lists} from '../../../shared/ui/forms/record-spec';

/** 대상 목록의 식별자만 반환한다. 등록 행이 없으면 빈 목록을 유지한다. */
export const ids = (lists: Lists, screen: string) => (lists[screen] || []).map(r => r[0]);
/** [키·인증서 관리]에서 용도(3번째 열)가 같은 비밀 ID. 비밀 값이 아니라 참조 ID만 고른다. */
export const secretsOf = (lists: Lists, usage: string) => (lists['keys-certificates'] || []).filter(r => r[2] === usage).map(r => r[0]);
/**
 * 통신 설정 선택지(서버가 준 'adapter-channels' 행 [참조, Adapter ID, Adapter 이름, 설정명, 기능, 수신/송신, 프로토콜, …]).
 * 값은 'Adapter ID · 설정명' 참조다. 방향·프로토콜로 거르며 첫 설정이나 전체를 자동으로 고르지 않는다(04 U79).
 */
export const channels = (lists: Lists, dir: '수신' | '송신', protocols?: readonly string[]) =>
  (lists['adapter-channels'] || []).filter(r => r[5] === dir && (!protocols || protocols.includes(r[6]))).map(r => r[0]);
export const distinct = (lists: Lists, screen: string, col: number) => [...new Set((lists[screen] || []).map(r => r[col]).filter(Boolean))];
export const useField: FieldSpec = {
  key: 'enabled',
  label: '사용 여부',
  kind: 'select',
  required: true,
  codeGroup: 'USE_YN',
  initial: '미사용',
  hint: '확인을 마친 뒤 사용으로 바꾸는 것을 권장합니다.'
};
export const nameField = (label: string, column = 1): FieldSpec => ({key: 'name', label, kind: 'text', required: true, maxLength: 80, column});
export const describe: FieldSpec = {key: 'description', label: '설명', kind: 'textarea', maxLength: 500, placeholder: '용도·담당 부서·주의사항'};
export const state = (r: Row) => r[r.length - 1];
