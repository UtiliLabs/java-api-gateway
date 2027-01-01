import {type ScreenHelp, syncAfter, tradeTip, deleteTip} from '../../help-contract';

/** 해당 화면에서 이어지는 작업과 운영 시 주의할 내용을 안내한다. */
export const responseMappingHelp: ScreenHelp = {
  form: [['정책 이름', '정책 이름.'], ['원본 코드 → 최종 코드', '대상 시스템 코드를 클라이언트에 돌려줄 코드로 바꿉니다.'], ['메시지 템플릿', '[공통 메시지 관리]의 메시지 코드를 고릅니다.'], ['변경 사유', '승인용 사유.']],
  purpose: '게이트웨이가 돌려주는 오류·안내 응답 코드와 메시지를 정합니다.',
  features: [
    ['＋ 신규 등록', '응답 코드·HTTP 상태·메시지 코드를 입력합니다.'],
    ['사용 중지 · 삭제', '기본 오류 응답은 삭제할 수 없습니다. ' + deleteTip]
  ],
  before: [{route: 'common-messages', what: '응답에 쓸 메시지 문구 등록'}],
  after: [{route: 'value-validation', what: '검증 거절 응답으로 연결'}, syncAfter],
  tips: [tradeTip]
};
