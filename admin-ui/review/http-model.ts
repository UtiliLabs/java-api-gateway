/**
 * HTTP/HTTPS 통신 설정 세부 값(04 U79 · 02 4.02~4.04 · core-engine-design §2.2.0) 검토 모델.
 *
 * 책임: HTTP Server(수신 리스너)와 HTTP Client(송신 대상) 설정의 요청 한도·요청 허용 조건, 연결 풀·단계별 제한 시간·
 * 대상 서버 분배·상태 확인(Health)·송신 인증 입력을 한 형식으로 정의한다. 화면·엑셀·승인 적용 재검증이 같은 함수
 * ({@link validateHttp})를 쓰고, 서버도 같은 규칙으로 다시 검증한다.
 * 경계: 전송 보안(HTTP/HTTPS/mTLS·인증서)은 `tls-policy`가, 재시도·비동기·거래별 타임아웃은 [통신·비동기 관리]와
 * 거래가 가진다. 이 모델은 값 형식만 본다(실제 연결·DNS·TLS 검사는 서버 transport와 접속 테스트가 한다).
 * 시간은 ms(주기만 초), 크기는 바이트다. 빈 제한 시간은 '통신 정책 상속'이다(0은 상속이 아니며 거절).
 */
export type HttpVersion = 'HTTP1' | 'HTTP2';
export type HttpHealth = 'NONE' | 'CONNECT' | 'HTTP';
export type SendAuth = 'NONE' | 'FORWARD' | 'API_KEY' | 'BASIC' | 'OAUTH';
/** 요청 허용 조건 한 줄: 값 추출 항목 하나와 허용값 목록(쉼표 구분, 같은 항목 안 OR · 줄끼리 AND). */
export interface AllowRule {
  item: string;
  values: string;
}
export interface HttpFields {
  /** 지원 HTTP 버전(공통 코드 HTTP_VERSION). HTTP/2는 HTTPS(ALPN)에서만 협상된다. */
  version: HttpVersion;
  /** Server: 요청 본문 최대 크기(바이트). 넘으면 본문을 읽기 전에 413으로 거절한다. */
  maxBodyBytes: string;
  /** Server: 요청 헤더 전체 최대 크기(바이트). 넘으면 431로 거절한다. */
  maxHeaderBytes: string;
  /** Server·Client 공통: 유휴 연결 유지 시간(초). Server는 Keep-Alive 종료, Client는 풀 연결 반납. */
  idleSeconds: string;
  /** Server: 허용 IP/CIDR(한 줄에 하나, 비우면 전체 허용 — 거래 인증·인가는 그대로 적용). */
  allowCidrs: string;
  /** Server: 요청 허용 조건(선택). 비어 있으면 미사용. 거래별 호출 권한과 별개인 Adapter 공통 수신 조건이다. */
  allowRules: AllowRule[];
  /** Client: 연결 제한 시간(ms, 빈 값 = 통신 정책 상속). */
  connectMs: string;
  /** Client: 응답 읽기 제한 시간(ms, 빈 값 = 통신 정책 상속). 전체 제한은 설정의 `timeout`. */
  readMs: string;
  /** Client: 대상 서버별 최대 연결 수(연결 풀). */
  poolPerServer: string;
  /** Client: 풀에서 연결을 얻기까지 기다리는 최대 시간(ms). 넘으면 미송신으로 거절한다. */
  acquireMs: string;
  /** Client: 대상 서버 분배(공통 코드 TARGET_BALANCE). */
  balance: 'ROUND_ROBIN' | 'FAILOVER';
  /** Client: 상태 확인 방식(공통 코드 HTTP_HEALTH). 미사용이면 실거래 실패만으로 서버를 일시 제외한다. */
  health: HttpHealth;
  /** HTTP 검사 경로('/'로 시작, 대상 서버 주소 뒤에 붙는다). */
  healthPath: string;
  /** HTTP 검사 Method: GET 또는 HEAD. */
  healthMethod: 'GET' | 'HEAD';
  /** HTTP 검사 정상 응답 코드(예: 200-299 또는 200,204). */
  healthCodes: string;
  /** 검사 주기(초). 검사 제한 시간보다 길어야 한다. */
  healthIntervalSec: string;
  /** 검사 제한 시간(ms). */
  healthTimeoutMs: string;
  /** 연속 실패 횟수: 이 횟수만큼 연속 실패하면 그 서버를 분배에서 뺀다(복구도 같은 횟수 연속 성공). */
  healthFailures: string;
  /** Client: 송신 인증 방식(공통 코드 SEND_AUTH). mTLS는 전송 보안에서 정한다. */
  auth: SendAuth;
  /** 원본 전달: 호출자 요청에서 대상에 그대로 넘길 인증 Header 이름(쉼표 구분). */
  forwardHeaders: string;
  /** API Key: 키를 담을 Header 이름. */
  apiKeyHeader: string;
  /** Basic: 사용자명(비밀번호는 secretRef). */
  basicUser: string;
  /** 외부 OAuth: 등록된 HTTPS token endpoint. */
  oauthTokenUrl: string;
  /** 외부 OAuth: Client ID. */
  oauthClientId: string;
  /** 외부 OAuth: Scope(공백 구분, 선택). */
  oauthScope: string;
  /** API Key 값·Basic 비밀번호·OAuth Client Secret의 [키·인증서 관리] 보호 비밀 ID(원문은 화면에 다시 보이지 않음). */
  secretRef: string;
}

/** 권장 기본값. 수신·송신 공통 형식이며 저장 시 {@link normalizedHttp}가 반대 방향 값을 지운다. */
export const defaultHttp = (): HttpFields => ({
  version: 'HTTP1',
  maxBodyBytes: '10485760',
  maxHeaderBytes: '16384',
  idleSeconds: '60',
  allowCidrs: '',
  allowRules: [],
  connectMs: '',
  readMs: '',
  poolPerServer: '50',
  acquireMs: '1000',
  balance: 'ROUND_ROBIN',
  health: 'NONE',
  healthPath: '/health',
  healthMethod: 'GET',
  healthCodes: '200-299',
  healthIntervalSec: '10',
  healthTimeoutMs: '2000',
  healthFailures: '3',
  auth: 'NONE',
  forwardHeaders: 'Authorization',
  apiKeyHeader: 'X-API-Key',
  basicUser: '',
  oauthTokenUrl: '',
  oauthClientId: '',
  oauthScope: '',
  secretRef: ''
});

const SERVER_KEYS: readonly (keyof HttpFields)[] = ['version', 'maxBodyBytes', 'maxHeaderBytes', 'idleSeconds', 'allowCidrs', 'allowRules'];
/** 방향·방식에 해당하는 값만 남긴다(수신에 풀·Health·인증 값을 저장하지 않고, 쓰지 않는 Health·인증 세부를 비운다). */
export function normalizedHttp(source: boolean, h: HttpFields): HttpFields {
  const d = defaultHttp();
  const out = {...d, ...h, allowRules: (h.allowRules || []).filter(r => r.item || r.values.trim())};
  if (source) {
    for (const k of Object.keys(d) as (keyof HttpFields)[]) if (!SERVER_KEYS.includes(k)) (out as Record<string, unknown>)[k] = d[k];
    return out;
  }
  out.allowCidrs = '';
  out.allowRules = [];
  out.maxBodyBytes = d.maxBodyBytes;
  out.maxHeaderBytes = d.maxHeaderBytes;
  if (out.health !== 'HTTP') Object.assign(out, {healthPath: d.healthPath, healthMethod: d.healthMethod, healthCodes: d.healthCodes});
  if (out.health === 'NONE') Object.assign(out, {healthIntervalSec: d.healthIntervalSec, healthTimeoutMs: d.healthTimeoutMs, healthFailures: d.healthFailures});
  if (out.auth !== 'FORWARD') out.forwardHeaders = d.forwardHeaders;
  if (out.auth !== 'API_KEY') out.apiKeyHeader = d.apiKeyHeader;
  if (out.auth !== 'BASIC') out.basicUser = '';
  if (out.auth !== 'OAUTH') Object.assign(out, {oauthTokenUrl: '', oauthClientId: '', oauthScope: ''});
  if (out.auth === 'NONE' || out.auth === 'FORWARD') out.secretRef = '';
  return out;
}

const int = (v: string, min: number, max: number) => /^\d+$/.test(v.trim()) && Number(v) >= min && Number(v) <= max;
const optInt = (v: string, min: number, max: number) => !v.trim() || int(v, min, max);
const header = /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,64}$/;
const cidr = /^(\d{1,3})(\.\d{1,3}){3}(\/(\d|[12]\d|3[0-2]))?$|^[0-9a-f:]+(\/\d{1,3})?$/i;
/** 정상 응답 코드 표기: '200-299' 또는 '200,204'(100~599). */
export function validCodes(v: string): boolean {
  return v
    .split(',')
    .map(x => x.trim())
    .every(x => {
      const m = /^(\d{3})(?:-(\d{3}))?$/.exec(x);
      return !!m && Number(m[1]) >= 100 && Number(m[2] || m[1]) <= 599 && Number(m[1]) <= Number(m[2] || m[1]);
    });
}

/**
 * HTTP 통신 설정 세부 값 검증. 첫 오류 문장을 돌려주고 정상이면 null.
 * @param source true면 Server(수신), false면 Client(송신)
 * @param endpoint Client면 대상 서버 목록(https 여부로 HTTP/2·OAuth 조건을 본다)
 * @param extractions 요청 허용 조건에 쓸 수 있는 [값 추출 관리] 항목 ID
 */
export function validateHttp(source: boolean, endpoint: string, h: HttpFields | undefined, extractions?: readonly string[]): string | null {
  if (!h) return null; // U79 이전 저장값은 권장 기본값으로 해석한다.
  if (!['HTTP1', 'HTTP2'].includes(h.version)) return 'HTTP 버전을 선택하세요.';
  if (!int(h.idleSeconds, 1, 3600)) return '유휴 연결 유지 시간은 1~3600초입니다.';
  if (source) {
    if (!int(h.maxBodyBytes, 1024, 1073741824)) return '요청 본문 최대 크기는 1KB~1GB(바이트)입니다.';
    if (!int(h.maxHeaderBytes, 1024, 65536)) return '요청 헤더 최대 크기는 1KB~64KB(바이트)입니다.';
    const bad = h.allowCidrs.split('\n').map(x => x.trim()).filter(Boolean).find(x => !cidr.test(x));
    if (bad) return `허용 IP/CIDR 형식이 아닙니다: ${bad}`;
    if (h.allowRules.length > 8) return '요청 허용 조건은 8줄까지입니다.';
    const seen = new Set<string>();
    for (const r of h.allowRules) {
      if (!r.item) return '요청 허용 조건의 항목을 고르세요.';
      if (extractions && !extractions.includes(r.item)) return `요청 허용 조건 항목 ${r.item}이(가) [값 추출 관리]에 없습니다.`;
      if (seen.has(r.item)) return `요청 허용 조건 항목 ${r.item}이(가) 중복되었습니다. 허용값은 한 줄에 쉼표로 나열하세요.`;
      seen.add(r.item);
      const vals = r.values.split(',').map(x => x.trim());
      if (!vals.length || vals.some(x => !x) || new Set(vals).size !== vals.length) return `요청 허용 조건 ${r.item}: 허용값을 쉼표로 구분해 중복 없이 입력하세요.`;
    }
    return null;
  }
  const https = /^https:\/\//i.test(endpoint.trim());
  if (h.version === 'HTTP2' && !https) return 'HTTP/2는 https:// 대상 서버에서만 쓸 수 있습니다.';
  if (!optInt(h.connectMs, 100, 60000)) return '연결 제한 시간은 100~60000ms이며, 비우면 통신 정책을 따릅니다.';
  if (!optInt(h.readMs, 100, 600000)) return '응답 읽기 제한 시간은 100~600000ms이며, 비우면 통신 정책을 따릅니다.';
  if (!int(h.poolPerServer, 1, 1000)) return '대상 서버별 최대 연결 수는 1~1000입니다.';
  if (!int(h.acquireMs, 0, 60000)) return '연결 획득 대기는 0~60000ms입니다.';
  if (!['ROUND_ROBIN', 'FAILOVER'].includes(h.balance)) return '대상 서버 분배 방식을 선택하세요.';
  if (!['NONE', 'CONNECT', 'HTTP'].includes(h.health)) return '상태 확인 방식을 선택하세요.';
  if (h.health !== 'NONE') {
    if (!int(h.healthIntervalSec, 1, 3600) || !int(h.healthTimeoutMs, 100, 60000) || !int(h.healthFailures, 1, 10))
      return '상태 확인 주기는 1~3600초, 제한 시간은 100~60000ms, 연속 실패 횟수는 1~10입니다.';
    if (Number(h.healthIntervalSec) * 1000 <= Number(h.healthTimeoutMs)) return '상태 확인 주기는 제한 시간보다 길어야 합니다.';
    if (h.health === 'HTTP') {
      if (!/^\/[^\s?#]*(\?[^\s#]*)?$/.test(h.healthPath) || h.healthPath.length > 256) return '검사 경로는 /로 시작하는 256자 이하 경로로 입력하세요.';
      if (!['GET', 'HEAD'].includes(h.healthMethod)) return '검사 Method는 GET 또는 HEAD입니다.';
      if (!validCodes(h.healthCodes)) return '정상 응답 코드는 200-299 또는 200,204 형식으로 입력하세요.';
    }
  }
  if (!['NONE', 'FORWARD', 'API_KEY', 'BASIC', 'OAUTH'].includes(h.auth)) return '송신 인증 방식을 선택하세요.';
  if (h.auth === 'FORWARD') {
    const hs = h.forwardHeaders.split(',').map(x => x.trim());
    if (!hs.length || hs.some(x => !header.test(x))) return '원본 전달 Header 이름을 쉼표로 구분해 입력하세요.';
  }
  if (h.auth === 'API_KEY' && !header.test(h.apiKeyHeader.trim())) return 'API Key Header 이름을 입력하세요.';
  if (h.auth === 'BASIC' && (!h.basicUser.trim() || h.basicUser.length > 128 || h.basicUser.includes(':'))) return 'Basic 사용자명을 입력하세요(콜론 사용 불가, 128자 이하).';
  if (h.auth === 'OAUTH') {
    if (!/^https:\/\/[^\s/]+\/\S*$/i.test(h.oauthTokenUrl.trim())) return '외부 OAuth token endpoint는 https:// 주소로 입력하세요.';
    if (!h.oauthClientId.trim() || h.oauthClientId.length > 128) return '외부 OAuth Client ID를 입력하세요.';
    if (!https) return '외부 OAuth 송신 인증은 https:// 대상 서버에서만 쓸 수 있습니다(토큰 노출 방지).';
  }
  if (['API_KEY', 'BASIC', 'OAUTH'].includes(h.auth) && !/^[A-Za-z0-9_.:-]{1,128}$/.test(h.secretRef)) return '송신 인증 비밀을 [키·인증서 관리]에서 골라 지정하세요.';
  if (h.auth === 'API_KEY' && !https) return 'API Key 송신 인증은 https:// 대상 서버에서만 쓸 수 있습니다(키 노출 방지).';
  if (h.auth === 'BASIC' && !https) return 'Basic 송신 인증은 https:// 대상 서버에서만 쓸 수 있습니다(비밀번호 노출 방지).';
  return null;
}

/** 상세 표시용 요약 문장 [이름, 값]. 비밀은 자산 ID만 보인다. */
export function httpFacts(source: boolean, h: HttpFields): (readonly [string, string])[] {
  const ver = h.version === 'HTTP2' ? 'HTTP/1.1 · HTTP/2' : 'HTTP/1.1';
  if (source) {
    const rules = h.allowRules.length ? h.allowRules.map(r => `${r.item} ∈ {${r.values}}`).join(' 그리고 ') : '미사용';
    return [
      ['요청 본문 최대 크기', `${Number(h.maxBodyBytes).toLocaleString()} 바이트`],
      ['요청 헤더 최대 크기', `${Number(h.maxHeaderBytes).toLocaleString()} 바이트`],
      ['유휴 연결 종료', `${h.idleSeconds}초`],
      ['HTTP 버전', ver],
      ['허용 IP/CIDR', h.allowCidrs.split('\n').map(x => x.trim()).filter(Boolean).join(', ') || '전체 허용 (거래 인증·인가 적용)'],
      ['요청 허용 조건', rules]
    ];
  }
  const inherit = (v: string) => (v ? `${v}ms` : '통신 정책 상속');
  const authText: Record<SendAuth, string> = {
    NONE: '없음',
    FORWARD: `원본 전달 · ${h.forwardHeaders}`,
    API_KEY: `API Key · ${h.apiKeyHeader} · 비밀 ${h.secretRef || '미지정'}`,
    BASIC: `Basic · ${h.basicUser || '미지정'} · 비밀 ${h.secretRef || '미지정'}`,
    OAUTH: `외부 OAuth · ${h.oauthTokenUrl || '미지정'} · Client ${h.oauthClientId || '미지정'}${h.oauthScope ? ' · Scope ' + h.oauthScope : ''} · 비밀 ${h.secretRef || '미지정'}`
  };
  return [
    ['연결 제한 시간', inherit(h.connectMs)],
    ['응답 읽기 제한 시간', inherit(h.readMs)],
    ['HTTP 버전', ver],
    ['대상 서버별 최대 연결 수', `${h.poolPerServer}개`],
    ['연결 획득 대기', `${h.acquireMs}ms`],
    ['유휴 연결 반납', `${h.idleSeconds}초`],
    ['대상 서버 분배', h.balance === 'FAILOVER' ? '주 서버 우선 (장애 시 다음)' : '순환 분배'],
    [
      '상태 확인 방식',
      h.health === 'NONE'
        ? '미사용 (실거래 실패로만 일시 제외)'
        : (h.health === 'HTTP' ? `HTTP ${h.healthMethod} ${h.healthPath} · 정상 ${h.healthCodes}` : 'TCP 연결') +
          ` · ${h.healthIntervalSec}초마다 · 제한 ${h.healthTimeoutMs}ms · ${h.healthFailures}회 연속 실패 시 제외`
    ],
    ['송신 인증 방식', authText[h.auth]]
  ];
}
