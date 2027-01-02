import {type ScreenHelp, syncAfter, lifecycleTip, deleteTip} from '../../help-contract';

/** 해당 화면에서 이어지는 작업과 운영 시 주의할 내용을 안내한다. */
export const scopesHelp: ScreenHelp = {
  form: [
    ['Scope 이름', '승인자가 알아볼 수 있는 권한 이름입니다.']
  ],
  purpose: 'Client가 호출할 수 있는 거래 묶음(권한 범위)을 정합니다.',
  features: [
    ['＋ 신규 등록', 'Scope ID·인증 서버·허용 거래를 고릅니다. 인증 서버는 등록 후 바꿀 수 없습니다.'],
    ['사용 중지 · 삭제', '거래나 Client가 쓰는 Scope는 중지할 수 없습니다. ' + deleteTip]
  ],
  before: [{route: 'auth-policies', what: '인증 서버 등록'}],
  after: [syncAfter, {route: 'apis', what: 'Scope를 선택해 거래 등록·승인·적용'}, {route: 'clients', what: 'Client에 Scope 부여'}],
  tips: [lifecycleTip, '처음에는 허용 거래 없이 Scope를 사용으로 저장하고 적용합니다. 거래 적용 후 허용 거래를 추가하고 영향 거래를 다시 승인·적용하세요. 허용 거래가 없으면 호출할 수 없습니다.']
};
