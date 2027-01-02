import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {ids, useField, nameField, describe} from '../common-fields';

/** Scope 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const scopes: ScreenSpec = {
  approval: true,
  editable: true,
  description: 'Client에 부여하는 거래 호출 권한 범위를 등록합니다.',
  form: [
    {key: 'id', label: 'Scope ID', kind: 'id', column: 0},
    nameField('Scope 이름'),
    {key: 'authServer', label: '인증 서버', kind: 'select', required: true, column: 2, fixedOnEdit: true, options: l => (l['auth-policies'] || []).filter(row => row[2] === '인증 서버' && row[4] === '사용' && row[5] === '적용 완료').map(row => row[0]), hint: '등록 후 변경할 수 없습니다.'},
    useField,
    {key: 'apis', label: '허용 거래', kind: 'multi', section: '허용 거래', options: l => ids(l, 'apis'), hint: '선택하지 않으면 이 Scope로 호출할 수 있는 거래가 없습니다.'},
    {...describe, column: 6}
  ]
};
