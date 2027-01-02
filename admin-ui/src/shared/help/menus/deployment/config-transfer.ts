import {type ScreenHelp, syncAfter} from '../../help-contract';

/** 해당 화면에서 이어지는 작업과 운영 시 주의할 내용을 안내한다. */
export const configTransferHelp: ScreenHelp = {
  form: [
    ['작업', '내보내기 또는 가져오기입니다. 누른 버튼에 따라 정해집니다.']
  ],
  purpose: '개발 → 검증 → 운영 환경 사이로 설정을 옮깁니다. 비밀값은 패키지에 넣지 않습니다.',
  features: [
    ['＋ 내보내기', '원본 환경·대상 메뉴·참조 포함 여부를 정해 패키지를 만듭니다.'],
    ['＋ 가져오기', '대상 환경에서 파일을 열어 비교합니다. 기존 ID를 유지하려면 신규 ID를 비워 두세요. 새 Adapter ID를 입력하면 같은 패키지의 거래 참조가 함께 바뀝니다. 개별 매핑이 우선입니다.'],
    ['다시 검증 · 충돌 비교 · 변경 저장', '신규 ID·참조·충돌 처리를 바꾸면 다시 검증합니다. 작업 ID로 저장 결과를 확인하고 패키지 ID로 양쪽 환경의 이력을 대조합니다.']
  ],
  after: [{route: 'approvals', what: '가져온 변경 승인'}, syncAfter, {route: 'keys-certificates', what: '대상 환경에서 비밀값 다시 등록'}],
  tips: ['가져오기는 기존 운영 설정을 덮어쓰지 않고 변경으로만 저장합니다.']
};
