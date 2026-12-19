import type {Row} from '../../shared/api/ui-port';
import {ActionSpec, FieldSpec, Lists, ScreenSpec, cidrPattern} from '../../shared/ui/forms/record-spec';

/**
 * 메뉴별 등록 양식·상세 조치 명세(02 부록 A 버튼·행위 계약 · UI-xx 세부 입력 계약 원천).
 * 원천 ID: Client UI-15 · Scope UI-40-02 · 인증 정책 UI-40-01/41-01 · 키·인증서 A.08 · 통신·비동기 UI-28 ·
 * 알림 UI-32/33 · 서비스 통제 UI-35 · 토큰 UI-16 · 거래 로그 UI-27/29 · 설정 이관 UI-26.
 * 버튼 이름·확인창 제목·결과 문구는 같은 이름을 쓰고 화면별 별칭을 만들지 않는다.
 */
const ids = (lists: Lists, screen: string) => (lists[screen] || []).map(r => r[0]);
const distinct = (lists: Lists, screen: string, col: number) => [...new Set((lists[screen] || []).map(r => r[col]).filter(Boolean))];
const useField: FieldSpec = {
  key: 'enabled',
  label: '사용 여부',
  kind: 'select',
  required: true,
  codeGroup: 'USE_YN',
  initial: '미사용',
  hint: '신규는 미사용으로 등록하고, 승인·동기화 후 사용으로 바꾸는 것을 권장합니다.'
};
const nameField = (label: string, column = 1): FieldSpec => ({key: 'name', label, kind: 'text', required: true, maxLength: 80, column});
const describe: FieldSpec = {key: 'description', label: '설명', kind: 'textarea', maxLength: 500, placeholder: '용도·담당 부서·주의사항'};
const state = (r: Row) => r[r.length - 1];

/* ── 인증·보안 관리 ─────────────────────────────────────────── */

const clients: ScreenSpec = {
  approval: true,
  editable: true,
  description: 'API를 호출하는 시스템과 허용 범위를 등록합니다.',
  form: [
    {key: 'id', label: 'Client ID', kind: 'id', column: 0, section: '기본 정보', typeCode: () => 'CLI'},
    nameField('Client 이름'),
    {key: 'system', label: '호출 시스템', kind: 'select', required: true, column: 2, codeGroup: 'SYSTEM_CODE', section: '기본 정보', hint: '목록에 없으면 [공통 코드 관리]의 연계 시스템에 추가합니다.'},
    {key: 'channel', label: '허용 채널', kind: 'select', required: true, column: 3, codeGroup: 'CHANNEL', section: '기본 정보'},
    {...useField, column: 5, section: '기본 정보'},
    {key: 'authServer', label: '인증 서버', kind: 'select', required: true, options: l => ids(l, 'auth-policies').filter(x => x.startsWith('ATH-')), initial: 'ATH-COM-001', section: '인증', hint: '변경하면 Scope·Audience를 다시 선택해야 합니다.'},
    {key: 'clientType', label: 'Client 유형', kind: 'readonly', initial: 'CONFIDENTIAL (서버 간 연계)', section: '인증'},
    {key: 'grant', label: 'Grant', kind: 'readonly', initial: 'client_credentials', section: '인증', hint: '서버 간 연계용 client_credentials만 씁니다.'},
    {key: 'authMethod', label: '인증 방식', kind: 'select', required: true, codeGroup: 'CLIENT_AUTH_METHOD', initial: 'client_secret_basic', section: '인증'},
    {key: 'clientCert', label: '연결 인증서', kind: 'multi', required: true, options: l => (l['keys-certificates'] || []).filter(r => r[2] === '호출자 인증서').map(r => r[0]), when: v => v.authMethod === 'tls_client_auth', section: '인증', hint: '[키·인증서 관리]에 용도 \'호출자 인증서\'로 등록한 것만 고릅니다. 교체 기간에는 두 개를 함께 지정합니다.'},
    {key: 'scopes', label: 'Scope', kind: 'multi', required: true, options: l => ids(l, 'scopes'), section: '인증', hint: '이 Client가 호출할 수 있는 권한 범위입니다.'},
    {key: 'audience', label: 'Audience', kind: 'multi', required: true, codeGroup: 'AUDIENCE', initial: 'jag-api', section: '인증'},
    {key: 'accessPolicy', label: 'Access 정책', kind: 'select', required: true, options: l => ['상속 (TKN-COM-001)', ...ids(l, 'auth-policies').filter(x => x.startsWith('TKN-') && x !== 'TKN-COM-001')], initial: '상속 (TKN-COM-001)', section: '인증'},
    {key: 'ips', label: '허용 IP/CIDR', kind: 'textarea', required: true, column: 4, pattern: cidrPattern, patternMessage: '한 줄에 하나씩 IPv4/IPv6 주소 또는 CIDR(예: 10.10.30.0/24)로 입력하세요.', placeholder: '10.10.30.21\n10.10.31.0/24', section: '접근 제한'},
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
    {id: 'block', label: '차단', group: '긴급 조치', danger: true, reauth: true, help: '유출·오남용이 의심될 때 이 Client의 토큰 발급과 API 호출을 즉시 막습니다.', effect: '모든 인스턴스에서 즉시 차단하고, 발급된 토큰을 모두 폐기합니다.'}
  ]
};

const scopes: ScreenSpec = {
  approval: true,
  editable: true,
  description: 'Client에 부여하는 API 호출 권한 범위를 등록합니다.',
  form: [
    {key: 'id', label: 'Scope ID', kind: 'id', column: 0},
    nameField('Scope 이름'),
    {key: 'authServer', label: '인증 서버', kind: 'select', required: true, column: 2, fixedOnEdit: true, options: l => ids(l, 'auth-policies').filter(x => x.startsWith('ATH-')), initial: 'ATH-COM-001', hint: '등록 후 변경할 수 없습니다.'},
    useField,
    {key: 'apis', label: '허용 API', kind: 'multi', options: l => ids(l, 'apis'), hint: '선택하지 않으면 이 Scope로 호출할 수 있는 API가 없습니다.'},
    describe
  ]
};

const authPolicies: ScreenSpec = {
  approval: true,
  editable: true,
  description: '인증 서버·토큰 발급 정책을 등록합니다.',
  form: [
    {key: 'id', label: '정책 ID', kind: 'id', column: 0, typeCode: v => (v.type === '인증 서버' ? 'ATH' : v.type === '토큰 정책' ? 'TKN' : '')},
    nameField('정책 이름'),
    {key: 'type', label: '유형', kind: 'select', required: true, column: 2, fixedOnEdit: true, codeGroup: 'AUTH_POLICY_TYPE'},
    useField,
    {key: 'issuer', label: 'issuer', kind: 'text', required: true, when: v => v.type === '인증 서버', placeholder: 'https://auth.jag.corp.local', pattern: /^https:\/\/[^\s/$.?#].[^\s]*$/, patternMessage: 'https:// 로 시작하는 URI를 입력하세요.', section: '인증 서버'},
    {key: 'grant', label: '허용 Grant', kind: 'readonly', initial: 'client_credentials', when: v => v.type === '인증 서버', section: '인증 서버'},
    {key: 'signKey', label: '서명 키', kind: 'select', required: true, options: l => ids(l, 'keys-certificates').filter(x => x.startsWith('KEY-')), when: v => v.type === '인증 서버', section: '인증 서버'},
    {key: 'tokenType', label: '토큰 형식', kind: 'select', required: true, codeGroup: 'TOKEN_FORMAT', initial: 'JWT', when: v => v.type === '토큰 정책', section: '토큰 정책'},
    {key: 'ttl', label: 'Access 유효 시간', kind: 'number', unit: '초', required: true, min: 60, max: 86400, initial: '900', when: v => v.type === '토큰 정책', section: '토큰 정책'},
    {key: 'algorithm', label: '서명 알고리즘', kind: 'select', required: true, codeGroup: 'SIGN_ALGORITHM', initial: 'RS256', when: v => v.type === '토큰 정책' && v.tokenType === 'JWT', section: '토큰 정책', hint: 'none은 허용하지 않습니다.'},
    {key: 'audience', label: 'Audience', kind: 'multi', required: true, codeGroup: 'AUDIENCE', initial: 'jag-api', when: v => v.type === '토큰 정책', section: '토큰 정책'},
    {key: 'skew', label: '허용 시계 오차', kind: 'number', unit: '초', required: true, min: 0, max: 120, initial: '30', when: v => v.type === '토큰 정책', section: '토큰 정책'}
  ],
  actions: [
    {id: 'jwks', label: 'JWKS 확인', group: '점검', reason: false, help: '외부에 공개되는 서명 공개키(JWKS) 목록을 확인합니다.', effect: '현재 공개 중인 kid·알고리즘·만료일을 보여 줍니다.', appliesTo: r => r[2] === '인증 서버'},
    {id: 'token-test', label: '토큰 정책 시험', group: '점검', reason: false, help: '이 정책으로 발급될 토큰의 내용을 모의로 확인합니다(실제 발급 없음).', effect: '발급될 클레임·만료 시각을 보여 줍니다.', appliesTo: r => r[2] === '토큰 정책', fields: [{key: 'client', label: '시험 Client', kind: 'select', required: true, options: l => ids(l, 'clients')}]}
  ]
};

const keys: ScreenSpec = {
  editable: true,
  description: '토큰 서명 키와 TLS 인증서를 등록합니다. 개인키·비밀번호 원문은 저장 후 다시 볼 수 없습니다.',
  form: [
    {key: 'id', label: '키 ID', kind: 'id', column: 0, typeCode: v => (v.usage === 'JWT 서명' ? 'KEY' : v.usage ? 'CRT' : '')},
    nameField('인증서 이름'),
    {key: 'usage', label: '용도', kind: 'select', required: true, column: 2, fixedOnEdit: true, codeGroup: 'KEY_USAGE'},
    {key: 'algorithm', label: '알고리즘', kind: 'select', required: true, column: 3, codeGroup: 'KEY_ALGORITHM'},
    {key: 'privateKey', label: '개인키', kind: 'readonly', initial: '받지 않음 · 공개 인증서만 등록', when: v => ['호출자 신뢰 CA', '호출자 인증서', '대상 신뢰 CA'].includes(v.usage)},
    {key: 'file', label: '인증서·키 파일', kind: 'file', required: true, hint: 'PEM 또는 PKCS#12(.p12). 개인키 원문은 암호화 저장되고 화면에 다시 표시되지 않습니다.'},
    {key: 'passphrase', label: '파일 비밀번호', kind: 'secret', hint: 'PKCS#12 파일만 입력합니다. 저장하지 않습니다.'},
    {key: 'expires', label: '만료일', kind: 'readonly', column: 4, hint: '파일에서 자동으로 읽습니다.'}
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
    {id: 'revoke', label: '토큰 폐기', group: '폐기', danger: true, help: '유출이 의심되는 토큰 1건을 즉시 무효화합니다.', effect: '모든 인스턴스에서 이 토큰으로의 호출을 즉시 거부합니다.', blockedBy: r => (state(r) !== '유효' ? '이미 만료·폐기된 토큰입니다.' : '')},
    {id: 'revoke-client', label: 'Client 일괄 폐기', group: '폐기', danger: true, reauth: true, help: '이 토큰을 발급받은 Client의 유효 토큰을 모두 폐기합니다.', effect: '해당 Client의 모든 유효 토큰을 폐기합니다. Client는 새 토큰을 다시 발급받아야 합니다.'},
    {id: 'verify', label: '검증 시험', group: '점검', reason: false, help: '토큰 원문을 붙여 넣어 서명·만료·Scope를 확인합니다. 입력값은 저장하지 않습니다.', effect: '검증 결과를 보여 줍니다.', fields: [{key: 'token', label: '토큰 원문', kind: 'secret', required: true}, {key: 'issuer', label: '대상 issuer', kind: 'select', required: true, options: l => ids(l, 'auth-policies').filter(x => x.startsWith('ATH-'))}]}
  ]
};

/* ── API 정책 · 운영 ─────────────────────────────────────────── */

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
    {key: 'callbackAdapter', label: 'Callback Adapter', kind: 'select', options: l => ids(l, 'adapters-tgt'), when: v => v.type === '비동기', section: '결과 전달', hint: 'Callback으로 결과를 보낼 때만 선택합니다.'},
    {key: 'callbackUri', label: 'Callback URI', kind: 'text', maxLength: 2048, placeholder: '/callbacks/orders', when: v => v.type === '비동기' && !!v.callbackAdapter, required: true, pattern: /^\/[^\s]*$/, patternMessage: '/ 로 시작하는 경로를 입력하세요.', section: '결과 전달'},
    {key: 'resultTtl', label: '결과 보존 기간', kind: 'number', unit: 'ms', required: true, min: 60000, initial: '86400000', when: v => v.type === '비동기', section: '결과 전달'},
    {key: 'idempotency', label: '멱등 키', kind: 'select', required: true, codeGroup: 'IDEMPOTENCY_KEY', initial: 'X-Request-ID', when: v => v.type === '비동기', section: '결과 전달'}
  ],
  actions: [
    {id: 'callback-test', label: 'Callback 시험', group: '점검', reason: false, help: '샘플 결과를 Callback 대상에 모의 전송해 연결·인증·응답을 확인합니다(실제 업무 데이터 없음).', effect: '전송 결과와 응답 시간을 보여 줍니다.', appliesTo: r => r[2] === '비동기'},
    {id: 'validate', label: '정책 검증', group: '점검', reason: false, help: '이 정책을 참조하는 API와 함께 상한·시간 조건이 맞는지 확인합니다.', effect: '검증 결과와 영향 API를 보여 줍니다.'}
  ]
};

const notifications: ScreenSpec = {
  approval: true,
  editable: true,
  description: '장애·임계치 사건이 생기면 어느 수신 그룹에 알릴지 정합니다.',
  form: [
    {key: 'id', label: '규칙 ID', kind: 'id', column: 0, typeCode: () => 'ALT'},
    nameField('규칙 이름'),
    {key: 'event', label: '이벤트', kind: 'select', required: true, column: 2, codeGroup: 'ALERT_EVENT'},
    {key: 'group', label: '수신 그룹', kind: 'select', required: true, column: 3, options: l => distinct(l, 'notification-recipients', 1), hint: '전달 채널은 수신 그룹에 등록된 채널을 씁니다.'},
    {key: 'target', label: '대상', kind: 'select', required: true, options: l => ['전체 서버군', ...ids(l, 'adapters-tgt'), ...ids(l, 'apis')], initial: '전체 서버군', hint: '특정 TGT Adapter·API만 감시하려면 고르세요.'},
    useField,
    {key: 'threshold', label: '임계치', kind: 'number', required: true, min: 1, initial: '3', when: v => ['Health 연속 실패', '인증 실패 임계치', '응답 지연', '오류율 초과'].includes(v.event), hint: '응답 지연은 ms, 오류율은 %, 그 외는 횟수', section: '조건'},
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
    {key: 'owner', label: '담당자/팀', kind: 'text', required: true, maxLength: 80, column: 2, placeholder: '운영 담당'},
    useField,
    {key: 'channels', label: '전달 채널', kind: 'multi', required: true, codeGroup: 'ALERT_CHANNEL', section: '채널'},
    {key: 'slack', label: 'Slack Webhook URL', kind: 'secret', when: v => (v.channels || '').includes('Slack'), placeholder: 'https://hooks.slack.com/services/…', hint: '수정 시 비워 두면 기존 값을 유지합니다.', section: '채널'},
    {key: 'mattermost', label: 'Mattermost Webhook URL', kind: 'secret', when: v => (v.channels || '').includes('Mattermost'), placeholder: 'https://mattermost.corp.local/hooks/…', hint: '수정 시 비워 두면 기존 값을 유지합니다.', section: '채널'}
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
  description: '점검·장애 시 특정 Adapter·API의 호출을 일시적으로 막고, 정해진 응답을 돌려줍니다.',
  createVariants: [
    {label: '점검 등록', title: '점검 등록', preset: {type: '점검 제한'}},
    {label: '긴급 차단', title: '긴급 차단', preset: {type: '긴급 차단'}, danger: true}
  ],
  form: [
    {key: 'type', label: '통제 유형', kind: 'readonly', column: 2},
    {key: 'target', label: '대상', kind: 'select', required: true, options: l => [...ids(l, 'adapters-tgt'), ...ids(l, 'apis')], hint: 'TGT Adapter를 고르면 그 시스템으로 가는 모든 API가 막힙니다.'},
    {key: 'start', label: '시작 일시', kind: 'datetime', required: true, when: v => v.type === '점검 제한'},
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
    {id: 'reschedule', label: '예약 변경', group: '예약', help: '예약된 점검의 시작·종료 시각을 바꿉니다.', effect: '새 시각으로 예약을 바꿉니다.', blockedBy: r => (state(r) !== '예약' ? '예약 상태에서만 바꿀 수 있습니다.' : ''), fields: [{key: 'start', label: '새 시작 일시', kind: 'datetime', required: true}, {key: 'end', label: '새 종료 일시', kind: 'datetime', required: true}]},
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
    {id: 'stage', label: '변경 후보 저장', group: '반영', help: '검증된 패키지를 대상 환경의 변경 후보로 등록합니다. 승인·동기화 후 반영됩니다.', effect: '변경 후보를 만들고 승인 관리로 보냅니다.', blockedBy: r => (state(r) !== '검증 완료' ? '검증 완료된 패키지만 후보로 저장할 수 있습니다.' : '')}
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
    {
      id: 'resync',
      label: '재적재',
      group: '설정',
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
    }
  ]
};

/* ── API 신청 내역(A.6 REQ-05~09·REQ-DELETE): 본인 신청의 상태별 후속 조치 ── */
const requestState = (r: Row) => String(r[8] || '');
const apiRequests: ScreenSpec = {
  actions: [
    {
      id: 'go-apis',
      label: 'API 등록 관리로 이동',
      group: '신청 시작',
      reason: false,
      help: '등록·변경·사용 권한·해지 신청은 API 등록 관리에서 시작합니다. 신청 내역은 이미 낸 신청의 상태 관리용입니다.',
      effect: 'API 등록 관리 화면으로 이동합니다.',
      route: () => 'apis'
    },
    {
      id: 'go-approval',
      label: '승인 상세',
      group: '신청 시작',
      reason: false,
      help: '승인자가 보는 승인 상세(검증 결과·변경 전후 비교·처리 이력)로 이동합니다.',
      effect: '승인 관리 화면으로 이동합니다.',
      route: () => 'approvals'
    },
    {
      id: 'withdraw',
      label: '신청 취소',
      group: '신청 상태',
      danger: true,
      help: '아직 승인되지 않은 본인 신청을 철회합니다. 신청 기록은 보존되고 설정 후보는 초안으로 돌아갑니다.',
      effect: '신청 상태를 철회로 바꾸고 승인 대기 목록에서 뺍니다. 운영 설정은 바뀌지 않습니다.',
      blockedBy: r => (requestState(r) !== '승인 대기' ? `승인 대기 중인 신청만 취소할 수 있습니다(현재 ${requestState(r)}).` : '')
    },
    {
      id: 'resubmit',
      label: '재신청',
      group: '신청 상태',
      help: '반려 사유를 반영해 같은 설정 후보로 다시 신청합니다. 새 신청 ID가 만들어지고 반려된 신청 기록은 그대로 남습니다.',
      effect: '새 신청을 만들어 승인 대기로 보냅니다.',
      blockedBy: r => (requestState(r) !== '반려' ? '반려된 신청만 재신청할 수 있습니다. 내용을 고치려면 API 등록 관리의 해당 API에서 수정하세요.' : ''),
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

/* ── 설정 적용 이력(A.30 DEP-05~07): 이력은 바꾸지 않고 새 적용 세대로만 되돌린다 ── */
const latestDeployment = (lists: Lists) => Math.max(0, ...(lists['deployment-history'] || []).map(r => Number(r[1]) || 0));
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
      id: 'rollback',
      label: '롤백 요청',
      group: '되돌리기',
      danger: true,
      help: '이 버전의 설정으로 되돌리는 새 적용을 요청합니다. 기존 이력을 덮어쓰지 않고, 승인 후 새 설정 버전으로 모든 인스턴스에 재시작 없이 적용됩니다.',
      effect: '롤백 신청을 만들어 승인 관리로 보냅니다. 승인 전에는 운영 설정이 바뀌지 않습니다.',
      blockedBy: (r, l) =>
        r[5] !== '완료'
          ? '정상 완료된 적용으로만 되돌릴 수 있습니다.'
          : latestDeployment(l) && Number(r[1]) >= latestDeployment(l)
          ? `현재 운영 중인 버전(${r[1]})입니다. 되돌릴 이전 버전의 적용 이력을 선택하세요.`
          : '',
      fields: [{key: 'checked', label: '이후 버전에서 바뀐 설정이 함께 되돌아가는 영향 범위를 확인했습니다', kind: 'check', required: true}]
    },
    {
      id: 'cancel',
      label: '예약 취소',
      group: '되돌리기',
      help: '아직 실행되지 않은 예약 적용을 취소합니다. 실행이 시작된 적용은 취소할 수 없습니다.',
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

export const recordSpecs: Readonly<Record<string, ScreenSpec>> = {
  instances,
  clients,
  scopes,
  'auth-policies': authPolicies,
  'keys-certificates': keys,
  tokens,
  'communication-policies': communication,
  notifications,
  'notification-recipients': recipients,
  'service-controls': serviceControls,
  'transaction-logs': transactions,
  'config-transfer': transfer,
  'api-requests': apiRequests,
  'deployment-history': deployments,
  'role-groups': roleGroups
};
export type {ActionSpec};
