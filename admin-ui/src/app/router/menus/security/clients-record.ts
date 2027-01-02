import {ScreenSpec, cidrPattern} from '../../../../shared/ui/forms/record-spec';
import {ids, nameField, useField} from '../common-fields';

/** 허용 Grant 다중 선택 값에 해당 Grant가 있는지(04 U66). */
const hasGrant = (v: Record<string, string>, g: string) => (v.grant || '').split(',').map(x => x.trim()).includes(g);
const isPublic = (v: Record<string, string>) => (v.clientType || '').startsWith('PUBLIC');
/** Redirect URI 한 줄: https 또는 네이티브 앱 loopback(http://127.0.0.1·[::1]). 와일드카드·fragment 금지. */
const redirectPattern = /^(https:\/\/[^\s*#]+|http:\/\/(127\.0\.0\.1|\[::1\])(:\d{1,5})?\/[^\s*#]*)$/;

/* ── 인증·보안 관리 ─────────────────────────────────────────── */

/** Client 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const clients: ScreenSpec = {
  approval: true,
  editable: true,
  description: '거래를 호출하는 시스템과 허용 범위를 등록합니다.',
  form: [
    {key: 'id', label: 'Client ID', kind: 'id', column: 0, section: '기본 정보', typeCode: () => 'CLI'},
    nameField('Client 이름'),
    {key: 'system', label: '호출 시스템', kind: 'select', required: true, column: 2, codeGroup: 'SYSTEM_CODE', section: '기본 정보', hint: '목록에 없으면 [공통 코드 관리]의 연계 시스템에 추가합니다.'},
    {key: 'channel', label: '허용 채널', kind: 'select', required: true, column: 3, codeGroup: 'CHANNEL', section: '기본 정보'},
    {...useField, column: 5, section: '기본 정보'},
    {key: 'authServer', label: '인증 서버', kind: 'select', required: true, options: l => (l['auth-policies'] || []).filter(row => row[2] === '인증 서버' && row[4] === '사용' && row[5] === '적용 완료').map(row => row[0]), section: '인증', hint: '변경하면 Scope·Audience를 다시 선택해야 합니다.'},
    {key: 'clientType', label: 'Client 유형', kind: 'select', required: true, codeGroup: 'CLIENT_TYPE', initial: 'CONFIDENTIAL (서버 간 연계)', fixedOnEdit: true, section: '인증', hint: 'PUBLIC은 Secret을 보관할 수 없는 브라우저·모바일 앱용이며 authorization_code + PKCE만 씁니다. 등록 후 바꿀 수 없습니다.'},
    {key: 'grant', label: '허용 Grant', kind: 'multi', required: true, codeGroup: 'OAUTH_GRANT', initial: 'client_credentials', section: '인증', hint: '서버 간 연계는 client_credentials, 사용자 로그인이 필요한 앱은 authorization_code(PKCE 필수), 갱신이 필요하면 refresh_token을 함께 고릅니다.',
      check: v =>
        isPublic(v) && hasGrant(v, 'client_credentials')
          ? 'PUBLIC Client는 client_credentials를 쓸 수 없습니다.'
          : hasGrant(v, 'refresh_token') && !hasGrant(v, 'authorization_code')
            ? 'refresh_token은 authorization_code와 함께만 허용합니다(client_credentials는 갱신 토큰을 발급하지 않음).'
            : ''},
    {key: 'authMethod', label: '인증 방식', kind: 'select', required: true, codeGroup: 'CLIENT_AUTH_METHOD', initial: 'client_secret_basic', section: '인증',
      check: v =>
        isPublic(v) !== (v.authMethod || '').startsWith('none')
          ? isPublic(v) ? 'PUBLIC Client는 인증 방식 none(PKCE 필수)만 씁니다.' : 'CONFIDENTIAL Client는 none을 쓸 수 없습니다.'
          : ''},
    {key: 'redirectUris', label: 'Redirect URI', kind: 'textarea', required: true, when: v => hasGrant(v, 'authorization_code'), pattern: redirectPattern, patternMessage: '한 줄에 하나씩 정확한 https URI(네이티브 앱은 http://127.0.0.1)로 입력하세요. 와일드카드·#은 쓸 수 없습니다.', placeholder: 'https://shop.example.com/oauth/callback', section: '인증', hint: '등록한 URI와 정확히 같을 때만 인가 코드를 돌려줍니다.'},
    {key: 'pkce', label: 'PKCE', kind: 'readonly', initial: 'S256 필수 (plain 거절)', when: v => hasGrant(v, 'authorization_code'), section: '인증'},
    {key: 'idp', label: '업무 IdP', kind: 'select', required: true, options: l => (l['auth-policies'] || []).filter(row => row[2] === '업무 IdP' && row[4] === '사용' && row[5] === '적용 완료').map(row => row[0]), when: v => hasGrant(v, 'authorization_code'), section: '인증', hint: '사용자 로그인은 [인증 정책 관리]에 등록한 업무 IdP가 맡습니다. JAG는 업무 사용자 계정을 보관하지 않습니다.'},
    {key: 'clientCert', label: '연결 인증서', kind: 'multi', required: true, options: l => (l['keys-certificates'] || []).filter(r => r[2] === '호출자 인증서').map(r => r[0]), when: v => v.authMethod === 'tls_client_auth', section: '인증', hint: '[키·인증서 관리]에 용도 \'호출자 인증서\'로 등록한 것만 고릅니다. 교체 기간에는 두 개를 함께 지정합니다.'},
    {key: 'scopes', label: 'Scope', kind: 'multi', required: true, options: (l, v) => (l.scopes || []).filter(row => row[2] === v.authServer && row[4] === '사용' && row[5] === '적용 완료').map(row => row[0]), section: '인증', hint: '이 Client가 호출할 수 있는 권한 범위입니다.'},
    {key: 'audience', label: 'Audience', kind: 'multi', required: true, codeGroup: 'AUDIENCE', initial: 'jag-api', section: '인증'},
    {key: 'accessPolicy', label: 'Access 정책', kind: 'select', required: true, options: l => (l['auth-policies'] || []).filter(row => row[2] === '토큰 정책' && row[4] === '사용' && row[5] === '적용 완료').map(row => row[0]), section: '인증'},
    {key: 'ips', label: '허용 IP/CIDR', kind: 'textarea', required: true, column: 4, when: v => !isPublic(v), pattern: cidrPattern, patternMessage: '한 줄에 하나씩 IPv4/IPv6 주소 또는 CIDR(예: 10.10.30.0/24)로 입력하세요.', placeholder: '10.10.30.21\n10.10.31.0/24', section: '접근 제한'},
    {key: 'virtualUse', label: '가상 응답 이용', kind: 'select', required: true, codeGroup: 'VIRTUAL_USE', resetOnCopy: true, initial: '사용 안 함', section: '접근 제한', hint: '개발·테스트 환경에서만 적용됩니다. 운영 환경에서는 허용해도 항상 차단합니다.'}
  ],
  actions: [
    {
      id: 'issue-secret',
      label: 'Secret 발급·교체',
      group: '자격 증명',
      reauth: true,
      // 인증서(tls_client_auth)·서명(private_key_jwt) 방식 Client는 Secret을 쓰지 않는다.
      appliesTo: (_r, v) => !!v && (v.authMethod || 'client_secret_basic').startsWith('client_secret'),
      help: '새 Client Secret을 발급합니다. 기존 Secret은 유예 종료 시각까지 함께 사용할 수 있습니다.',
      effect: '새 Secret을 지금 한 번만 표시하고, 기존 Secret은 유예 종료 후 사용할 수 없게 됩니다.',
      fields: [
        {key: 'expires', label: '새 Secret 만료일', kind: 'date', required: true, hint: '보안 정책 상한 1년'},
        {key: 'grace', label: '기존 Secret 유예 종료', kind: 'datetime', required: true, hint: '호출 측이 새 Secret으로 바꿀 시간을 둡니다(권장 24시간).'}
      ]
    },
    {id: 'auth-test', label: '인증 시험', group: '자격 증명', reason: false, help: '등록된 설정으로 토큰 발급을 모의 시험합니다(실제 토큰은 발급하지 않음).', effect: '발급 가능 여부와 실효 Scope·TTL을 보여 줍니다.', fields: [{key: 'scope', label: '시험 Scope', kind: 'select', required: true, options: l => ids(l, 'scopes')}]},
    {id: 'block', label: '차단', blockedBy: r => r[6] === '차단' ? '이미 차단했습니다.' : r[5] === '사용' ? '' : '사용 중인 Client만 차단할 수 있습니다.', group: '긴급 조치', danger: true, reauth: true, help: '유출·오남용이 의심될 때 이 Client의 토큰 발급과 거래 호출을 즉시 막습니다.', effect: '신규 발급과 호출을 막고 기존 토큰을 폐기합니다. 인스턴스별 확인 결과는 따로 표시합니다.'},
    {id: 'unblock', label: '차단 해제', group: '긴급 조치', danger: true, reauth: true,
      blockedBy: r => r[6] === '차단' ? '' : '긴급 차단된 Client만 해제할 수 있습니다.',
      help: '차단 원인을 해소한 뒤 새 인증 요청을 허용합니다.',
      effect: '기존에 폐기한 토큰은 다시 쓸 수 없습니다. 인스턴스별 반영 결과를 확인하세요.'}
  ]
};
