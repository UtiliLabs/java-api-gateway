import {type ScreenHelp} from '../../help-contract';

/** 해당 화면에서 이어지는 작업과 운영 시 주의할 내용을 안내한다. */
export const commonMessagesHelp: ScreenHelp = {
  form: [['표시 내용', '실제로 보일 문구. {변수} 자리 표시를 쓸 수 있습니다.'], ['사용 여부', '미사용 메시지는 기본 문구로 대체됩니다.']],
  purpose: '게이트웨이·관리 API·운영 콘솔이 보여 주는 메시지 문구를 코드별로 관리합니다.',
  features: [['＋ 신규 등록 · 수정', '메시지 코드·문구를 입력합니다.'], ['적용', '저장한 변경을 운영에 반영합니다.'], ['엑셀 다운로드 · 업로드', '같은 양식으로 일괄 관리합니다.']],
  after: [{route: 'response-mapping', what: '응답 코드에 메시지 연결'}]
};
