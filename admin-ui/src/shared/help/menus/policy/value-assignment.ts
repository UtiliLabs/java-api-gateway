import {type ScreenHelp, syncAfter, tradeTip, deleteTip} from '../../help-contract';

/** 해당 화면에서 이어지는 작업과 운영 시 주의할 내용을 안내한다. */
export const valueAssignmentHelp: ScreenHelp = {
  form: [['정책 이름', '정책 이름.'], ['방향 · 대상 위치', '요청/응답과 값을 넣을 Header 등 위치.'], ['설정 값', '고정값은 기관 코드 등 일반 업무 문자열입니다. 상세와 편집 엑셀에 그대로 표시됩니다. 비밀번호·토큰은 송신 인증에서 관리하세요.'], ['변경 사유', '승인용 사유.']],
  purpose: '대상 시스템으로 보내기 전에 Header 등 정해진 값을 넣거나 바꾸는 규칙을 정합니다(예: 연계 시스템 코드).',
  features: [
    ['＋ 신규 등록', '정책 ID·대상 위치·설정 값(고정 값 또는 추출 값)을 입력합니다.'],
    ['사용 중지 · 삭제', deleteTip]
  ],
  after: [{route: 'apis', what: '거래에 설정 규칙 연결'}, syncAfter],
  tips: [tradeTip, '업무 Body 전체 변환은 지원하지 않습니다. 정해진 위치의 값만 설정합니다.']
};
