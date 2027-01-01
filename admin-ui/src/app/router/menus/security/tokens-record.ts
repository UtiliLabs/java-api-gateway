import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {ids, state} from '../common-fields';

/** 토큰 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const tokens: ScreenSpec = {
  actions: [
    {id: 'revoke-family', label: 'Family 폐기', group: '폐기', danger: true, reauth: true, appliesTo: r => r[2] === 'Refresh', help: '이 Refresh 토큰과 같은 로그인에서 회전된 Refresh·Access 토큰을 모두 폐기합니다. 재사용이 감지되면 서버가 자동으로 같은 조치를 합니다.', effect: '해당 Family의 모든 토큰을 즉시 무효화합니다. 사용자는 다시 로그인해야 합니다.', blockedBy: r => (state(r) !== '유효' ? '이미 만료·폐기된 토큰입니다.' : '')},
    {id: 'revoke', label: '토큰 폐기', group: '폐기', danger: true, help: '유출이 의심되는 토큰 1건을 즉시 무효화합니다.', effect: '모든 인스턴스에서 이 토큰으로의 호출을 즉시 거부합니다.', blockedBy: r => (state(r) !== '유효' ? '이미 만료·폐기된 토큰입니다.' : '')},
    {id: 'revoke-client', label: 'Client 일괄 폐기', group: '폐기', danger: true, reauth: true, help: '이 토큰을 발급받은 Client의 유효 토큰을 모두 폐기합니다.', effect: '해당 Client의 모든 유효 토큰을 폐기합니다. Client는 새 토큰을 다시 발급받아야 합니다.'},
    {id: 'verify', label: '검증 시험', group: '점검', reason: false, help: '토큰 원문을 붙여 넣어 서명·만료·Scope를 확인합니다. 입력값은 저장하지 않습니다.', effect: '검증 결과를 보여 줍니다.', fields: [{key: 'token', label: '토큰 원문', kind: 'secret', required: true}, {key: 'issuer', label: '대상 issuer', kind: 'select', required: true, options: l => ids(l, 'auth-policies').filter(x => x.startsWith('ATH-'))}]}
  ]
};
