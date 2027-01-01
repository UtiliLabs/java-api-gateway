import {type ScreenHelp, syncAfter, lifecycleTip} from '../../help-contract';

/** 해당 화면에서 이어지는 작업과 운영 시 주의할 내용을 안내한다. */
export const clientsHelp: ScreenHelp = {
  purpose: '거래를 호출하는 시스템(Client)을 등록하고 인증 방식·Scope·허용 IP·채널을 정합니다.',
  form: [
    ['호출 시스템', '[공통 코드 관리]의 연계 시스템에서 고릅니다.'],
    ['인증 방식', 'Secret(client_secret_basic), 서명(private_key_jwt), 인증서(tls_client_auth) 중 하나.'],
    ['연결 인증서', 'tls_client_auth일 때만 보입니다. 교체 기간에는 새 인증서와 기존 인증서를 함께 지정합니다.'],
    ['Client 유형', 'CONFIDENTIAL은 비밀값을 보관할 수 있는 서버, PUBLIC은 모바일·브라우저 앱입니다. PUBLIC은 Secret 없이 authorization_code+PKCE만 씁니다. 등록 후 바꿀 수 없습니다.'],
    ['허용 IP/CIDR', '이 주소에서 온 호출만 받습니다. 한 줄에 하나씩 적습니다(예: 10.10.31.0/24). PUBLIC Client에는 보이지 않습니다.'],
    ['가상 응답 이용', '대상 시스템 없이 정해 둔 응답을 받을지 정합니다. 개발·테스트 환경에서만 적용됩니다.']
  ],
  features: [
    ['＋ 신규 등록', 'Client ID·호출 시스템·채널·인증 서버·Scope·허용 IP를 입력합니다.'],
    ['Secret 발급·교체', '새 Secret을 한 번만 보여 줍니다. 기존 Secret은 유예 시각까지 함께 쓸 수 있습니다(본인 확인).'],
    ['인증 시험', '실제 토큰 없이 발급 가능 여부·실효 Scope를 확인합니다.'],
    ['차단', '유출·오남용 의심 시 즉시 모든 인스턴스에서 차단하고 발급 토큰을 폐기합니다.']
  ],
  steps: ['등록 → [저장](바로 반영)', '[Secret 발급·교체]로 Secret 발급 후 호출 측에 안전하게 전달', '[인증 시험]으로 확인'],
  before: [{route: 'scopes', what: '부여할 Scope 등록'}, {route: 'auth-policies', what: '인증 서버·토큰 정책 등록'}],
  after: [{route: 'tokens', what: '발급 토큰 확인·폐기'}, {route: 'auth-history', what: '인증 성공·실패 확인'}, syncAfter],
  tips: [lifecycleTip, '차단·Secret 교체도 즉시 반영됩니다.']
};
