import {type ScreenHelp, syncAfter, lifecycleTip, deleteTip} from '../../help-contract';

/** 해당 화면에서 이어지는 작업과 운영 시 주의할 내용을 안내한다. */
export const authPoliciesHelp: ScreenHelp = {
  form: [
    ['issuer', '토큰의 발급자(iss) 값입니다. https:// 로 시작하며, 바꾸면 이미 발급한 토큰의 검증이 실패합니다.'],
    ['허용 Grant', 'client_credentials(서버 간), authorization_code(사용자 로그인, PKCE 필수), refresh_token(회전) 중 이 서버가 발급할 방식을 고릅니다.'],
    ['서명 키', '[키·인증서 관리]에 용도 \'JWT 서명\'으로 등록한 키를 고릅니다.'],
    ['Access 유효 시간', '발급한 토큰을 쓸 수 있는 시간입니다. 짧을수록 유출됐을 때 피해가 작습니다.'],
    ['허용 시계 오차', '서버 사이의 시각 차이를 이만큼까지 허용합니다.']
  ],
  purpose: '토큰을 발급하는 인증 서버, 토큰 정책(유효 시간·Audience·서명 알고리즘·Refresh 회전), 사용자 로그인을 맡길 업무 IdP를 정합니다.',
  features: [
    ['＋ 신규 등록', '유형(인증 서버·토큰 정책·업무 IdP)에 따라 Issuer·서명 키, 유효 시간·Audience·Refresh 기간, 또는 IdP 주소·Client ID를 입력합니다.'],
    ['IdP 연결 시험', '업무 IdP의 OIDC 메타데이터와 공개 키를 읽어 연결을 확인합니다(사용자 로그인 없음).'],
    ['JWKS 확인 · 토큰 정책 시험', '공개 키 게시와 발급될 토큰 내용을 미리 봅니다(실제 발급 없음).'],
    ['사용 중지 · 삭제', 'Client·유효 토큰이 쓰는 정책은 중지할 수 없습니다. ' + deleteTip]
  ],
  before: [{route: 'keys-certificates', what: '서명 키 등록'}],
  after: [{route: 'scopes', what: 'Scope 등록'}, {route: 'clients', what: 'Client에 인증 서버·정책 지정'}, syncAfter],
  tips: [lifecycleTip]
};
