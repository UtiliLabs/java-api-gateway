import {type ScreenHelp, syncAfter} from '../../help-contract';

/** 해당 화면에서 이어지는 작업과 운영 시 주의할 내용을 안내한다. */
export const configTransferHelp: ScreenHelp = {
  form: [
    ['작업', '내보내기 또는 가져오기입니다. 누른 버튼에 따라 정해집니다.']
  ],
  purpose: '개발 → 검증 → 운영 환경 사이로 설정을 옮깁니다. 비밀값은 패키지에 넣지 않습니다.',
  features: [
    ['＋ 내보내기', '원본 환경·대상 메뉴·참조 포함 여부를 정해 패키지를 만듭니다.'],
    ['＋ 가져오기', '패키지 파일을 올려 대상 환경 설정과 비교·검증합니다.'],
    ['다시 검증 · 충돌 비교 · 변경 저장', '충돌을 확인하고 대상 환경의 변경으로 저장합니다.']
  ],
  after: [{route: 'approvals', what: '가져온 변경 승인'}, syncAfter, {route: 'keys-certificates', what: '대상 환경에서 비밀값 다시 등록'}],
  tips: ['가져오기는 기존 운영 설정을 덮어쓰지 않고 변경으로만 저장합니다.']
};
