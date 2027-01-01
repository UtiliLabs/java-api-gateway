import {type ScreenHelp} from '../../help-contract';

/** 해당 화면에서 이어지는 작업과 운영 시 주의할 내용을 안내한다. */
export const tokensHelp: ScreenHelp = {
  purpose: '발급된 Access·Refresh 토큰을 조회하고 필요하면 폐기합니다.',
  features: [
    ['토큰 폐기', '선택한 토큰을 즉시 모든 인스턴스에서 거부합니다.'],
    ['Client 일괄 폐기', '같은 Client의 유효 토큰을 모두 폐기합니다.'],
    ['Family 폐기', 'Refresh 토큰을 고르면 같은 로그인에서 이어진 토큰(Family)을 모두 폐기합니다. 재사용이 탐지되면 자동으로 폐기됩니다.'],
    ['검증 시험', '입력한 토큰의 서명·만료·Scope를 확인합니다(저장하지 않음).']
  ],
  tips: ['토큰 원문은 저장·조회하지 않습니다.', '엑셀은 내려받기만 있습니다.']
};
