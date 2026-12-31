import type {Row} from '../../shared/api/ui-port';
import {retryBlocked, rollbackBlocked} from '../../features/deployment-history/model/deployment-display';
import {ActionSpec, FieldSpec, Lists, ScreenSpec, Values, cidrPattern} from '../../shared/ui/forms/record-spec';
import {reservedBinds, sqlIssue, sqlStageKinds, sqlStageLabel, type SqlStageCode} from '../../shared/config/job-sql';
import {codeNames, type CodeBook} from '../../shared/codes/code-book';

/**
 * 메뉴별 등록 양식·상세 조치 명세(02 부록 A 버튼·행위 계약 · UI-xx 세부 입력 계약 원천).
 * 원천 ID: Client UI-15 · Scope UI-40-02 · 인증 정책 UI-40-01/41-01 · 키·인증서 A.08 · 통신·비동기 UI-28 ·
 * 알림 UI-32/33 · 서비스 통제 UI-35 · 토큰 UI-16 · 거래 로그 UI-27/29 · 설정 이관 UI-26 ·
 * 거래 실행 관리(처리 단계 거래·스케줄·영업일 캘린더·실행 현황, 04 U69).
 * 버튼 이름·확인창 제목·결과 문구는 같은 이름을 쓰고 화면별 별칭을 만들지 않는다.
 */
const ids = (lists: Lists, screen: string) => (lists[screen] || []).map(r => r[0]);
/** [키·인증서 관리]에서 용도(3번째 열)가 같은 비밀 ID. 비밀 값이 아니라 참조 ID만 고른다. */
const secretsOf = (lists: Lists, usage: string) => (lists['keys-certificates'] || []).filter(r => r[2] === usage).map(r => r[0]);
/**
 * 통신 설정 선택지(서버가 준 'adapter-channels' 행 [참조, Adapter ID, Adapter 이름, 설정명, 기능, 수신/송신, 프로토콜, …]).
 * 값은 'Adapter ID · 설정명' 참조다. 방향·프로토콜로 거르며 첫 설정이나 전체를 자동으로 고르지 않는다(04 U79).
 */
const channels = (lists: Lists, dir: '수신' | '송신', protocols?: readonly string[]) =>
  (lists['adapter-channels'] || []).filter(r => r[5] === dir && (!protocols || protocols.includes(r[6]))).map(r => r[0]);
const distinct = (lists: Lists, screen: string, col: number) => [...new Set((lists[screen] || []).map(r => r[col]).filter(Boolean))];
const useField: FieldSpec = {
  key: 'enabled',
  label: '사용 여부',
  kind: 'select',
  required: true,
  codeGroup: 'USE_YN',
  initial: '미사용',
  hint: '신규는 미사용으로 등록하고, 승인·적용 후 사용으로 바꾸는 것을 권장합니다.'
};
const nameField = (label: string, column = 1): FieldSpec => ({key: 'name', label, kind: 'text', required: true, maxLength: 80, column});
const describe: FieldSpec = {key: 'description', label: '설명', kind: 'textarea', maxLength: 500, placeholder: '용도·담당 부서·주의사항'};
const state = (r: Row) => r[r.length - 1];
/** 허용 Grant 다중 선택 값에 해당 Grant가 있는지(04 U66). */
const hasGrant = (v: Record<string, string>, g: string) => (v.grant || '').split(',').map(x => x.trim()).includes(g);
const isPublic = (v: Record<string, string>) => (v.clientType || '').startsWith('PUBLIC');
/** Redirect URI 한 줄: https 또는 네이티브 앱 loopback(http://127.0.0.1·[::1]). 와일드카드·fragment 금지. */
const redirectPattern = /^(https:\/\/[^\s*#]+|http:\/\/(127\.0\.0\.1|\[::1\])(:\d{1,5})?\/[^\s*#]*)$/;

/* ── 인증·보안 관리 ─────────────────────────────────────────── */

const clients: ScreenSpec = {
  approval: true,
  editable: true,
  description: '거래를 호출하는 시스템과 허용 범위를 등록합니다.',
  form: [
    {key: 'id', label: 'Client ID', kind: 'id', column: 0, section: '기본 정보', typeCode: () => 'CLI'},
    nameField('Client 이름'),
    {key: 'system', label: '호출 시스템', kind: 'select', required: true, column: 2, codeGroup: 'SYSTEM_CODE', section: '기본 정보', hint: '목록에 없으면 [공통 코드 관리]의 연계 시스템에 추가합니다.'},
    {key: 'channel', label: '허용 채널', kind: 'select', required: true, column: 3, codeGroup: 'CHANNEL', section: '기본 정보'},
    {...useField, column: 5, section: '기본 정보'},
    {key: 'authServer', label: '인증 서버', kind: 'select', required: true, options: l => ids(l, 'auth-policies').filter(x => x.startsWith('ATH-')), initial: 'ATH-COM-001', section: '인증', hint: '변경하면 Scope·Audience를 다시 선택해야 합니다.'},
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
    {key: 'idp', label: '업무 IdP', kind: 'select', required: true, options: l => ids(l, 'auth-policies').filter(x => x.startsWith('IDP-')), when: v => hasGrant(v, 'authorization_code'), section: '인증', hint: '사용자 로그인은 [인증 정책 관리]에 등록한 업무 IdP가 맡습니다. JAG는 업무 사용자 계정을 보관하지 않습니다.'},
    {key: 'clientCert', label: '연결 인증서', kind: 'multi', required: true, options: l => (l['keys-certificates'] || []).filter(r => r[2] === '호출자 인증서').map(r => r[0]), when: v => v.authMethod === 'tls_client_auth', section: '인증', hint: '[키·인증서 관리]에 용도 \'호출자 인증서\'로 등록한 것만 고릅니다. 교체 기간에는 두 개를 함께 지정합니다.'},
    {key: 'scopes', label: 'Scope', kind: 'multi', required: true, options: l => ids(l, 'scopes'), section: '인증', hint: '이 Client가 호출할 수 있는 권한 범위입니다.'},
    {key: 'audience', label: 'Audience', kind: 'multi', required: true, codeGroup: 'AUDIENCE', initial: 'jag-api', section: '인증'},
    {key: 'accessPolicy', label: 'Access 정책', kind: 'select', required: true, options: l => ['상속 (TKN-COM-001)', ...ids(l, 'auth-policies').filter(x => x.startsWith('TKN-') && x !== 'TKN-COM-001')], initial: '상속 (TKN-COM-001)', section: '인증'},
    {key: 'ips', label: '허용 IP/CIDR', kind: 'textarea', required: true, column: 4, when: v => !isPublic(v), pattern: cidrPattern, patternMessage: '한 줄에 하나씩 IPv4/IPv6 주소 또는 CIDR(예: 10.10.30.0/24)로 입력하세요.', placeholder: '10.10.30.21\n10.10.31.0/24', section: '접근 제한'},
    {key: 'virtualUse', label: '가상 응답 이용', kind: 'select', required: true, codeGroup: 'VIRTUAL_USE', initial: '사용 안 함', section: '접근 제한', hint: '개발·테스트 환경에서만 적용됩니다. 운영 환경에서는 허용해도 항상 차단합니다.'}
  ],
  actions: [
    {
      id: 'issue-secret',
      label: 'Secret 발급·교체',
      group: '자격 증명',
      reauth: true,
      help: '새 Client Secret을 발급합니다. 기존 Secret은 유예 종료 시각까지 함께 사용할 수 있습니다.',
      effect: '새 Secret을 지금 한 번만 표시하고, 기존 Secret은 유예 종료 후 사용할 수 없게 됩니다.',
      fields: [
        {key: 'expires', label: '새 Secret 만료일', kind: 'date', required: true, hint: '보안 정책 상한 1년'},
        {key: 'grace', label: '기존 Secret 유예 종료', kind: 'datetime', required: true, hint: '호출 측이 새 Secret으로 바꿀 시간을 둡니다(권장 24시간).'}
      ]
    },
    {id: 'auth-test', label: '인증 시험', group: '자격 증명', reason: false, help: '등록된 설정으로 토큰 발급을 모의 시험합니다(실제 토큰은 발급하지 않음).', effect: '발급 가능 여부와 실효 Scope·TTL을 보여 줍니다.', fields: [{key: 'scope', label: '시험 Scope', kind: 'select', required: true, options: l => ids(l, 'scopes')}]},
    {id: 'block', label: '차단', group: '긴급 조치', danger: true, reauth: true, help: '유출·오남용이 의심될 때 이 Client의 토큰 발급과 거래 호출을 즉시 막습니다.', effect: '모든 인스턴스에서 즉시 차단하고, 발급된 토큰을 모두 폐기합니다.'}
  ]
};

const scopes: ScreenSpec = {
  approval: true,
  editable: true,
  description: 'Client에 부여하는 거래 호출 권한 범위를 등록합니다.',
  form: [
    {key: 'id', label: 'Scope ID', kind: 'id', column: 0},
    nameField('Scope 이름'),
    {key: 'authServer', label: '인증 서버', kind: 'select', required: true, column: 2, fixedOnEdit: true, options: l => ids(l, 'auth-policies').filter(x => x.startsWith('ATH-')), initial: 'ATH-COM-001', hint: '등록 후 변경할 수 없습니다.'},
    useField,
    {key: 'apis', label: '허용 거래', kind: 'multi', options: l => ids(l, 'apis'), hint: '선택하지 않으면 이 Scope로 호출할 수 있는 거래가 없습니다.'},
    describe
  ]
};

const authPolicies: ScreenSpec = {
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
    {key: 'signKey', label: '서명 키', kind: 'select', required: true, options: l => ids(l, 'keys-certificates').filter(x => x.startsWith('KEY-')), when: v => v.type === '인증 서버', section: '인증 서버'},
    {key: 'tokenType', label: '토큰 형식', kind: 'select', required: true, codeGroup: 'TOKEN_FORMAT', initial: 'JWT', when: v => v.type === '토큰 정책', section: '토큰 정책'},
    {key: 'ttl', label: 'Access 유효 시간', kind: 'number', unit: '초', required: true, min: 60, max: 86400, initial: '900', when: v => v.type === '토큰 정책', section: '토큰 정책'},
    {key: 'algorithm', label: '서명 알고리즘', kind: 'select', required: true, codeGroup: 'SIGN_ALGORITHM', initial: 'RS256', when: v => v.type === '토큰 정책' && v.tokenType === 'JWT', section: '토큰 정책', hint: 'none은 허용하지 않습니다.'},
    {key: 'audience', label: 'Audience', kind: 'multi', required: true, codeGroup: 'AUDIENCE', initial: 'jag-api', when: v => v.type === '토큰 정책', section: '토큰 정책'},
    {key: 'skew', label: '허용 시계 오차', kind: 'number', unit: '초', required: true, min: 0, max: 120, initial: '30', when: v => v.type === '토큰 정책', section: '토큰 정책'},
    {key: 'refresh', label: 'Refresh 토큰', kind: 'select', required: true, codeGroup: 'USE_YN', initial: '미사용', when: v => v.type === '토큰 정책', section: 'Refresh 토큰', hint: 'authorization_code Client에만 발급합니다. client_credentials에는 발급하지 않습니다.'},
    {key: 'refreshAbsolute', label: 'Refresh 절대 유효 시간', kind: 'number', unit: '초', required: true, min: 3600, max: 7776000, initial: '2592000', when: v => v.type === '토큰 정책' && v.refresh === '사용', section: 'Refresh 토큰', hint: '최초 로그인부터 이 시간이 지나면 다시 로그인해야 합니다(최대 90일).'},
    {key: 'refreshIdle', label: 'Refresh 유휴 유효 시간', kind: 'number', unit: '초', required: true, min: 600, max: 7776000, initial: '604800', when: v => v.type === '토큰 정책' && v.refresh === '사용', section: 'Refresh 토큰',
      check: v => (Number(v.refreshIdle) > Number(v.refreshAbsolute) ? '유휴 유효 시간은 절대 유효 시간 이하여야 합니다.' : '')},
    {key: 'rotation', label: '회전·재사용 감지', kind: 'readonly', initial: '항상 회전 · 이미 쓴 토큰 재사용 시 Family 전체 폐기', when: v => v.type === '토큰 정책' && v.refresh === '사용', section: 'Refresh 토큰'},
    {key: 'idpIssuer', label: 'IdP issuer', kind: 'text', required: true, when: v => v.type === '업무 IdP', placeholder: 'https://login.corp.example', pattern: /^https:\/\/[^\s/$.?#].[^\s]*$/, patternMessage: 'https:// 로 시작하는 issuer를 입력하세요(OIDC Discovery로 엔드포인트·JWKS를 읽습니다).', section: '업무 IdP'},
    {key: 'idpClientId', label: 'IdP Client ID', kind: 'text', required: true, maxLength: 128, when: v => v.type === '업무 IdP', section: '업무 IdP', hint: 'JAG가 IdP에 등록된 Client ID입니다.'},
    {key: 'idpSecret', label: 'IdP Client Secret', kind: 'secret', required: true, when: v => v.type === '업무 IdP', section: '업무 IdP', hint: '암호화 저장되고 다시 표시되지 않습니다. 바꿀 때만 입력합니다.'},
    {key: 'idpScopes', label: '요청 Scope', kind: 'text', required: true, initial: 'openid', maxLength: 200, when: v => v.type === '업무 IdP', pattern: /^openid( [A-Za-z0-9_.:-]+)*$/, patternMessage: 'openid로 시작하고 공백으로 구분합니다.', section: '업무 IdP'},
    {key: 'idpClaim', label: '사용자 식별 클레임', kind: 'select', required: true, codeGroup: 'IDP_CLAIM', initial: 'sub', when: v => v.type === '업무 IdP', section: '업무 IdP', hint: '토큰의 sub(업무 사용자)로 넣을 IdP 클레임입니다. 거래 로그에는 이 값의 보호 표기만 남습니다.'}
  ],
  actions: [
    {id: 'jwks', label: 'JWKS 확인', group: '점검', reason: false, help: '외부에 공개되는 서명 공개키(JWKS) 목록을 확인합니다.', effect: '현재 공개 중인 kid·알고리즘·만료일을 보여 줍니다.', appliesTo: r => r[2] === '인증 서버'},
    {id: 'token-test', label: '토큰 정책 시험', group: '점검', reason: false, help: '이 정책으로 발급될 토큰의 내용을 모의로 확인합니다(실제 발급 없음).', effect: '발급될 클레임·만료 시각을 보여 줍니다.', appliesTo: r => r[2] === '토큰 정책', fields: [{key: 'client', label: '시험 Client', kind: 'select', required: true, options: l => ids(l, 'clients')}]},
    {id: 'idp-test', label: 'IdP 연결 시험', group: '점검', reason: false, help: 'issuer의 OIDC Discovery·JWKS를 읽고 TLS·서명 알고리즘을 확인합니다. 사용자 로그인은 하지 않습니다.', effect: '읽은 엔드포인트·kid·알고리즘과 문제점을 보여 줍니다.', appliesTo: r => r[2] === '업무 IdP'}
  ]
};

/** 수준 변경을 허용하는 최대 DEBUG 시간(지나면 각 노드가 스스로 이전 수준으로 돌아간다, core-engine §8.17). */
const debugWindowMs = 24 * 3600_000;
/** 파일 로그 대상 후보: 구분에 맞는 등록 대상만(서버 목록). */
const logTargets = (l: Lists, v: Values) =>
  v.kind === 'Adapter'
    ? ids(l, 'adapters')
    : v.kind === '처리 단계 거래'
      ? ids(l, 'jobs')
      : v.kind === '인스턴스'
        ? ids(l, 'instances')
        : v.kind === '환경 공통'
          ? ['JAG-GATEWAY']
          : [];

const fileLogs: ScreenSpec = {
  editable: true,
  description: 'Adapter·처리 단계 거래·인스턴스별 파일 로그 수준을 바꿉니다. 저장하면 재기동 없이 모든 인스턴스에 바로 반영됩니다(보안 즉시 반영 경로).',
  form: [
    {key: 'kind', label: '대상 구분', kind: 'select', required: true, column: 1, fixedOnEdit: true, codeGroup: 'LOG_TARGET_KIND', hint: 'Adapter를 고르면 그 Adapter의 수신·송신 통신 설정 단계를, 처리 단계 거래(파일·DB·Polling)를 고르면 선점·청크·파일 단계를 진단 수준으로 기록합니다.'},
    {key: 'id', label: '대상 ID', kind: 'select', required: true, column: 0, fixedOnEdit: true, options: logTargets, hint: '구분을 먼저 고르면 해당 등록 대상만 보입니다.'},
    {key: 'level', label: '설정 레벨', kind: 'select', required: true, column: 2, codeGroup: 'LOG_LEVEL', initial: 'INFO'},
    {
      key: 'until',
      label: 'DEBUG 종료 시각',
      kind: 'datetime',
      when: v => ['DEBUG', 'TRACE'].includes(v.level),
      hint: '선택. 지나면 각 인스턴스가 이전 수준으로 스스로 돌아갑니다(최대 24시간).',
      check: v => {
        if (!v.until) return '';
        const left = Date.parse(v.until) - Date.now();
        return left > 0 && left <= debugWindowMs ? '' : '종료 시각은 지금부터 24시간 이내로 고르세요.';
      },
      section: '진단'
    },
    {key: 'bodyKb', label: '전문 기록 상한', kind: 'number', unit: 'KB', min: 0, max: 64, initial: '4', when: v => ['DEBUG', 'TRACE'].includes(v.level), hint: '0이면 Header·Body를 남기지 않습니다. 비밀번호·토큰·키·인증정보는 어떤 수준에서도 기록하지 않습니다.', section: '진단'},
    // 파일 보존·정리(FL04 · C86): 인스턴스마다 자기 로그 폴더를 정리하므로 환경 공통 한 곳에서만 정한다.
    {key: 'retentionDays', label: '파일 보존 기간', kind: 'number', unit: '일', required: true, min: 1, max: 365, initial: '30', when: v => v.kind === '환경 공통', hint: '이 기간이 지난 로그 파일(압축본 포함)을 정리 시간에 지웁니다. 현재 쓰는 파일은 지우지 않습니다.', section: '보존 · 정리'},
    {key: 'totalGb', label: '총 용량 상한', kind: 'number', unit: 'GB', required: true, min: 1, max: 1000, initial: '20', when: v => v.kind === '환경 공통', hint: '인스턴스별 로그 폴더 합계입니다. 넘으면 보존 기간 안이라도 오래된 파일부터 지웁니다(디스크 보호).', section: '보존 · 정리'},
    {key: 'compress', label: '지난 파일 압축', kind: 'select', required: true, codeGroup: 'USE_YN', initial: '사용', when: v => v.kind === '환경 공통', hint: '날짜가 바뀐 파일을 .gz로 압축합니다.', section: '보존 · 정리'},
    {
      key: 'cleanupTime',
      label: '정리 시간 (KST)',
      kind: 'text',
      required: true,
      maxLength: 5,
      initial: '03:00',
      placeholder: '03:00',
      when: v => v.kind === '환경 공통',
      check: v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v.cleanupTime || '') ? '' : 'HH:mm 형식(예: 03:00)으로 입력하세요.'),
      hint: '인스턴스마다 하루 1회 자기 로그 폴더를 정리합니다(일자 회전·자정과 별개).',
      section: '보존 · 정리'
    }
  ],
  actions: [
    {
      id: 'revert',
      label: '즉시 복귀',
      group: '조치',
      reason: false,
      appliesTo: r => r[1] !== '환경 공통',
      help: '이 대상의 직접 지정을 없애고 상위 수준(환경 공통·Adapter)을 다시 따르게 합니다.',
      effect: '모든 인스턴스가 상속 수준으로 바로 돌아갑니다.'
    }
  ]
};

/** 인증서·키 파일이 아니라 접속 계정·비밀 값을 보관하는 용도(ID 유형 SEC). SSH 키만 키 파일을 함께 받는다. */
const secretUsages = ['DB 접속 계정', 'SSH 키', '파일 서버 계정', 'SMTP 계정', '서명 비밀'];
const isSecret = (v: Values) => secretUsages.includes(v.usage);
const keyFile = (v: Values) => !isSecret(v) || v.usage === 'SSH 키';

const keys: ScreenSpec = {
  editable: true,
  description: '토큰 서명 키·TLS 인증서와 업무 DB·파일 서버·메일 접속 비밀을 등록합니다. 개인키·비밀번호 원문은 저장 후 다시 볼 수 없습니다.',
  form: [
    {key: 'id', label: '키 ID', kind: 'id', column: 0, typeCode: v => (!v.usage ? '' : isSecret(v) ? 'SEC' : v.usage === 'JWT 서명' ? 'KEY' : 'CRT')},
    nameField('인증서 이름'),
    {key: 'usage', label: '용도', kind: 'select', required: true, column: 2, fixedOnEdit: true, codeGroup: 'KEY_USAGE'},
    {key: 'algorithm', label: '알고리즘', kind: 'select', required: true, column: 3, codeGroup: 'KEY_ALGORITHM', when: keyFile},
    {key: 'privateKey', label: '개인키', kind: 'readonly', initial: '받지 않음 · 공개 인증서만 등록', when: v => ['호출자 신뢰 CA', '호출자 인증서', '대상 신뢰 CA'].includes(v.usage)},
    {key: 'file', label: '인증서·키 파일', kind: 'file', required: true, when: keyFile, hint: 'PEM 또는 PKCS#12(.p12). SSH 키는 OpenSSH 개인키. 개인키 원문은 암호화 저장되고 화면에 다시 표시되지 않습니다.'},
    {key: 'passphrase', label: '파일 비밀번호', kind: 'secret', when: keyFile, hint: 'PKCS#12·암호화된 SSH 키만 입력합니다. 저장하지 않습니다.'},
    {key: 'login', label: '접속 계정', kind: 'text', required: true, maxLength: 128, when: v => ['DB 접속 계정', '파일 서버 계정', 'SMTP 계정', 'SSH 키'].includes(v.usage), section: '비밀'},
    {key: 'secretValue', label: '비밀번호·비밀 값', kind: 'secret', required: true, when: v => isSecret(v) && v.usage !== 'SSH 키', hint: '암호화 저장하고 다시 표시하지 않습니다. 교체는 [키 교체]로 합니다.', section: '비밀'},
    {key: 'smtpHost', label: 'SMTP 서버', kind: 'text', required: true, maxLength: 253, when: v => v.usage === 'SMTP 계정', placeholder: 'smtp.corp.local', section: '비밀'},
    {key: 'smtpPort', label: 'SMTP 포트', kind: 'number', required: true, min: 1, max: 65535, initial: '587', when: v => v.usage === 'SMTP 계정', hint: 'STARTTLS(587) 또는 TLS(465)만 씁니다. 평문 25는 거절합니다.', check: v => (v.smtpPort === '25' ? '평문 SMTP(25)는 쓸 수 없습니다. 587 또는 465를 쓰세요.' : ''), section: '비밀'},
    {key: 'expires', label: '만료일', kind: 'readonly', column: 4, when: keyFile, hint: '파일에서 자동으로 읽습니다.'},
    {key: 'rotateBy', label: '교체 기한', kind: 'date', column: 4, when: isSecret, hint: '이 날짜가 다가오면 [알림 설정 관리]의 만료 임박 알림이 갑니다.'}
  ],
  actions: [
    {id: 'verify', label: '검증', group: '점검', reason: false, help: '인증서 체인·만료·키 쌍 일치를 확인합니다.', effect: '검증 결과와 남은 유효 기간을 보여 줍니다.'},
    {id: 'jwks', label: 'JWKS 확인', group: '점검', reason: false, help: '이 서명 키가 공개 JWKS에 어떻게 노출되는지 확인합니다.', effect: 'kid·알고리즘·공개 여부를 보여 줍니다.', appliesTo: r => r[2] === 'JWT 서명'},
    {
      id: 'rotate',
      label: '키 교체',
      group: '교체·폐기',
      reauth: true,
      blockedBy: r => (state(r) === '폐기' ? '폐기된 키는 교체할 수 없습니다. 새 키로 등록하세요.' : ''),
      help: '만료 전 새 인증서·키로 바꿉니다. 전환 시각까지 기존 키도 함께 검증에 사용됩니다.',
      effect: '새 키를 등록하고 전환 시각에 서명 키를 바꿉니다.',
      fields: [
        {key: 'file', label: '새 인증서·키 파일', kind: 'file', required: true},
        {key: 'switchAt', label: '전환 시각', kind: 'datetime', required: true, hint: '토큰 최대 유효 시간 이상 겹치게 둡니다.'}
      ]
    },
    {id: 'revoke', label: '폐기', group: '교체·폐기', danger: true, reauth: true, help: '유출·만료된 키를 폐기합니다. 참조 중인 Adapter·정책이 있으면 폐기할 수 없습니다.', effect: '키를 사용할 수 없게 하고 공개 JWKS에서 제거합니다.', blockedBy: r =>
        state(r) === '폐기'
          ? '이미 폐기된 키입니다.'
          : r[2] === 'JWT 서명' && state(r) === '유효'
            ? '토큰 서명에 사용 중인 키입니다. 먼저 [키 교체]로 새 키로 바꾼 뒤 폐기하세요.'
            : ''
    }
  ]
};

const tokens: ScreenSpec = {
  actions: [
    {id: 'revoke-family', label: 'Family 폐기', group: '폐기', danger: true, reauth: true, appliesTo: r => r[2] === 'Refresh', help: '이 Refresh 토큰과 같은 로그인에서 회전된 Refresh·Access 토큰을 모두 폐기합니다. 재사용이 감지되면 서버가 자동으로 같은 조치를 합니다.', effect: '해당 Family의 모든 토큰을 즉시 무효화합니다. 사용자는 다시 로그인해야 합니다.', blockedBy: r => (state(r) !== '유효' ? '이미 만료·폐기된 토큰입니다.' : '')},
    {id: 'revoke', label: '토큰 폐기', group: '폐기', danger: true, help: '유출이 의심되는 토큰 1건을 즉시 무효화합니다.', effect: '모든 인스턴스에서 이 토큰으로의 호출을 즉시 거부합니다.', blockedBy: r => (state(r) !== '유효' ? '이미 만료·폐기된 토큰입니다.' : '')},
    {id: 'revoke-client', label: 'Client 일괄 폐기', group: '폐기', danger: true, reauth: true, help: '이 토큰을 발급받은 Client의 유효 토큰을 모두 폐기합니다.', effect: '해당 Client의 모든 유효 토큰을 폐기합니다. Client는 새 토큰을 다시 발급받아야 합니다.'},
    {id: 'verify', label: '검증 시험', group: '점검', reason: false, help: '토큰 원문을 붙여 넣어 서명·만료·Scope를 확인합니다. 입력값은 저장하지 않습니다.', effect: '검증 결과를 보여 줍니다.', fields: [{key: 'token', label: '토큰 원문', kind: 'secret', required: true}, {key: 'issuer', label: '대상 issuer', kind: 'select', required: true, options: l => ids(l, 'auth-policies').filter(x => x.startsWith('ATH-'))}]}
  ]
};

/* ── 거래 정책 · 운영 ─────────────────────────────────────────── */

const communication: ScreenSpec = {
  approval: true,
  editable: true,
  description: '처리·Health·비동기 정책을 등록합니다.',
  form: [
    {key: 'id', label: '정책 ID', kind: 'id', column: 0, typeCode: v => ({타임아웃: 'TMO', Health: 'HLC', 비동기: 'ASY'})[v.type as '타임아웃'] || ''},
    nameField('정책 이름'),
    {key: 'type', label: '유형', kind: 'select', required: true, column: 2, fixedOnEdit: true, codeGroup: 'COMM_POLICY_TYPE', hint: '고르면 ID 앞 세 글자가 정해집니다(타임아웃=TMO, Health=HLC, 비동기=ASY).'},
    useField,
    {key: 'timeout', label: '응답 제한 시간', kind: 'number', unit: '초', required: true, min: 1, max: 300, initial: '30', when: v => v.type === '타임아웃', section: '처리'},
    {key: 'retry', label: '재시도 횟수', kind: 'number', unit: '회', required: true, min: 0, max: 2, initial: '0', when: v => v.type !== 'Health', section: '처리', hint: '송신 결과를 알 수 없는 거래는 재시도하지 않습니다(중복 처리 방지).'},
    {key: 'backoff', label: '재시도 간격', kind: 'number', unit: 'ms', required: true, min: 100, max: 60000, initial: '1000', when: v => v.type !== 'Health' && Number(v.retry) > 0, section: '처리'},
    {key: 'interval', label: '검사 주기', kind: 'number', unit: '초', required: true, min: 1, max: 300, initial: '5', when: v => v.type === 'Health', section: 'Health'},
    {key: 'failures', label: '장애 판정 연속 실패', kind: 'number', unit: '회', required: true, min: 1, max: 10, initial: '3', when: v => v.type === 'Health', section: 'Health'},
    {key: 'queue', label: '대기열 상한', kind: 'number', unit: '건', required: true, min: 1, max: 100000, initial: '1000', when: v => v.type === '비동기', section: '비동기 접수'},
    {key: 'concurrency', label: '동시 작업', kind: 'number', unit: '건', required: true, min: 1, max: 256, initial: '16', when: v => v.type === '비동기', section: '비동기 접수'},
    {key: 'body', label: 'Body 상한', kind: 'number', unit: 'KB', required: true, min: 1, max: 1024, initial: '1024', when: v => v.type === '비동기', section: '비동기 접수'},
    {key: 'jobTtl', label: '작업 유효 시간', kind: 'number', unit: 'ms', required: true, min: 1000, initial: '600000', when: v => v.type === '비동기', section: '비동기 접수'},
    {key: 'polling', label: '결과 조회(Polling) 허용', kind: 'select', required: true, codeGroup: 'USE_YN', initial: '사용', when: v => v.type === '비동기', section: '결과 전달'},
    {key: 'callbackAdapter', label: 'Callback 통신 설정', kind: 'select', options: l => channels(l, '송신', ['HTTP/HTTPS']), when: v => v.type === '비동기', section: '결과 전달', hint: 'Callback으로 결과를 보낼 때만 HTTP Client 설정(Adapter ID · 설정명)을 고릅니다.'},
    {key: 'callbackUri', label: 'Callback URI', kind: 'text', maxLength: 2048, placeholder: '/callbacks/orders', when: v => v.type === '비동기' && !!v.callbackAdapter, required: true, pattern: /^\/[^\s]*$/, patternMessage: '/ 로 시작하는 경로를 입력하세요.', section: '결과 전달'},
    {key: 'resultTtl', label: '결과 보존 기간', kind: 'number', unit: 'ms', required: true, min: 60000, initial: '86400000', when: v => v.type === '비동기', section: '결과 전달'},
    {key: 'idempotency', label: '멱등 키', kind: 'select', required: true, codeGroup: 'IDEMPOTENCY_KEY', initial: 'X-Request-ID', when: v => v.type === '비동기', section: '결과 전달'}
  ],
  actions: [
    {id: 'callback-test', label: 'Callback 시험', group: '점검', reason: false, help: '샘플 결과를 Callback 대상에 모의 전송해 연결·인증·응답을 확인합니다(실제 업무 데이터 없음).', effect: '전송 결과와 응답 시간을 보여 줍니다.', appliesTo: r => r[2] === '비동기'},
    {id: 'validate', label: '정책 검증', group: '점검', reason: false, help: '이 정책을 참조하는 거래와 함께 상한·시간 조건이 맞는지 확인합니다.', effect: '검증 결과와 영향 거래를 보여 줍니다.'}
  ]
};

/** 처리 단계 거래 이벤트(공통 코드 ALERT_EVENT 표시 이름). 대상 후보가 처리 단계 거래 목록으로 바뀐다. */
const jobEvents = ['TCP Polling 실패', '파일·CHK 미도착', '파일 전송 실패', 'DB 조회·반영 실패', '레코드 오류 집계', 'TGT 성공 후 SRC 갱신 실패', '스케줄 실행 누락', '실행 시간 초과', '선행 거래 지연', '결과 불명'];

const notifications: ScreenSpec = {
  approval: true,
  editable: true,
  description: '장애·임계치 사건이 생기면 어느 수신 그룹에 알릴지 정합니다.',
  form: [
    {key: 'id', label: '규칙 ID', kind: 'id', column: 0, typeCode: () => 'ALT'},
    nameField('규칙 이름'),
    {key: 'event', label: '이벤트', kind: 'select', required: true, column: 2, codeGroup: 'ALERT_EVENT'},
    {key: 'group', label: '수신 그룹', kind: 'select', required: true, column: 3, options: l => distinct(l, 'notification-recipients', 1), hint: '전달 채널은 수신 그룹에 등록된 채널을 씁니다.'},
    {
      key: 'target',
      label: '대상',
      kind: 'select',
      required: true,
      options: (l, v) => (jobEvents.includes(v.event) ? ['전체 서버군', ...ids(l, 'jobs')] : ['전체 서버군', ...channels(l, '송신'), ...ids(l, 'apis')]),
     
      initial: '전체 서버군',
      hint: '특정 송신 통신 설정(Adapter ID · 설정명)·거래만 감시하려면 고르세요. 실행 이벤트(처리 단계 실행 분류)는 처리 단계 거래를 고릅니다.'
    },
    {key: 'severity', label: '심각도', kind: 'select', required: true, codeGroup: 'ALERT_SEVERITY', initial: '주의', hint: '수신 화면·메일 제목의 표시 등급입니다.'},
    useField,
    {key: 'threshold', label: '임계치', kind: 'number', required: true, min: 1, initial: '3', when: v => ['Health 연속 실패', '인증 실패 임계치', '응답 지연', '오류율 초과', '레코드 오류 집계', '실행 시간 초과', 'DB 저장 용량 임계'].includes(v.event), hint: '응답 지연은 ms, 오류율·DB 저장 용량은 %, 실행 시간 초과는 분, 그 외는 건수·횟수', section: '조건'},
    {key: 'aggregate', label: '묶어 보내기', kind: 'number', unit: '분', min: 1, max: 60, when: v => jobEvents.includes(v.event), hint: '이 시간 동안 같은 거래의 사건을 한 통으로 묶습니다(레코드 오류가 많아도 알림이 쏟아지지 않음). 비우면 바로 보냅니다.', section: '조건'},
    {key: 'period', label: '측정 기간', kind: 'number', unit: '분', required: true, min: 1, max: 60, initial: '5', when: v => ['인증 실패 임계치', '응답 지연', '오류율 초과'].includes(v.event), section: '조건'},
    {key: 'cycle', label: '발송 주기', kind: 'number', unit: '초', required: true, min: 1, max: 3600, initial: '60', section: '발송', hint: '사건이 계속될 때 다시 알리는 간격입니다.'},
    {key: 'suppress', label: '중복 억제', kind: 'number', unit: '분', required: true, min: 1, max: 1440, initial: '30', section: '발송', hint: '같은 사건은 이 시간 안에 다시 보내지 않습니다.'},
    {key: 'recovery', label: '복구 알림', kind: 'select', required: true, codeGroup: 'USE_YN', initial: '사용', section: '발송'}
  ],
  actions: [
    {id: 'condition-test', label: '조건 시험', group: '점검', reason: false, help: '샘플 관측값으로 이 규칙이 발송 조건에 해당하는지 확인합니다(실제 발송 없음).', effect: '조건 충족 여부를 보여 줍니다.', fields: [{key: 'sample', label: '샘플 관측값', kind: 'number', required: true, initial: '5'}]},
    {id: 'send-test', label: '시험 발송', group: '점검', reason: false, help: '수신 그룹 채널로 시험 메시지를 보냅니다(업무 데이터 없음).', effect: '채널별 발송 결과를 보여 줍니다.'},
    {id: 'resend', label: '최근 실패 재발송', group: '점검', help: '최근 발송에 실패한 알림을 다시 보냅니다.', effect: '실패 건을 1회 재발송합니다.'}
  ]
};

const recipients: ScreenSpec = {
  approval: true,
  editable: true,
  description: '알림 수신 그룹과 전달 채널을 등록합니다. Webhook 주소는 다시 표시되지 않습니다.',
  form: [
    {key: 'id', label: '그룹 ID', kind: 'id', column: 0},
    nameField('그룹 이름'),
    {key: 'owner', label: '담당 부서', kind: 'text', required: true, maxLength: 80, column: 2, placeholder: 'IT운영팀', hint: '알림을 받아 조치할 책임 부서입니다.'},
    {
      key: 'members',
      label: '수신자',
      kind: 'multi',
      required: true,
      column: 3,
      options: l => (l['admin-accounts'] || []).filter(a => a[3] === '사용').map(a => a[1]),
      hint: '[관리자 계정 관리]의 계정입니다. 관리자 화면 알림(종 모양)으로 받고, Email 채널이면 계정 메일로도 받습니다.'
    },
    useField,
    {key: 'channels', label: '전달 채널', kind: 'multi', required: true, codeGroup: 'ALERT_CHANNEL', column: 4, section: '채널', hint: "'관리자 화면'은 수신자 본인 화면의 알림입니다. Slack·Mattermost·Webhook은 그룹 공용 채널로 보냅니다."},
    {key: 'slack', label: 'Slack Webhook URL', kind: 'secret', when: v => (v.channels || '').includes('Slack'), placeholder: 'https://hooks.slack.com/services/…', hint: '수정 시 비워 두면 기존 값을 유지합니다.', section: '채널'},
    {key: 'mattermost', label: 'Mattermost Webhook URL', kind: 'secret', when: v => (v.channels || '').includes('Mattermost'), placeholder: 'https://mattermost.corp.local/hooks/…', hint: '수정 시 비워 두면 기존 값을 유지합니다.', section: '채널'},
    {key: 'emails', label: '수신 메일 주소', kind: 'textarea', required: true, maxLength: 2000, when: v => (v.channels || '').includes('Email'), placeholder: 'ops@corp.local\nbatch@corp.local', hint: '한 줄에 하나씩, 최대 20개. 메일은 공통 발송 실행기로 보내며 실패해도 거래를 막지 않습니다.', section: '채널'},
    {key: 'smtpKey', label: 'SMTP 계정', kind: 'select', required: true, when: v => (v.channels || '').includes('Email'), options: l => secretsOf(l, 'SMTP 계정'), hint: '[키·인증서 관리]에 등록한 SMTP 계정 비밀(SEC)을 고릅니다. 서버 주소·포트·TLS는 그 비밀에 함께 저장됩니다.', section: '채널'},
    {key: 'webhook', label: 'Webhook URL', kind: 'secret', when: v => (v.channels || '').includes('Webhook'), placeholder: 'https://hooks.partner.local/jag', hint: 'https 주소만 허용합니다. 수정 시 비워 두면 기존 값을 유지합니다.', section: '채널'},
    {key: 'webhookSign', label: '본문 서명(HMAC-SHA256)', kind: 'select', required: true, codeGroup: 'USE_YN', initial: '사용', when: v => (v.channels || '').includes('Webhook'), hint: '받는 쪽이 X-JAG-Signature 헤더로 위조를 확인합니다.', section: '채널'},
    {key: 'webhookKey', label: '서명 비밀', kind: 'select', required: true, when: v => (v.channels || '').includes('Webhook') && v.webhookSign === '사용', options: l => secretsOf(l, '서명 비밀'), hint: '[키·인증서 관리]의 비밀(SEC) 중 용도가 서명 비밀인 항목입니다.', section: '채널'}
  ],
  actions: [
    {id: 'send-test', label: '시험 발송', group: '점검', reason: false, help: '이 그룹의 채널로 시험 메시지를 보냅니다(업무 데이터 없음).', effect: '채널별 전송 결과를 보여 줍니다.'},
    {
      id: 'retire',
      label: '폐기',
      group: '폐기',
      danger: true,
      help: '더 이상 쓰지 않는 수신 그룹을 폐기합니다. 발송 규칙이 참조 중이면 폐기할 수 없습니다.',
      effect: '그룹과 등록된 Webhook을 폐기합니다. 되돌릴 수 없습니다.',
      blockedBy: r => (r[4] === '사용' ? '사용 중인 그룹입니다. 먼저 [수정]에서 사용 여부를 미사용으로 바꾸고, 참조하는 발송 규칙을 정리하세요.' : '')
    }
  ]
};

const serviceControls: ScreenSpec = {
  editable: false,
  description: '점검·장애 시 특정 Adapter·거래의 호출을 일시적으로 막고, 정해진 응답을 돌려줍니다.',
  createVariants: [
    {label: '점검 등록', title: '점검 등록', preset: {type: '점검 제한'}},
    {label: '긴급 차단', title: '긴급 차단', preset: {type: '긴급 차단'}, danger: true}
  ],
  form: [
    {key: 'type', label: '통제 유형', kind: 'readonly', column: 2},
    {key: 'target', label: '대상', kind: 'select', required: true, options: l => [...channels(l, '송신'), ...ids(l, 'apis')], hint: '송신 통신 설정(Adapter ID · 설정명)을 고르면 그 설정으로 가는 모든 거래가, 거래를 고르면 그 거래만 막힙니다.'},
    {key: 'start', label: '시작일시', kind: 'datetime', required: true, when: v => v.type === '점검 제한'},
    {key: 'end', label: '종료 일시', kind: 'datetime', required: true, when: v => v.type === '점검 제한'},
    {key: 'zone', label: '시간대', kind: 'select', required: true, codeGroup: 'TIME_ZONE', initial: 'Asia/Seoul', when: v => v.type === '점검 제한'},
    {key: 'response', label: '응답 방식', kind: 'select', required: true, codeGroup: 'CONTROL_RESPONSE', initial: '기본 응답 (503 점검 중)'},
    {key: 'status', label: 'HTTP 코드', kind: 'number', required: true, min: 400, max: 599, initial: '503', when: v => v.response === '직접 설정'},
    {key: 'message', label: '응답 메시지', kind: 'text', required: true, maxLength: 200, when: v => v.response === '직접 설정', placeholder: '시스템 점검 중입니다(02:00~04:00).'},
    {key: 'reason', label: '사유', kind: 'textarea', required: true, maxLength: 500, placeholder: '정기 점검(CHG-20261218-02) · 장애 확산 방지'},
    {key: 'confirm', label: '저장 즉시 모든 인스턴스에 적용됨을 확인했습니다', kind: 'check', required: true, when: v => v.type === '긴급 차단'}
  ],
  actions: [
    {id: 'release', label: '해제·복구', group: '통제', help: '진행 중인 차단·점검을 끝내고 정상 호출을 다시 받습니다.', effect: '모든 인스턴스에서 통제를 해제합니다.', blockedBy: r => (!['진행 중', '적용 중'].includes(state(r)) ? '진행 중인 통제만 해제할 수 있습니다.' : '')},
    {id: 'reschedule', label: '예약 변경', group: '예약', help: '예약된 점검의 시작·종료 시각을 바꿉니다.', effect: '새 시각으로 예약을 바꿉니다.', blockedBy: r => (state(r) !== '예약' ? '예약 상태에서만 바꿀 수 있습니다.' : ''), fields: [{key: 'start', label: '새 시작일시', kind: 'datetime', required: true}, {key: 'end', label: '새 종료 일시', kind: 'datetime', required: true}]},
    {id: 'cancel', label: '예약 취소', group: '예약', danger: true, help: '예약된 점검을 취소합니다.', effect: '예약을 취소하며 호출은 계속 정상 처리됩니다.', blockedBy: r => (state(r) !== '예약' ? '예약 상태에서만 취소할 수 있습니다.' : '')}
  ]
};

/* ── 거래 로그 · 승인·적용 ──────────────────────────────────── */

const outcome = (r: Row) => String(r[6] || '');
const transactions: ScreenSpec = {
  actions: [
    {id: 'reveal', label: '민감 Header·Body 조회', group: '조회', reauth: true, help: '마스킹된 개인정보·인증값의 원문을 업무 목적에 한해 일시 조회합니다.', effect: '원문을 이 화면에만 일시 표시하며 조회 사유는 감사 이력에 남습니다.', fields: [{key: 'purpose', label: '조회 목적', kind: 'select', required: true, codeGroup: 'REVEAL_PURPOSE'}]},
    {id: 'confirm-unknown', label: '결과 미확인 확인', group: '결과 확정', help: '대상 시스템에서 처리 여부를 확인한 결과를 기록합니다. 근거 없이 성공·실패로 바꾸지 않습니다.', effect: '확인 결과와 근거를 거래에 기록합니다(원 거래 상태는 보존).', appliesTo: r => /결과 불명|결과 미확인/.test(outcome(r)), fields: [{key: 'result', label: '대상 시스템 확인 결과', kind: 'select', required: true, codeGroup: 'UNKNOWN_CONFIRM'}, {key: 'evidence', label: '확인 근거', kind: 'text', required: true, maxLength: 200, placeholder: '주문 시스템 담당 김OO 확인 · 주문번호 2026121300123'}]},
    {id: 'reprocess', label: '재처리 요청', group: '결과 확정', help: '대상 시스템이 처리하지 않았음이 확인된 거래만 같은 거래 ID로 재처리를 요청합니다. 승인 후 실행됩니다.', effect: '재처리 신청을 만들고 승인 관리로 보냅니다.', appliesTo: r => /결과 불명|결과 미확인|실패/.test(outcome(r)), fields: [{key: 'checked', label: '대상 시스템 미처리를 확인했습니다', kind: 'check', required: true}]},
    {id: 'resend-callback', label: 'Callback 재전송', group: '결과 확정', help: '업무는 완료됐지만 결과 통보에 실패한 거래의 Callback을 다시 보냅니다. 같은 전달 ID를 사용해 중복 수신을 막습니다.', effect: 'Callback을 1회 재전송합니다.', appliesTo: r => /전달 실패/.test(outcome(r))},
    {id: 'cancel', label: '취소 요청', group: '결과 확정', danger: true, help: '아직 처리 중인 비동기 거래의 취소를 요청합니다.', effect: '대상 시스템에 취소를 요청합니다.', blockedBy: () => '처리 중인 비동기 거래만 취소할 수 있습니다(이 거래는 이미 종료).'}
  ]
};

const transfer: ScreenSpec = {
  editable: false,
  description: '환경 사이(개발 → 검증 → 운영)로 설정을 옮깁니다. 비밀값은 패키지에 포함되지 않습니다.',
  createVariants: [
    {label: '내보내기', title: '설정 내보내기', preset: {direction: '내보내기'}},
    {label: '가져오기', title: '설정 가져오기', preset: {direction: '가져오기'}}
  ],
  form: [
    {key: 'direction', label: '작업', kind: 'readonly'},
    {key: 'from', label: '원본 환경', kind: 'select', required: true, codeGroup: 'ENV', initial: '개발', when: v => v.direction === '내보내기'},
    {key: 'to', label: '대상 환경', kind: 'select', required: true, codeGroup: 'ENV', initial: '검증'},
    {key: 'menus', label: '대상 메뉴', kind: 'multi', required: true, when: v => v.direction === '내보내기', codeGroup: 'TRANSFER_SCOPE'},
    {key: 'refs', label: '참조 설정 포함', kind: 'select', required: true, codeGroup: 'TRANSFER_REFS', initial: '포함', when: v => v.direction === '내보내기', hint: '선택한 설정이 참조하는 정책·Adapter를 함께 넣습니다.'},
    {key: 'file', label: '패키지 파일', kind: 'file', required: true, when: v => v.direction === '가져오기', hint: '내보내기로 만든 .jagpkg 파일'},
    {key: 'conflict', label: '충돌 처리', kind: 'select', required: true, codeGroup: 'TRANSFER_CONFLICT', initial: '충돌 시 중단', when: v => v.direction === '가져오기', hint: '기존 운영 설정을 덮어쓰지 않습니다.'},
    {key: 'secretCheck', label: '비밀값(Secret·개인키)은 포함되지 않으며 대상 환경에서 다시 등록해야 함을 확인했습니다', kind: 'check', required: true}
  ],
  actions: [
    {id: 'revalidate', label: '다시 검증', group: '검증', reason: false, help: '대상 환경의 현재 설정과 참조·버전 충돌을 다시 확인합니다.', effect: '검증 결과를 갱신합니다.'},
    {id: 'diff', label: '충돌 비교', group: '검증', reason: false, help: '패키지와 대상 환경 설정의 차이를 항목별로 보여 줍니다.', effect: '추가·변경·충돌 건수를 보여 줍니다.'},
    {id: 'stage', label: '변경 후보 저장', group: '반영', help: '검증된 패키지를 대상 환경의 변경 후보로 등록합니다. 승인·적용 후 반영됩니다.', effect: '변경 후보를 만들고 승인 관리로 보냅니다.', blockedBy: r => (state(r) !== '검증 완료' ? '검증 완료된 패키지만 후보로 저장할 수 있습니다.' : '')}
  ]
};

/**
 * 실행 역할(U29 · jag.node.roles): 같은 WAR을 게이트웨이·관리 겸용, 게이트웨이 전용, 관리 전용 중 하나로 기동한다.
 * 역할은 기동 설정이며 화면에서 바꾸지 않는다(잘못된 전환으로 업무 수신이나 관리 접속이 끊기는 것을 막기 위함).
 */
const adminOnly = (r: Row) => r[6] === '관리 전용';
/* ── 인스턴스 관리(A.15 INS-06~09): 메모리 설정 사본의 정합성 확인·재적재와 운영 조치 ── */
const instances: ScreenSpec = {
  actions: [
    // 이 인스턴스 설정 맞추기(04 U88 A): 버전이 다르면 재적재, 승인된 변경은 적용 대기에서 전체 적용, 실패한 회차는 적용 이력에서 재적용.
    // 인스턴스 하나에만 새 버전을 올리는 길은 두지 않는다(04 U86).
    {
      id: 'resync',
      label: '재적재',
      group: '이 인스턴스 설정 맞추기',
      help: '이 인스턴스만 현재 운영 설정(DB 기준 활성 버전)을 다시 읽어 메모리 설정을 교체합니다. 재시작하지 않으며 다른 인스턴스·승인 대기 변경에는 영향이 없습니다.',
      effect: '이 인스턴스의 설정을 운영 기준 버전으로 맞추고, 처리 중 거래는 기존 설정으로 끝냅니다.',
      blockedBy: r =>
        adminOnly(r)
          ? '관리 전용 인스턴스는 거래 실행 설정을 메모리에 올리지 않습니다(관리 화면은 DB 운영 기준을 직접 읽음).'
          : r[2] === '장애'
          ? '장애 상태에서는 재적재할 수 없습니다. 복구 후 다시 시도하세요.'
          : r[4] === '일치'
          ? `이미 운영 설정(버전 ${r[3]})과 일치합니다.`
          : ''
    },
    {
      id: 'go-apply-pending',
      label: '적용 대기 보기',
      group: '이 인스턴스 설정 맞추기',
      reason: false,
      help: '승인된 변경을 운영에 반영합니다. 적용은 이 인스턴스를 포함한 모든 게이트웨이 인스턴스에 함께 합니다(인스턴스 하나만 새 버전으로 올리지 않음).',
      effect: '설정 적용 관리 › 적용 대기로 이동합니다.',
      route: () => 'sync-management'
    },
    {
      id: 'go-apply-history',
      label: '적용 이력 보기',
      group: '이 인스턴스 설정 맞추기',
      reason: false,
      help: '이 인스턴스가 쓰는 설정 버전의 적용 결과를 봅니다. 실패한 인스턴스만 다시 적용하거나 이전 버전으로 되돌리는 일은 적용 이력 상세에서 합니다.',
      effect: '설정 적용 관리 › 적용 이력으로 이동합니다(설정 버전 조건).',
      route: r => ({route: 'deployment-history', conditions: [{label: '설정 버전', value: r[3]}]})
    },
    {
      id: 'drain',
      label: 'Drain',
      group: '운영 상태',
      danger: true,
      help: '점검·배포 전에 이 인스턴스가 새 거래를 받지 않게 하고, 처리 중 거래는 끝까지 처리합니다.',
      effect: '새 거래 접수를 멈추고 대기 시간 안에 처리 중 거래를 마칩니다. 진행 중인 원격 업무를 취소하지 않습니다.',
      blockedBy: r => (adminOnly(r) ? '관리 전용 인스턴스는 업무 거래를 받지 않아 Drain 대상이 아닙니다.' : r[2] !== '정상' ? '정상 상태인 인스턴스만 Drain할 수 있습니다.' : ''),
      fields: [{key: 'wait', label: '처리 중 거래 대기 시간', kind: 'number', unit: '초', required: true, min: 10, max: 600, initial: '60'}]
    },
    {
      id: 'rejoin',
      label: '복귀',
      group: '운영 상태',
      help: 'Drain·점검을 마친 인스턴스를 다시 거래 처리에 합류시킵니다. 설정 버전·준비 상태가 맞지 않으면 거절됩니다.',
      effect: '준비 상태를 확인한 뒤 새 거래 접수를 다시 시작합니다.',
      blockedBy: r => (!['Drain', '점검'].includes(r[2]) ? 'Drain·점검 상태에서만 복귀할 수 있습니다.' : r[4] !== '일치' ? '설정이 운영 기준과 달라 복귀할 수 없습니다. 먼저 [재적재]하세요.' : '')
    },
    {
      id: 'diagnose',
      label: '진단 번들',
      group: '진단',
      reason: false,
      help: '장애 분석용 진단 자료(스레드·자원·설정 요약·최근 오류)를 묶어 내려받습니다. 업무 원문·토큰·비밀은 넣지 않습니다.',
      effect: '진단 번들 파일을 만들어 내려받습니다.',
      fields: [
        {key: 'from', label: '수집 시작', kind: 'datetime', required: true},
        {key: 'to', label: '수집 종료', kind: 'datetime', required: true},
        {key: 'items', label: '수집 항목', kind: 'multi', required: true, codeGroup: 'DIAG_ITEM', initial: '스레드 덤프, 자원 사용량, 설정 요약, 최근 오류 로그'}
      ]
    },
    {
      id: 'log-files',
      label: '로그 파일 내려받기',
      group: '진단',
      reauth: true,
      help: '이 인스턴스의 서버 파일 로그(gateway·admin·security·Adapter별)를 기간으로 골라 묶어 내려받습니다. 서버 경로는 입력하지 않고, 서버가 정한 로그 폴더 안의 파일만 읽습니다.',
      effect: '진단 번들과 같은 경로로 파일을 묶어(최대 100 MB) 내려받고, 묶음은 1시간 뒤 자동 삭제합니다. 내려받은 기록은 감사 이력에 남습니다.',
      fields: [
        {key: 'kinds', label: '로그 종류', kind: 'multi', required: true, codeGroup: 'LOG_FILE_KIND', initial: 'gateway (기동·공통 실행), admin (관리 API·작업)'},
        {key: 'from', label: '시작 일자', kind: 'date', required: true},
        {key: 'to', label: '종료 일자', kind: 'date', required: true, hint: '최대 7일. 더 긴 기간은 나눠서 받습니다.'}
      ]
    }
  ]
};

/* ── 거래 신청 내역(A.6 REQ-05~09·REQ-DELETE): 본인 신청의 상태별 후속 조치 ── */
const requestState = (r: Row) => String(r[8] || '');
const apiRequests: ScreenSpec = {
  actions: [
    {
      id: 'go-apis',
      label: '거래 등록 관리로 이동',
      group: '신청 시작',
      reason: false,
      help: '등록·변경·사용 권한·해지 신청은 거래 등록 관리에서 시작합니다. 신청 내역은 이미 낸 신청의 상태 관리용입니다.',
      effect: '거래 등록 관리 화면으로 이동합니다.',
      route: () => 'apis'
    },
    {
      id: 'go-approval',
      label: '승인 상세',
      group: '신청 시작',
      reason: false,
      help: '승인자가 보는 승인 상세(검증 결과·변경 전후 비교·처리 이력)로 이동합니다. 처리가 끝난 신청은 읽기 전용입니다.',
      effect: '[승인 관리 · 거래 신청 승인]에서 이 신청을 바로 엽니다.',
      route: r => ({route: 'approvals', openId: r[0]})
    },
    {
      id: 'withdraw',
      label: '신청 취소',
      group: '신청 상태',
      danger: true,
      help: '아직 승인되지 않은 본인 신청을 철회합니다. 서버가 신청자를 확인하며, 다른 사람의 신청은 승인 권한자가 [승인 관리]에서 반려합니다. 신청 기록은 보존되고 설정 후보는 초안으로 돌아갑니다.',
      effect: '신청 상태를 철회로 바꾸고 승인 대기 목록에서 뺍니다. 운영 설정은 바뀌지 않습니다.',
      blockedBy: r => (requestState(r) !== '승인 대기' ? `승인 대기 중인 신청만 취소할 수 있습니다(현재 ${requestState(r)}).` : '')
    },
    {
      id: 'resubmit',
      label: '재신청',
      group: '신청 상태',
      help: '반려 사유를 반영해 같은 설정 후보로 다시 신청합니다. 새 신청 ID가 만들어지고 반려된 신청 기록은 그대로 남습니다.',
      effect: '새 신청을 만들어 승인 대기로 보냅니다.',
      blockedBy: r => (requestState(r) !== '반려' ? '반려된 신청만 재신청할 수 있습니다. 내용을 고치려면 거래 등록 관리의 해당 거래에서 수정하세요.' : ''),
      fields: [{key: 'checked', label: '반려 사유를 확인하고 설정을 보완했습니다', kind: 'check', required: true}]
    },
    {
      id: 'delete-draft',
      label: '초안 삭제',
      group: '신청 상태',
      danger: true,
      help: '아직 신청하지 않은 본인 초안을 지웁니다. 낸 신청·반려·철회 기록과 운영 설정은 지울 수 없습니다.',
      effect: '초안을 삭제하고 작업 이력에 남깁니다.',
      blockedBy: r => (!['초안', '임시저장'].includes(requestState(r)) ? '신청 전 초안만 삭제할 수 있습니다. 낸 신청은 기록으로 보존됩니다.' : '')
    }
  ]
};

/**
 * Cron 식 검사(의견서 UI-06): 엔진과 같은 Spring CronExpression 6필드(초 분 시 일 월 요일)만 허용하고 최소 간격 10초를 지킨다.
 * 5필드(분 시 일 월 요일)를 입력하면 초 0으로 보정한 식을 안내한다(몰래 바꾸지 않음). 서버가 같은 규칙으로 다시 검증한다.
 */
const cronToken = /^(\*|\?|[0-9A-Za-z]+(-[0-9A-Za-z]+)?)(\/\d+)?(,(\*|[0-9A-Za-z]+(-[0-9A-Za-z]+)?)(\/\d+)?)*$/;
export function cronProblem(cron = ''): string {
  const p = cron.trim().split(/\s+/).filter(Boolean);
  if (p.length === 5) return `초를 포함한 6필드(초 분 시 일 월 요일)로 입력하세요. 초 0으로 보정하면 '0 ${p.join(' ')}'입니다.`;
  if (p.length !== 6 || !p.every(x => cronToken.test(x))) return '초 분 시 일 월 요일 6개 항목을 씁니다(예: 0 0 2 * * MON-FRI = 평일 02:00:00).';
  const sec = p[0];
  const step = /^(?:\*|\d+(?:-\d+)?)\/(\d+)$/.exec(sec);
  const list = sec.split(',').map(Number);
  const tooFast =
    sec === '*' ||
    /^\d+-\d+$/.test(sec) ||
    (!!step && Number(step[1]) < 10) ||
    (list.length > 1 && list.every(Number.isFinite) && [...list].sort((a, b) => a - b).some((x, i, a) => (i ? x - a[i - 1] : 60 - a[a.length - 1] + a[0]) < 10));
  return tooFast ? '실행 간격은 최소 10초입니다. 초 항목을 0 또는 */10 이상으로 쓰세요.' : '';
}

/* ── 설정 적용 이력(A.30 DEP-05~07, 04 U85): 이력은 바꾸지 않고 새 적용 세대로만 다시 적용하거나 되돌린다 ── */
const deploymentRows = (lists: Lists) => lists['deployment-history'] || [];
const deployments: ScreenSpec = {
  actions: [
    {
      id: 'go-instances',
      label: '인스턴스 관리',
      group: '확인',
      reason: false,
      help: '이 적용이 반영되지 않은 인스턴스를 확인하고 [재적재]합니다.',
      effect: '인스턴스 관리 화면으로 이동합니다.',
      route: () => 'instances'
    },
    {
      id: 'retry-failed',
      label: '실패 인스턴스만 재적용',
      group: '다시 적용',
      help: '이 적용에서 실패했거나 결과를 모르는 인스턴스에만 같은 설정 버전을 다시 적용합니다. 이미 적용된 인스턴스는 건드리지 않고, 새 적용 ID로 결과를 남깁니다.',
      effect: '새 적용 ID를 만들고 대상 인스턴스에 재시작 없이 다시 적용합니다. 같은 버전 적용은 여러 번 해도 결과가 같습니다.',
      // 현재 운영 버전의 가장 최근 적용만 허용한다(지난 버전 재적용은 최신 변경을 덮어쓴다).
      blockedBy: (r, l) => retryBlocked(r, deploymentRows(l))
    },
    {
      id: 'rollback',
      label: '롤백 요청',
      group: '되돌리기',
      danger: true,
      help: '이 버전의 설정으로 되돌리는 새 적용을 요청합니다. 기존 이력을 덮어쓰지 않고, 승인 후 새 설정 버전으로 모든 인스턴스에 재시작 없이 적용됩니다.',
      effect: '롤백 신청을 만들어 승인 관리로 보냅니다. 승인 전에는 운영 설정이 바뀌지 않습니다.',
      blockedBy: (r, l) => rollbackBlocked(r, deploymentRows(l)),
      fields: [{key: 'checked', label: '이후 버전에서 바뀐 설정이 함께 되돌아가는 영향 범위를 확인했습니다', kind: 'check', required: true}]
    },
    {
      id: 'cancel',
      label: '예약 취소',
      group: '되돌리기',
      help: '아직 실행되지 않은 예약 적용을 취소합니다. 실행이 시작된 적용은 취소할 수 없고, 예약보다 새 적용이 먼저 실행되면 예약은 자동 취소됩니다(지난 내용으로 덮어쓰지 않도록).',
      effect: '예약을 취소하고 이력에 남깁니다.',
      blockedBy: r => (r[5] !== '예약' ? `실행 전 예약 상태인 적용만 취소할 수 있습니다(현재 ${r[5]}).` : '')
    }
  ]
};

/* ── 권한 그룹 관리(A.27 RBAC-05~09·COPY·ENABLE): 저장 즉시 권위 반영, 업무 설정 동기화 대상 아님 ── */
const builtinGroups = ['ADMIN', 'OPS', 'DEV'];
const accounts = (r: Row) => Number(r[2]) || 0;
const roleGroups: ScreenSpec = {
  editable: true,
  description: '메뉴·버튼 권한 묶음입니다. 권한은 상세의 [메뉴·버튼 권한] 표에서 정합니다.',
  form: [
    {key: 'id', label: '그룹 ID', kind: 'id', column: 0, section: '기본 정보'},
    nameField('그룹 이름'),
    {...useField, column: 3, initial: '사용', hint: '미사용 그룹에 속한 계정은 이 그룹의 권한을 쓸 수 없습니다.', section: '기본 정보'},
    {key: 'envs', label: '적용 환경', kind: 'multi', required: true, codeGroup: 'ENV', initial: '개발, 검증', section: '권한 범위', hint: '운영 환경 권한은 꼭 필요한 그룹에만 줍니다.'},
    {...describe, section: '권한 범위'}
  ],
  actions: [
    {
      id: 'preview',
      label: '권한 미리보기',
      group: '확인',
      reason: false,
      help: '이 그룹만 받았을 때 행위별로 쓸 수 있는 메뉴를 요약합니다(거부 우선).',
      effect: '실효 권한 요약을 보여 줍니다.'
    },
    {
      id: 'apply-status',
      label: '권한 반영 상태 확인',
      group: '확인',
      reason: false,
      help: '마지막 권한 변경이 모든 인스턴스의 세션 검사에 반영됐는지 확인합니다.',
      effect: '인스턴스별 반영 결과를 보여 줍니다.'
    },
    {
      id: 'disable',
      label: '사용 중지',
      group: '사용 상태',
      danger: true,
      appliesTo: r => r[3] === '사용',
      help: '그룹을 미사용으로 바꿉니다. 속한 계정은 즉시 이 그룹의 권한을 잃습니다.',
      effect: '모든 인스턴스에서 즉시 권한을 회수합니다.',
      blockedBy: r =>
        r[0] === 'ADMIN'
          ? '시스템 관리자 그룹은 중지할 수 없습니다(마지막 관리자 보호).'
          : accounts(r) > 0
          ? `계정 ${accounts(r)}개가 이 그룹을 사용 중입니다. [권한 관리]에서 계정의 권한 그룹을 먼저 바꾸세요.`
          : ''
    },
    {
      id: 'enable',
      label: '재사용',
      group: '사용 상태',
      appliesTo: r => r[3] !== '사용',
      help: '중지한 그룹을 다시 사용합니다. 현재 권한 규칙으로 다시 검증한 뒤 효력이 생깁니다.',
      effect: '그룹을 사용으로 바꿉니다.'
    },
    {
      id: 'delete',
      label: '삭제',
      group: '사용 상태',
      danger: true,
      reauth: true,
      help: '더 쓰지 않는 그룹을 삭제합니다. 작업 이력의 과거 기록은 그대로 남습니다.',
      effect: '그룹을 폐기하고 다시 사용할 수 없게 합니다.',
      blockedBy: r =>
        builtinGroups.includes(r[0])
          ? '기본 제공 그룹은 삭제할 수 없습니다. 쓰지 않으려면 [사용 중지]하세요.'
          : accounts(r) > 0
          ? `계정 ${accounts(r)}개가 이 그룹을 사용 중입니다. 계정을 다른 그룹으로 옮긴 뒤 삭제하세요.`
          : ''
    }
  ]
};

/* ── 거래 실행 관리(04 U69) ─────────────────────────────────── */

/**
 * 처리 방식(공통 코드 JOB_TYPE 표시 이름)별 SRC·TGT 구분. 처리 방식은 고르는 값이 아니라 SRC·TGT 종류에서 정해진다(04 U89):
 * 파일·DB를 읽어 오는 SRC, TCP Polling SRC를 고르면 그에 맞는 처리 단계만 보인다(선택적 구성).
 */
const dbSrc = (v: Values) => (v.type || '').startsWith('DB →');
const fileSrc = (v: Values) => (v.type || '').startsWith('파일 →');
const dbTgt = (v: Values) => v.type === 'DB → DB' || v.type === '파일 → DB';
const fileTgt = (v: Values) => v.type === 'DB → 파일' || v.type === '파일 → 파일';
const polling = (v: Values) => v.type === 'TCP Polling';
const on = (v: Values, k: string) => v[k] === 'Y';
/** 파일 계열 통신 설정의 프로토콜 표시 이름(FTP는 지원하지 않는다, 04 U72). */
const fileKinds = ['SFTP', '로컬 디렉터리'];
/** 통신 설정 행의 [방향, 프로토콜] → 처리 단계에서의 역할(04 U89). */
const sideKind = (row: Row | undefined, side: 'src' | 'tgt'): '' | 'DB' | '파일' | 'Polling' | '송신' => {
  if (!row) return '';
  const [dir, protocol] = [row[5], row[6]];
  if (side === 'src') return dir === '수신' && protocol === 'JDBC' ? 'DB' : dir === '수신' && fileKinds.includes(protocol) ? '파일' : dir === '송신' && protocol === 'TCP' ? 'Polling' : '';
  return dir !== '송신' ? '' : protocol === 'JDBC' ? 'DB' : fileKinds.includes(protocol) ? '파일' : '송신';
};
const channelRow = (l: Lists, ref: string) => (l['adapter-channels'] || []).find(r => r[0] === ref);
/**
 * 처리 단계가 있는 SRC(파일·DB를 읽어 옴, TCP Polling) 후보(04 U89). 거래 등록 화면의 SRC 선택에 요청·메시지를 받는 SRC와 함께 보인다.
 * TCP Polling은 게이트웨이가 상대 서버에 먼저 접속하므로 TCP Client(송신 계열) 설정을 SRC로 쓴다(04 U79 예외).
 */
export const processSources = (l: Lists, codes?: CodeBook): readonly string[] => {
  // 켜진 기능 모듈의 처리 단계 유형(공통 코드 JOB_TYPE, 모듈별로 걸러짐)으로 만들 수 있는 SRC 종류만 남긴다(04 U71).
  const types = codes ? codeNames(codes, 'JOB_TYPE') : undefined;
  const can = (k: string) => !types || types.some(t => (k === 'Polling' ? t === 'TCP Polling' : t.startsWith(k + ' → ')));
  return (l['adapter-channels'] || []).filter(r => {
    const k = sideKind(r, 'src');
    return !!k && can(k);
  }).map(r => r[0]);
};
/** 처리 단계 SRC에 맞는 TGT 후보: DB SRC → DB·파일·송신, 파일 SRC → DB·파일, Polling → DB·HTTP. */
export const processTargets = (l: Lists, src: string, codes?: CodeBook): readonly string[] => {
  const types = codes ? codeNames(codes, 'JOB_TYPE') : undefined;
  const k = sideKind(channelRow(l, src), 'src');
  const allow = (row: Row) => {
    const t = sideKind(row, 'tgt');
    return k === 'DB' ? !!t : k === '파일' ? t === 'DB' || t === '파일' : k === 'Polling' ? t === 'DB' || (t === '송신' && row[6] === 'HTTP/HTTPS') : false;
  };
  // 꺼진 모듈의 조합(예: JDBC가 꺼지면 → DB)은 고를 수 없다.
  return (l['adapter-channels'] || []).filter(r => r[0] !== src && allow(r) && (!types || types.includes(processType(l, src, r[0])))).map(r => r[0]);
};
/** SRC·TGT 종류에서 처리 방식(공통 코드 JOB_TYPE 표시 이름)을 정한다. 처리 단계 SRC가 아니면 빈 값(04 U89). */
export const processType = (l: Lists, src: string, tgt: string): string => {
  const a = sideKind(channelRow(l, src), 'src'),
    b = sideKind(channelRow(l, tgt), 'tgt');
  if (a === 'Polling') return 'TCP Polling';
  if (!a || !b || (a === '파일' && b === '송신')) return '';
  return `${a} → ${b}`;
};
/**
 * 스케줄 대상 거래의 SRC 종류(04 U89). 처리 단계 거래면 'PROCESS', 요청·메시지를 받는 거래면 수신 프로토콜.
 * 거래 목록의 SRC Endpoint 표시값(`POST /v1/x`·`전문 0101`·`토픽 x`·`큐 x`)으로 판정한다. 서버는 적용된 거래 정의로 다시 판정한다.
 */
export const targetSource = (l: Lists, id: string): '' | 'PROCESS' | 'HTTP' | 'TCP' | 'KAFKA' | 'RABBITMQ' => {
  if (!id) return '';
  if ((l.jobs || []).some(r => r[0] === id)) return 'PROCESS';
  const r = (l.apis || []).find(x => x[0] === id);
  if (!r) return '';
  const k = r[2] || '';
  return /^전문\s/.test(k) ? 'TCP' : /^토픽\s/.test(k) ? 'KAFKA' : /^큐\s/.test(k) ? 'RABBITMQ' : 'HTTP';
};
/**
 * 스케줄·수동 내부 실행이 불가능한 사유(04 U89). 빈 문자열이면 내부 실행할 수 있다.
 * 외부 기관 전용 수신 거래는 상대 기관 Client 신원(인증서·서명)이 거래 처리 조건(권한·한도·라우팅)이라 내부 실행 주체로 대신할 수 없다.
 * 서버는 실행 직전 적용된 거래 정의(수신 설정·Client 신원 의존·TCP 세션 문맥 사용)로 같은 판정을 다시 한다.
 */
export const internalRunBlock = (l: Lists, id: string): string => {
  const r = (l.apis || []).find(x => x[0] === id);
  if (!r) return '';
  const inbound = (r[4] || '').split(' / ').filter(Boolean);
  if (inbound.length && inbound.every(x => /기관 수신/.test(x)))
    return `${id}은(는) 외부 기관 전용 수신 거래입니다(${inbound.join(', ')}). 상대 기관 Client 신원(인증서·서명)이 처리 조건이라 스케줄이 내부 실행할 수 없습니다. 내부 업무 수신 경로를 함께 등록하거나 상대 기관에 정해진 시각 호출을 요청하세요.`;
  return '';
};
/** 요청 값에 비밀을 그대로 적지 않게 한다: 인증·비밀번호·토큰 같은 이름은 {secret:SEC-…} 참조로만 받는다(04 U89). */
export const secretLiteral = (text: string) =>
  text
    .split('\n')
    .find(line => /(authorization|password|passwd|secret|token|api[-_]?key|cookie)/i.test(line) && !/\{secret:[A-Z]{3}-[A-Z0-9]{2,4}-\d{3}\}/.test(line));
const requestSources = ['HTTP', 'TCP', 'KAFKA', 'RABBITMQ'];
const sqlField = (key: string, stage: SqlStageCode, when: (v: Values) => boolean, required = true, hint?: string): FieldSpec => ({
  key,
  label: sqlStageLabel[stage],
  kind: 'textarea',
  required,
  maxLength: 8000,
  wide: true,
  section: '처리 단계 (쓰는 단계만)',
  when,
  hint: hint || `${sqlStageKinds[stage].join('·')} 한 문장. 값은 :이름 바인딩으로만 넣습니다(예약: ${reservedBinds.slice(0, 4).map(x => ':' + x).join(' ')} …).`,
  check: v => sqlIssue(stage, v[key] || '') || ''
});
const toggle = (key: string, label: string, when: (v: Values) => boolean, hint?: string): FieldSpec => ({key, label, kind: 'check', section: '처리 단계 (쓰는 단계만)', when, hint});
const runStates = (r: Row) => r[9];

/**
 * 파일·DB를 읽어 오거나 TCP Polling으로 가져오는 거래의 처리 설정(04 U89). 등록·수정은 [거래 등록 관리]의 하나뿐인 등록 화면에서 한다:
 * SRC로 이런 통신 설정을 고르면 아래 처리 단계 칸이 열린다(실시간·배치 유형을 먼저 고르지 않는다). 이 명세는 그 칸의 원천이며
 * 상세·조치(실행 전 점검·수동 실행·진단)와 엑셀 양식도 같은 명세를 쓴다. 언제 실행할지는 거래가 아니라 실행 계기가 정한다:
 * [스케줄 관리](여러 개 가능)·수동 실행·On-Demand·선행 거래 연계. 거래 코드는 모든 거래가 같은 TRX- 형식이다.
 */
const jobs: ScreenSpec = {
  approval: true,
  editable: true,
  description: '파일·DB를 읽어 오거나 TCP Polling으로 받아 오는 거래의 처리 단계를 정합니다. 단계와 옵션은 쓰는 것만 켭니다. 거래는 언제 실행할지 갖지 않습니다: 실행 계기(스케줄·수동·On-Demand·선행 거래 연계·재처리)는 따로 정하고 같은 거래 정의를 재사용합니다(04 U89).',
  form: [
    {key: 'id', label: '거래 코드', kind: 'id', column: 0, typeCode: () => 'TRX'},
    nameField('거래 이름'),
    // SRC를 먼저 고르고 TGT를 고르면 처리 방식이 정해진다(04 U89: 유형 선택 단계 없음). 아래 단계·옵션은 처리 방식에 맞는 것만 보인다.
    {key: 'src', label: 'SRC', kind: 'select', required: true, column: 3, fixedOnEdit: true, options: (l, _v, codes) => processSources(l, codes), hint: '파일·DB를 읽어 오는 수신 통신 설정(Adapter ID · 설정명)입니다. TCP Polling은 예외로 TCP Client 설정의 연결로 요청 전문을 보내 응답을 받아 옵니다(04 U79). 요청·메시지를 받는 SRC(HTTP·TCP Server·Kafka·RabbitMQ)는 [거래 등록 관리 > ＋ 신규 등록]의 SRC 선택에서 고릅니다.'},
    {key: 'tgt', label: 'TGT', kind: 'select', required: true, column: 4, options: (l, v, codes) => (v.src ? processTargets(l, v.src, codes) : []), hint: 'SRC에 맞는 송신 통신 설정만 보입니다. 첫 설정을 자동으로 고르지 않습니다.', check: v => (v.src && v.src === v.tgt ? 'SRC와 TGT는 서로 다른 통신 설정이어야 합니다.' : v.src && v.tgt && !v.type ? '이 SRC와 TGT 조합은 처리할 수 없습니다. SRC에 맞는 TGT를 고르세요.' : '')},
    {key: 'type', label: '처리 단계 유형', kind: 'readonly', column: 2, derive: (v, l) => processType(l, v.src, v.tgt), when: v => !!v.src && !!v.tgt, hint: 'SRC·TGT 종류로 정해집니다(공통 코드 JOB_TYPE). 엑셀 양식에 적은 값도 저장할 때 SRC·TGT로 다시 계산합니다.'},
    // 실행 계기 요약(목록 열). 거래 정의가 실행 시각을 갖지 않으므로 입력 칸이 아니라 저장 때 실행 허용 설정에서 만든다(04 U89).
    {
      key: 'trigger',
      label: '실행 계기',
      kind: 'text',
      column: 5,
      when: () => false,
      // 대표 실행 계기 하나(공통 코드 TRIGGER_TYPE). 관리자 수동 실행은 언제나 가능하므로 다른 계기가 없을 때만 '수동'이다.
      derive: (v, l) =>
        v.chain === 'Y' ? '선행 거래 연계' : v.onDemand === 'Y' ? 'On-Demand' : v.type === 'TCP Polling' ? 'Polling' : (l.schedules || []).some(r => r[2] === v.id) ? '스케줄' : '수동'
    },
    useField,
    {key: 'format', label: '파일 형식', kind: 'select', codeGroup: 'FILE_FORMAT', required: true, section: '파일', when: v => fileSrc(v) || fileTgt(v), hint: 'EDI는 구조(봉투·세그먼트 수)만 검증하고 번역하지 않습니다.'},
    {key: 'charset', label: '문자셋', kind: 'select', codeGroup: 'CHARSET', required: true, initial: 'UTF-8', section: '파일', when: v => fileSrc(v) || fileTgt(v)},
    {key: 'pattern', label: '수집 대상 이름', kind: 'text', required: true, maxLength: 200, placeholder: 'DEP_*.txt', section: '파일', when: fileSrc, pattern: /^[^/\\]+$/, patternMessage: '이름 패턴만 씁니다(경로는 Adapter의 기준 경로 아래로 고정).'},
    {key: 'doneCheck', label: '수집 완료 확인', kind: 'select', required: true, codeGroup: 'FILE_DONE_CHECK', initial: 'CHK 파일', section: '파일', when: fileSrc, hint: '쓰는 중인 파일을 가져오지 않도록 반드시 하나를 고릅니다.'},
    {key: 'sourceAction', label: '원본 처리', kind: 'select', required: true, codeGroup: 'SOURCE_FILE_ACTION', initial: '유지', section: '파일', when: fileSrc, hint: '처리가 확정된 뒤에만 이동·삭제합니다. 확정 전에는 지우지 않습니다.'},
    {key: 'moveTo', label: '이동 위치', kind: 'text', required: true, maxLength: 200, placeholder: 'done', section: '파일', when: v => fileSrc(v) && v.sourceAction === '이동', pattern: /^[A-Za-z0-9._/-]+$/, patternMessage: 'Adapter 기준 경로 아래 상대 경로만 씁니다.', check: v => ((v.moveTo || '').includes('..') ? '상위 경로(..)는 쓸 수 없습니다.' : '')},
    {key: 'outName', label: '생성 파일 이름', kind: 'text', required: true, maxLength: 200, placeholder: 'SETTLE_{bizDate}.dat', section: '파일', when: fileTgt, pattern: /^[^/\\]+$/, patternMessage: '이름만 씁니다. {bizDate}·{runId} 변수를 쓸 수 있습니다.'},
    {key: 'chk', label: '완료 표시 파일(CHK) 생성', kind: 'check', section: '파일', when: fileTgt, hint: '데이터 파일을 최종 이름으로 바꾼 뒤 건수·크기·SHA-256을 담아 만듭니다. CHK만 실패하면 CHK만 다시 만듭니다.'},
    {key: 'pollCode', label: 'Polling 요청 전문 코드', kind: 'text', required: true, maxLength: 16, placeholder: '0201', section: 'TCP Polling', when: polling, pattern: /^[A-Za-z0-9]{1,16}$/, patternMessage: '영문·숫자 전문 코드입니다.', hint: '연결 상태 확인(Health)에는 업무 전문을 쓰지 않습니다(Heartbeat 전문만).'},
    {key: 'pollBody', label: 'Polling 요청 본문', kind: 'textarea', maxLength: 4000, section: 'TCP Polling', when: polling, hint: '고정 본문 + 허용 변수({bizDate})만 씁니다.'},
    toggle('usePre', '선행 SQL 사용', v => dbSrc(v) || dbTgt(v), '실행 시작 때 한 번 실행합니다(기준 시각 기록 등).'),
    sqlField('pre', 'PRE', v => on(v, 'usePre') && (dbSrc(v) || dbTgt(v))),
    {key: 'claimMode', label: '작업 선점 방식', kind: 'select', required: true, codeGroup: 'CLAIM_MODE', initial: '선점 없음(단일 실행)', section: '처리 단계 (쓰는 단계만)', when: dbSrc, hint: '여러 인스턴스·병렬 실행에서 같은 레코드를 두 번 처리하지 않게 합니다. Row Lock은 엔진이 조회에 잠금 절을 붙입니다.'},
    sqlField('claim', 'CLAIM', v => dbSrc(v) && ['조건부 UPDATE', '상태값'].includes(v.claimMode), true, 'UPDATE 한 문장. :runId·:fenceToken(세대 번호)으로 소유자를 기록하고 :limit 건만 선점합니다.'),
    sqlField('query', 'QUERY', dbSrc),
    sqlField('apply', 'APPLY', dbTgt),
    {key: 'writeBack', label: '처리 결과를 SRC 레코드에 반영', kind: 'check', section: '처리 단계 (쓰는 단계만)', when: dbSrc, hint: '레코드마다 TGT 결과(성공·실패·결과 불명)를 SRC에 다시 씁니다. TGT 성공 후 SRC 갱신만 실패하면 SRC 갱신만 다시 실행합니다.'},
    {key: 'recordKey', label: '레코드 식별 열', kind: 'text', required: true, maxLength: 64, placeholder: 'order_no', section: '처리 단계 (쓰는 단계만)', when: v => dbSrc(v) && on(v, 'writeBack'), pattern: /^[A-Za-z_][A-Za-z0-9_]{0,63}(,\s*[A-Za-z_][A-Za-z0-9_]{0,63})*$/, patternMessage: 'SRC 조회 결과의 열 이름(여러 개는 쉼표)입니다.', hint: '조회 순서가 아니라 이 열 값으로 결과를 잇습니다.'},
    sqlField('postOk', 'POST_OK', v => dbSrc(v) && on(v, 'writeBack')),
    sqlField('postFail', 'POST_FAIL', v => dbSrc(v) && on(v, 'writeBack'), false),
    toggle('useUnknown', '결과 불명 처리 SQL 사용', v => dbSrc(v) && on(v, 'writeBack'), '결과를 알 수 없는 레코드를 SRC에 표시합니다(자동 재실행하지 않음).'),
    sqlField('unknown', 'UNKNOWN', v => dbSrc(v) && on(v, 'writeBack') && on(v, 'useUnknown')),
    toggle('useEnd', '종료 처리 SQL 사용', v => !!v.type && !polling(v), '실행이 끝날 때 한 번 실행합니다(집계·완료 기록).'),
    sqlField('end', 'END', v => !!v.type && !polling(v) && on(v, 'useEnd')),
    {key: 'overlap', label: '이전 실행 미완료 시', kind: 'select', required: true, codeGroup: 'OVERLAP_POLICY', initial: '건너뜀', section: '실행 제어', when: v => !!v.type},
    {key: 'maxParallel', label: '최대 동시 실행', kind: 'number', unit: '개', required: true, min: 2, max: 8, initial: '2', section: '실행 제어', when: v => v.overlap === '병렬', check: v => (dbSrc(v) && v.claimMode === '선점 없음(단일 실행)' ? '병렬 실행에는 작업 선점이 필요합니다. 작업 선점 방식을 고르세요.' : '')},
    {key: 'partitionKey', label: '작업 범위 분리 키', kind: 'text', required: true, maxLength: 64, placeholder: 'branch_code', section: '실행 제어', when: v => v.overlap === '병렬', pattern: /^[A-Za-z_][A-Za-z0-9_]{0,63}$/, patternMessage: '열 이름 하나를 씁니다.'},
    {key: 'chunk', label: '청크 크기', kind: 'number', unit: '건', required: true, min: 1, max: 5000, initial: '500', section: '실행 제어', when: v => dbSrc(v) || dbTgt(v), hint: '이 건수마다 TGT에 커밋합니다.'},
    {key: 'maxRecords', label: '실행당 최대 건수', kind: 'number', unit: '건', required: true, min: 1, max: 1000000, initial: '100000', section: '실행 제어', when: v => !!v.type && !polling(v)},
    {key: 'timeoutMin', label: '실행 제한 시간', kind: 'number', unit: '분', required: true, min: 1, max: 1440, initial: '60', section: '실행 제어', when: v => !!v.type, hint: '넘으면 다음 청크·파일부터 멈추고 [실행 시간 초과] 알림을 보냅니다.'},
    // 실행 허용(04 U89): 이 거래를 누가 부를 수 있는지. 스케줄은 [스케줄 관리]에서 이 거래를 대상으로 여러 개 걸 수 있고, 수동 실행은 항상 가능하다.
    {key: 'chain', label: '선행 거래 완료 후 시작', kind: 'check', section: '실행 허용', when: v => !!v.type, hint: '같은 업무일자의 선행 거래 실행이 조건을 만족하면 이 거래를 이어서 실행합니다.'},
    {key: 'predecessors', label: '선행 거래', kind: 'multi', required: true, options: (l, v) => [...ids(l, 'jobs'), ...ids(l, 'apis')].filter(x => x !== v.id), section: '실행 허용', when: v => on(v, 'chain'), hint: '어떤 거래든 선행으로 고를 수 있습니다(스케줄·수동으로 실행된 회차 기준). 순환 연결·깊이 8 초과는 서버가 거절합니다.'},
    {key: 'chainCondition', label: '선행 조건', kind: 'select', required: true, codeGroup: 'CHAIN_CONDITION', initial: '모두 성공', section: '실행 허용', when: v => on(v, 'chain')},
    {key: 'onDemand', label: 'On-Demand 허용', kind: 'check', section: '실행 허용', when: v => !!v.type && !polling(v), hint: '외부 시스템이 HTTPS로 실행을 요청할 수 있게 합니다(OAuth Scope run:거래 코드, 멱등 키 필수).'},
    {key: 'onDemandClients', label: 'On-Demand 허용 Client', kind: 'multi', required: true, options: l => ids(l, 'clients'), section: '실행 허용', when: v => on(v, 'onDemand')},
    {key: 'params', label: '실행 파라미터', kind: 'textarea', maxLength: 2000, placeholder: 'bizDate 날짜 업무일자', section: '실행 허용', when: v => !!v.type, pattern: /^[A-Za-z][A-Za-z0-9_]{0,31}\s+(날짜|숫자|문자)(\s+.{0,80})?$/, patternMessage: '한 줄에 "이름 타입(날짜·숫자·문자) 설명" 형식으로 씁니다.', hint: '스케줄·수동 실행·On-Demand에서 받을 값만 선언합니다. 선언하지 않은 값·SQL·경로는 받지 않습니다.'},
    {key: 'approvalRun', label: '수동 실행 전 승인 필요', kind: 'check', section: '실행 허용', when: v => !!v.type, hint: '켜면 [수동 실행]이 승인 신청으로 만들어지고 승인 후 실행됩니다.'},
    describe
  ],
  actions: [
    {id: 'preflight', label: '실행 전 점검', group: '점검', reason: false, help: '설정 검증, SRC 대상 건수(읽기 전용·제한 시간), 겹치는 실행, 캘린더를 확인합니다. 데이터는 바꾸지 않습니다.', effect: '점검 결과와 예상 대상 건수를 보여 줍니다.', fields: [{key: 'bizDate', label: '업무일자', kind: 'date', required: true}]},
    {
      id: 'run-manual',
      label: '수동 실행',
      group: '실행',
      reauth: true,
      help: '선언된 파라미터로 지금 실행합니다. 스케줄과 같은 실행 엔진·중복 방지를 씁니다.',
      effect: '새 실행 건(RUN-)을 만들고 [실행 현황 조회]에서 진행을 볼 수 있습니다.',
      blockedBy: r => (r[6] !== '사용' ? '미사용 거래는 실행할 수 없습니다. 사용으로 바꾸고 적용한 뒤 실행하세요.' : r[7] !== '적용 완료' ? '적용되지 않은 변경 후보가 있습니다. 적용한 뒤 실행하세요.' : ''),
      fields: [
        {key: 'bizDate', label: '업무일자', kind: 'date', required: true},
        {key: 'params', label: '파라미터 값', kind: 'textarea', maxLength: 500, placeholder: 'limit=1000', hint: '거래에 선언된 이름만 받습니다.'},
        {key: 'checked', label: '실행 전 점검 결과를 확인했습니다', kind: 'check', required: true}
      ]
    },
    {id: 'diagnose', label: '진단 로그 켜기', group: '진단', help: '이 거래 실행만 파일 로그를 DEBUG로 남깁니다. 종료 시각이 지나면 원래 수준으로 자동 복귀합니다.', effect: '모든 인스턴스에 이 거래의 진단 수준을 적용합니다(최대 24시간).', fields: [{key: 'until', label: '종료 시각', kind: 'datetime', required: true, hint: '지금부터 24시간 이내.'}]},
    {id: 'executions', label: '실행 현황 보기', group: '조회', help: '이 거래의 실행 건 목록으로 이동합니다.', effect: '[실행 현황 조회]를 거래 코드 조건으로 엽니다.', route: r => ({route: 'executions', conditions: [{label: '거래 코드', value: r[0]}]})}
  ]
};

const schedules: ScreenSpec = {
  approval: true,
  editable: true,
  description: '거래를 언제 실행할지 정합니다. 어떤 거래든 대상으로 고를 수 있고 한 거래에 스케줄을 여러 개 둘 수 있습니다. 실행 자체는 공통 실행 엔진이 하며, 같은 회차는 한 인스턴스만 실행합니다.',
  form: [
    {key: 'id', label: '스케줄 ID', kind: 'id', column: 0, typeCode: () => 'SCH'},
    nameField('스케줄 이름'),
    // 대상은 거래 하나다(실시간·배치 구분 없음, 04 U89). 요청을 받는 거래면 아래 '요청 값'으로 같은 처리 로직을 내부 실행한다.
    {key: 'target', label: '대상', kind: 'select', required: true, column: 2, options: l => [...ids(l, 'apis'), ...ids(l, 'jobs')], hint: '[거래 등록 관리]에 등록된 거래만 고를 수 있습니다(등록된 거래가 없으면 스케줄을 만들 수 없습니다). 같은 거래에 시각이 다른 스케줄을 여러 개 둘 수 있습니다.', check: v => v.internalBlock || ''},
    {key: 'targetSource', label: '대상 SRC 종류', kind: 'text', when: () => false, derive: (v, l) => targetSource(l, v.target)},
    {key: 'internalBlock', label: '내부 실행 불가 사유', kind: 'text', when: () => false, derive: (v, l) => internalRunBlock(l, v.target)},
    useField,
    {key: 'kind', label: '실행 조건', kind: 'select', required: true, codeGroup: 'SCHEDULE_KIND', initial: '매일', section: '실행 조건'},
    {key: 'at', label: '실행 일시', kind: 'datetime', required: true, section: '실행 조건', when: v => v.kind === '특정 일시'},
    {key: 'times', label: '실행 시각', kind: 'text', required: true, maxLength: 200, initial: '00:10', placeholder: '00:10, 12:00', section: '실행 조건', when: v => ['매일', '매주', '매월', '매월 말일', '첫 영업일', '마지막 영업일', 'N번째 영업일'].includes(v.kind), pattern: /^([01]\d|2[0-3]):[0-5]\d(\s*,\s*([01]\d|2[0-3]):[0-5]\d){0,23}$/, patternMessage: 'HH:mm 형식, 여러 개는 쉼표로 구분합니다(최대 24개).'},
    {key: 'minute', label: '매시 실행 분', kind: 'number', unit: '분', required: true, min: 0, max: 59, initial: '0', section: '실행 조건', when: v => v.kind === '매시간'},
    {key: 'interval', label: '실행 간격', kind: 'number', unit: '초', required: true, min: 10, max: 86400, initial: '900', section: '실행 조건', when: v => v.kind === '일정 간격', hint: '최소 10초(엔진 계약). 예: 900초 = 15분, 3600초 = 1시간.'},
    {key: 'weekdays', label: '요일', kind: 'multi', required: true, codeGroup: 'WEEKDAY', section: '실행 조건', when: v => v.kind === '매주'},
    {key: 'dayOfMonth', label: '실행 일', kind: 'number', unit: '일', required: true, min: 1, max: 31, initial: '1', section: '실행 조건', when: v => v.kind === '매월', hint: '없는 날(예: 2월 30일)은 그 달 말일에 실행합니다.'},
    {key: 'nth', label: '몇 번째 영업일', kind: 'number', unit: '번째', required: true, min: 1, max: 23, initial: '3', section: '실행 조건', when: v => v.kind === 'N번째 영업일'},
    {key: 'cron', label: 'Cron', kind: 'text', required: true, maxLength: 100, placeholder: '0 0 2 * * MON-FRI', section: '실행 조건', when: v => v.kind === 'Cron', check: v => cronProblem(v.cron), hint: '초 분 시 일 월 요일 6필드(Spring CronExpression, 엔진과 같음). 최소 간격 10초. 다음 실행 10회 미리보기로 확인하세요.'},
    {key: 'window', label: '실행 허용 시간대', kind: 'text', maxLength: 11, placeholder: '06:00-23:55', section: '실행 조건', when: v => ['매시간', '일정 간격', 'Cron'].includes(v.kind), pattern: /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/, patternMessage: 'HH:mm-HH:mm 형식입니다.'},
    {key: 'zone', label: '시간대', kind: 'select', required: true, codeGroup: 'TIME_ZONE', initial: 'Asia/Seoul', section: '실행 조건'},
    {key: 'start', label: '시작일', kind: 'date', section: '실행 조건', when: v => v.kind !== '특정 일시'},
    {key: 'end', label: '종료일', kind: 'date', section: '실행 조건', when: v => v.kind !== '특정 일시', check: v => (v.start && v.end && v.end < v.start ? '종료일은 시작일 이후여야 합니다.' : '')},
    {key: 'calendar', label: '영업일 캘린더', kind: 'select', options: l => ids(l, 'calendars'), section: '캘린더', when: v => v.kind !== '특정 일시', requiredWhen: v => (['첫 영업일', '마지막 영업일', 'N번째 영업일'].includes(v.kind) ? '영업일 기준 실행(첫·마지막·N번째 영업일)은 영업일 캘린더가 필요합니다.' : false), hint: '확정된 연도만 씁니다. 확정되지 않은 연도의 회차는 실행하지 않고 [스케줄 실행 누락] 알림을 보냅니다.'},
    {key: 'policy', label: '캘린더 정책', kind: 'select', required: true, codeGroup: 'CALENDAR_POLICY', initial: '영업일만', section: '캘린더', when: v => !!v.calendar && !['첫 영업일', '마지막 영업일', 'N번째 영업일'].includes(v.kind)},
    {key: 'exclude', label: '제외 날짜', kind: 'textarea', maxLength: 2000, placeholder: '2026-12-31', section: '캘린더', when: v => v.kind !== '특정 일시', pattern: /^\d{4}-\d{2}-\d{2}$/, patternMessage: '한 줄에 날짜 하나(YYYY-MM-DD)입니다.'},
    {key: 'misfire', label: '누락 회차 처리', kind: 'select', required: true, codeGroup: 'MISFIRE_POLICY', initial: '1회만 실행', section: '누락·중복', hint: '전체 인스턴스가 멈춰 지난 회차를 놓쳤을 때입니다.'},
    {key: 'misfireMax', label: '최대 보충 회차', kind: 'number', unit: '회', required: true, min: 1, max: 24, initial: '3', section: '누락·중복', when: v => (v.misfire || '').startsWith('모두 실행')},
    // 요청 값(04 U89): 요청을 받는 거래를 스케줄이 부를 때 쓸 Header·Body·파라미터. 게이트웨이 자신에게 HTTP로 다시 보내지 않고
    // 같은 거래 처리 로직을 내부에서 실행한다. 외부 호출자 인증 대신 스케줄 실행 주체의 거래 실행 권한을 실행 직전에 다시 확인한다.
    {
      key: 'reqHeaders',
      label: '요청 Header',
      kind: 'textarea',
      maxLength: 2000,
      section: '요청 값 (요청을 받는 거래)',
      when: v => ['HTTP', 'KAFKA', 'RABBITMQ'].includes(v.targetSource),
      placeholder: 'X-Biz-Date: {bizDate}',
      pattern: /^[A-Za-z0-9-]{1,64}:\s?.{0,500}$/,
      patternMessage: '한 줄에 "이름: 값" 형식입니다(Kafka·RabbitMQ는 메시지 Header).',
      hint: '쓸 수 있는 변수: {bizDate}(업무일자) {runAt}(실행 시각, UTC) {runId}(실행 ID) {scheduleId}. 비밀은 {secret:SEC-ERP-001}처럼 참조로만 씁니다.',
      check: v => (secretLiteral(v.reqHeaders || '') ? '인증·비밀번호·토큰 값은 그대로 적지 않습니다. {secret:SEC-…} 참조로 바꾸세요.' : '')
    },
    {
      key: 'reqParams',
      label: '요청 파라미터',
      kind: 'textarea',
      maxLength: 2000,
      section: '요청 값 (요청을 받는 거래)',
      when: v => v.targetSource === 'HTTP',
      placeholder: 'date={bizDate}',
      pattern: /^[A-Za-z0-9_.-]{1,64}=.{0,500}$/,
      patternMessage: '한 줄에 "이름=값" 형식입니다(경로·조회 파라미터).',
      check: v => (secretLiteral(v.reqParams || '') ? '인증·비밀번호·토큰 값은 그대로 적지 않습니다. {secret:SEC-…} 참조로 바꾸세요.' : '')
    },
    {
      key: 'reqBody',
      label: '요청 Body',
      kind: 'textarea',
      maxLength: 8000,
      wide: true,
      section: '요청 값 (요청을 받는 거래)',
      when: v => requestSources.includes(v.targetSource),
      placeholder: '{"date":"{bizDate}"}',
      requiredWhen: v => (['TCP', 'KAFKA', 'RABBITMQ'].includes(v.targetSource) ? 'TCP 전문·메시지 거래는 요청 Body(전문·메시지 본문)가 필요합니다.' : false),
      hint: 'TCP는 전문 본문(문자 또는 0x로 시작하는 16진수), Kafka·RabbitMQ는 메시지 본문입니다. 실제 Topic·Queue에서 메시지를 소비하지 않으므로 원본 Offset·ACK는 처리하지 않습니다.',
      check: v => (secretLiteral(v.reqBody || '') ? '인증·비밀번호·토큰 값은 그대로 적지 않습니다. {secret:SEC-…} 참조로 바꾸세요.' : '')
    },
    describe
  ],
  actions: [
    {id: 'preview', label: '다음 실행 미리보기', group: '점검', reason: false, help: '캘린더 정책을 적용한 다음 실행 10회를 계산합니다.', effect: '실행 예정 시각 10개를 보여 줍니다.'},
    {
      id: 'request-preview',
      label: '요청 미리보기',
      group: '점검',
      reason: false,
      help: '다음 회차 기준으로 변수({bizDate}·{runAt}·{runId})를 채운 요청 값과 내부 실행 가능 여부를 보여 줍니다. 거래를 실행하지 않습니다.',
      effect: '채워진 요청 값, 필수값 검증 결과, 내부 실행 가능 여부를 보여 줍니다.'
    },
    {
      id: 'test-run',
      label: '시험 실행',
      group: '점검',
      reauth: true,
      help: '저장된 요청 값으로 거래를 지금 한 번 실행해 결과를 바로 보여 줍니다. 정기 회차는 바뀌지 않으며, 거래 로그에 실행 계기 \'수동\'·실행 주체(본인)로 남습니다.',
      effect: '실행 건(RUN-)을 만들고 결과·거래 ID를 보여 줍니다. 대상 거래가 사용 중이고 적용된 버전이어야 합니다.',
      fields: [{key: 'checked', label: '대상 시스템에 실제로 요청이 전달됨을 확인했습니다', kind: 'check', required: true}]
    },
    {id: 'run-now', label: '지금 실행', group: '실행', reauth: true, help: '다음 회차를 기다리지 않고 대상을 한 번 실행합니다. 정기 회차는 그대로 유지됩니다.', effect: '수동 실행 건을 만들고 [실행 현황 조회]로 진행을 봅니다.', blockedBy: r => (r[6] !== '사용' ? '미사용 스케줄입니다.' : '')},
    {id: 'pause', label: '일시 중지', group: '사용 상태', help: '정기 회차 실행을 멈춥니다. 설정은 그대로 둡니다.', effect: '모든 인스턴스가 이 스케줄의 회차를 만들지 않습니다(누락 회차 처리는 재개 때 적용).', blockedBy: r => (r[5] === '일시 중지' ? '이미 일시 중지되었습니다.' : r[6] !== '사용' ? '미사용 스케줄입니다.' : '')},
    {id: 'resume', label: '재개', group: '사용 상태', help: '일시 중지한 스케줄을 다시 실행합니다.', effect: '다음 회차부터 실행합니다.', blockedBy: r => (r[5] !== '일시 중지' ? '일시 중지 상태에서만 재개합니다.' : '')}
  ]
};

const calendars: ScreenSpec = {
  approval: true,
  editable: true,
  description: '영업일·휴일을 연도별로 관리합니다. 초안을 만들어 확인하고 확정한 연도만 스케줄이 씁니다. 확정된 날짜는 자동으로 바뀌지 않습니다.',
  form: [
    {key: 'id', label: '캘린더 ID', kind: 'id', column: 0, typeCode: () => 'CAL'},
    nameField('캘린더 이름'),
    {key: 'purpose', label: '용도', kind: 'select', required: true, column: 2, codeGroup: 'CALENDAR_PURPOSE'},
    useField,
    {key: 'weekend', label: '주말 요일', kind: 'multi', required: true, codeGroup: 'WEEKDAY', initial: '토, 일', section: '기본 규칙'},
    {key: 'holidaySource', label: '공휴일 자료', kind: 'select', required: true, codeGroup: 'HOLIDAY_SOURCE', initial: '제품 포함 공휴일 자료', section: '기본 규칙', hint: '외부 자료는 초안 생성·대조에만 씁니다. 외부 접속이 실패해도 확정된 캘린더로 계속 실행합니다.'},
    {key: 'extra', label: '용도별 추가 휴무', kind: 'textarea', maxLength: 2000, placeholder: '12-31 금융기관 연말 휴무', section: '기본 규칙', pattern: /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\s+.{1,40}$/, patternMessage: '한 줄에 "MM-DD 이름" 형식입니다(매년 반복).'},
    {key: 'zone', label: '시간대', kind: 'select', required: true, codeGroup: 'TIME_ZONE', initial: 'Asia/Seoul', section: '기본 규칙'},
    describe
  ],
  actions: [
    {id: 'generate', label: '다음 연도 초안 생성', group: '연도 관리', help: '주말·공휴일 자료·용도별 추가 휴무로 다음 연도 초안을 만듭니다. 확정 전에는 스케줄이 쓰지 않습니다.', effect: '초안을 만들고 상세 달력에 표시합니다.', blockedBy: r => (/초안|확정/.test(r[4]) ? `${r[4].slice(0, 4)}년은 이미 ${r[4].includes('초안') ? '초안이 있습니다. 확인 후 [연도 확정]하세요.' : '확정되었습니다.'}` : ''), fields: [{key: 'year', label: '연도', kind: 'number', required: true, min: 2026, max: 2100}]},
    {id: 'confirm', label: '연도 확정', group: '연도 관리', reauth: true, help: '초안을 확인하고 확정합니다. 확정된 날짜는 자동 갱신으로 바뀌지 않습니다(차이는 변경 제안으로만 보입니다).', effect: '확정 연도로 바꾸고 이 캘린더를 쓰는 스케줄의 다음 회차를 다시 계산합니다.', blockedBy: r => (!r[4].includes('초안') ? '확정할 초안이 없습니다. 먼저 [다음 연도 초안 생성]을 하세요.' : '')},
    {id: 'day-edit', label: '날짜 지정', group: '연도 관리', help: '임시 공휴일·회사 휴무·임시 영업일을 직접 지정합니다. 직접 지정한 날짜는 자동 대조로 바뀌지 않습니다.', effect: '날짜 구분을 바꾸고 사용 스케줄의 회차를 다시 계산합니다.', fields: [{key: 'date', label: '날짜', kind: 'date', required: true}, {key: 'kind', label: '날짜 구분', kind: 'select', required: true, codeGroup: 'DAY_KIND'}, {key: 'note', label: '이름', kind: 'text', required: true, maxLength: 40, placeholder: '창립기념일'}]},
    {id: 'compare', label: '공휴일 자료 대조', group: '점검', reason: false, help: '최신 공휴일 자료와 확정된 날짜를 비교합니다. 바꾸지 않고 차이만 보여 줍니다.', effect: '변경 제안 목록을 보여 줍니다.'}
  ]
};

const executions: ScreenSpec = {
  actions: [
    {id: 'stop', label: '중지', group: '실행 제어', danger: true, help: '다음 청크·파일부터 멈춥니다. 이미 보낸 외부 거래는 되돌리지 않습니다.', effect: '실행 상태를 "중지 요청"으로 바꾸고 현재 청크가 끝나면 멈춥니다.', appliesTo: r => ['실행 중', '대기'].includes(runStates(r)), blockedBy: r => (runStates(r) !== '실행 중' ? '실행 중인 건만 중지합니다.' : '')},
    {id: 'cancel', label: '취소', group: '실행 제어', danger: true, help: '아직 시작하지 않은 실행 건을 취소합니다.', effect: '실행하지 않고 "취소"로 기록합니다.', appliesTo: r => ['예정', '대기'].includes(runStates(r))},
    {
      id: 'retry',
      label: '재처리',
      group: '복구',
      reauth: true,
      help: '실패·결과 불명 범위만 골라 새 실행 건으로 다시 처리합니다. 원 실행과 연결되고 같은 중복 방지 엔진을 씁니다.',
      effect: '재처리 실행 건(RUN-)을 만들고 원 실행 ID를 기록합니다. 이미 성공한 TGT 작업은 다시 하지 않습니다.',
      appliesTo: r => ['부분 성공', '실패', '결과 불명', '재처리 대기', '중지'].includes(runStates(r)),
      fields: [
        {key: 'scope', label: '재처리 범위', kind: 'select', required: true, codeGroup: 'RETRY_SCOPE'},
        {key: 'checked', label: '대상 시스템 상태와 원인 해소를 확인했습니다', kind: 'check', required: true}
      ]
    },
    {id: 'confirm-unknown', label: '결과 불명 확인', group: '복구', help: '대상 시스템에서 확인한 결과를 기록합니다. 근거 없이 성공·실패로 바꾸지 않습니다.', effect: '확인 결과와 근거를 실행 건에 기록합니다(원 기록은 보존).', appliesTo: r => runStates(r) === '결과 불명', fields: [{key: 'result', label: '대상 시스템 확인 결과', kind: 'select', required: true, codeGroup: 'UNKNOWN_CONFIRM'}, {key: 'evidence', label: '확인 근거', kind: 'text', required: true, maxLength: 200, placeholder: 'DW 담당 확인 · run_id 기준 500건 존재'}]},
    {id: 'job', label: '거래 설정 보기', group: '조회', help: '이 실행의 거래 설정으로 이동합니다.', effect: '[거래 등록 관리]에서 이 실행의 거래 상세를 엽니다.', route: r => ({route: 'apis', openId: r[1]})}
  ]
};

export const recordSpecs: Readonly<Record<string, ScreenSpec>> = {
  instances,
  clients,
  scopes,
  'auth-policies': authPolicies,
  'keys-certificates': keys,
  'log-settings-file': fileLogs,
  tokens,
  'communication-policies': communication,
  notifications,
  'notification-recipients': recipients,
  'service-controls': serviceControls,
  'transaction-logs': transactions,
  'config-transfer': transfer,
  'api-requests': apiRequests,
  'deployment-history': deployments,
  'role-groups': roleGroups,
  jobs,
  schedules,
  calendars,
  executions
};
export type {ActionSpec};
