import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {ids, useField, nameField} from '../common-fields';

/** 인증 정책 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const authPolicies: ScreenSpec = {
  approval: true,
  editable: true,
  description: '인증 서버·토큰 발급 정책을 등록합니다.',
  form: [
    {key: 'id', label: '정책 ID', kind: 'id', column: 0, typeCode: v => (v.type === '인증 서버' ? 'ATH' : v.type === '토큰 정책' ? 'TKN' : v.type === '업무 IdP' ? 'IDP' : '')},
    nameField('정책 이름'),
    {key: 'type', label: '유형', kind: 'select', required: true, column: 2, fixedOnEdit: true, codeGroup: 'AUTH_POLICY_TYPE'},
    useField,
    {key: 'issuer', label: 'issuer', kind: 'text', required: true, when: v => v.type === '인증 서버', placeholder: 'https://auth.jag.corp.local', pattern: /^https:\/\/[^\s/$.?#].[^\s]*$/, patternMessage: 'https:// 로 시작하는 URI를 입력하세요.', section: '인증 서버'},
    {key: 'grant', label: '허용 Grant', kind: 'multi', required: true, codeGroup: 'OAUTH_GRANT', initial: 'client_credentials', when: v => v.type === '인증 서버', section: '인증 서버', hint: '이 인증 서버가 발급할 수 있는 Grant입니다. Client는 이 안에서만 고릅니다.'},
    {key: 'defaultPolicy', label: '기본 토큰 정책', kind: 'select', required: true, options: l => ids(l, 'auth-policies').filter(x => x.startsWith('TKN-')), when: v => v.type === '인증 서버', section: '인증 서버'},
    {key: 'window', label: '실패 집계 시간', kind: 'number', unit: '초', required: true, min: 60, max: 3600, when: v => v.type === '인증 서버', section: '인증 서버'},
    {key: 'attempts', label: '실패 제한', kind: 'number', unit: '회', required: true, min: 3, max: 100, when: v => v.type === '인증 서버', section: '인증 서버'},
    {key: 'lock', label: '잠금 시간', kind: 'number', unit: '초', required: true, min: 60, max: 3600, when: v => v.type === '인증 서버', section: '인증 서버'},
    {key: 'signKey', label: '서명 키', kind: 'select', hint: 'JWT 토큰 정책에서는 호환되는 서명 키를 선택하세요.', options: l => ids(l, 'keys-certificates').filter(x => x.startsWith('KEY-')), when: v => v.type === '인증 서버', section: '인증 서버'},
    {key: 'tokenType', label: '토큰 형식', kind: 'select', required: true, codeGroup: 'TOKEN_FORMAT', initial: 'JWT', when: v => v.type === '토큰 정책', section: '토큰 정책'},
    {key: 'ttl', label: 'Access 유효 시간', kind: 'number', unit: '초', required: true, min: 60, max: 86400, initial: '900', when: v => v.type === '토큰 정책', section: '토큰 정책'},
    {key: 'algorithm', label: '서명 알고리즘', kind: 'select', required: true, codeGroup: 'SIGN_ALGORITHM', initial: 'RS256', when: v => v.type === '토큰 정책' && v.tokenType === 'JWT', section: '토큰 정책', hint: 'none은 허용하지 않습니다.'},
    {key: 'audience', label: 'Audience', kind: 'multi', required: true, codeGroup: 'AUDIENCE', initial: 'jag-api', when: v => v.type === '토큰 정책', section: '토큰 정책'},
    {key: 'skew', label: '허용 시계 오차', kind: 'number', unit: '초', required: true, min: 0, max: 120, initial: '30', when: v => v.type === '토큰 정책', section: '토큰 정책'},
    {key: 'refresh', label: 'Refresh 토큰', kind: 'select', required: true, codeGroup: 'USE_YN', initial: '미사용', when: v => v.type === '토큰 정책', section: 'Refresh 토큰', hint: 'authorization_code Client에만 발급합니다. client_credentials에는 발급하지 않습니다.'},
    {key: 'refreshAbsolute', label: 'Refresh 절대 유효 시간', kind: 'number', unit: '초', required: true, min: 3600, max: 7776000, initial: '2592000', when: v => v.type === '토큰 정책' && v.refresh === '사용', section: 'Refresh 토큰', hint: '최초 로그인부터 이 시간이 지나면 다시 로그인해야 합니다(최대 90일).'},
    {key: 'refreshIdle', label: 'Refresh 유휴 유효 시간', kind: 'number', unit: '초', required: true, min: 600, max: 7776000, initial: '604800', when: v => v.type === '토큰 정책' && v.refresh === '사용', section: 'Refresh 토큰',
      check: v => (Number(v.refreshIdle) > Number(v.refreshAbsolute) ? '유휴 유효 시간은 절대 유효 시간 이하여야 합니다.' : '')},
    {key: 'renewals', label: '최대 갱신 횟수', kind: 'number', unit: '회', min: 1, required: true, when: v => v.type === '토큰 정책' && v.refresh === '사용', section: 'Refresh 토큰'},
    {key: 'rotation', label: '회전·재사용 감지', kind: 'readonly', initial: '항상 회전 · 이미 쓴 토큰 재사용 시 Family 전체 폐기', when: v => v.type === '토큰 정책' && v.refresh === '사용', section: 'Refresh 토큰'},
    {key: 'idpIssuer', label: 'IdP issuer', kind: 'text', required: true, when: v => v.type === '업무 IdP', placeholder: 'https://login.corp.example', pattern: /^https:\/\/[^\s/$.?#].[^\s]*$/, patternMessage: 'https:// 로 시작하는 issuer를 입력하세요(OIDC Discovery로 엔드포인트·JWKS를 읽습니다).', section: '업무 IdP'},
    {key: 'idpClientId', label: 'IdP Client ID', kind: 'text', required: true, maxLength: 128, when: v => v.type === '업무 IdP', section: '업무 IdP', hint: 'JAG가 IdP에 등록된 Client ID입니다.'},
    {key: 'idpSecret', label: 'IdP Client Secret', kind: 'secret', required: true, keepOnEdit: true, when: v => v.type === '업무 IdP', section: '업무 IdP', hint: '암호화 저장되고 다시 표시되지 않습니다. 바꿀 때만 입력합니다.'},
    {key: 'idpScopes', label: '요청 Scope', kind: 'text', required: true, initial: 'openid', maxLength: 200, when: v => v.type === '업무 IdP', pattern: /^openid( [A-Za-z0-9_.:-]+)*$/, patternMessage: 'openid로 시작하고 공백으로 구분합니다.', section: '업무 IdP'},
    {key: 'idpClaim', label: '사용자 식별 클레임', kind: 'select', required: true, codeGroup: 'IDP_CLAIM', initial: 'sub', when: v => v.type === '업무 IdP', section: '업무 IdP', hint: '토큰의 sub(업무 사용자)로 넣을 IdP 클레임입니다. 거래 로그에는 이 값의 보호 표기만 남습니다.'}
  ],
  actions: [
    {id: 'jwks', label: 'JWKS 확인', group: '점검', reason: false, help: '외부에 공개되는 서명 공개키(JWKS) 목록을 확인합니다.', effect: '현재 공개 중인 kid·알고리즘·만료일을 보여 줍니다.', appliesTo: r => r[2] === '인증 서버'},
    {id: 'token-test', label: '토큰 정책 시험', group: '점검', reason: false, help: '이 정책으로 발급될 토큰의 내용을 모의로 확인합니다(실제 발급 없음).', effect: '발급될 클레임·만료 시각을 보여 줍니다.', appliesTo: r => r[2] === '토큰 정책', fields: [{key: 'client', label: '시험 Client', kind: 'select', required: true, options: l => ids(l, 'clients')}]},
    {id: 'idp-test', label: 'IdP 연결 시험', group: '점검', reason: false, help: 'issuer의 OIDC Discovery·JWKS를 읽고 TLS·서명 알고리즘을 확인합니다. 사용자 로그인은 하지 않습니다.', effect: '읽은 엔드포인트·kid·알고리즘과 문제점을 보여 줍니다.', appliesTo: r => r[2] === '업무 IdP'}
  ]
};
