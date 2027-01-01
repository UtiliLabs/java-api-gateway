/** 설계 검토용 가상 응답 설정과 판정표. 실제 송수신이나 인가는 수행하지 않는다. */
// 검토 세션의 Client 행별 권한이다. 변경 후보와 승인·적용한 값을 분리한다.
const grants = new WeakMap<readonly string[], {active: boolean; pending?: boolean}>();
/** 표본 초기 권한과 적용된 변경만 거래 등록·Client 상세에 공유한다. */
export function virtualClientAllowed(row: readonly string[]) {
  return grants.get(row)?.active ?? ['CLI-SHOP-001', 'CLI-ERP-001'].includes(row[0]);
}
/** 행을 편집해도 기존 실효 권한을 유지한다. 신규 등록·복사등록은 기본 차단한다. */
export function stageVirtualGrant(row: readonly string[], previous: readonly string[] | undefined, allow: boolean) {
  grants.set(row, {active: !!previous && virtualClientAllowed(previous), pending: allow});
}
/** 실제 적용 이벤트가 온 행만 변경한다. */
export function applyVirtualGrant(row: readonly string[]) {
  const grant = grants.get(row);
  if (grant?.pending !== undefined) grants.set(row, {active: grant.pending});
}

export type RuntimeMode = 'DEV' | 'TEST' | 'PROD';
export type VirtualRule = {item: string; equals: string; response: VirtualBody};
export type VirtualBody = {
  status: string;
  headers: string;
  contentType: string;
  charset: string;
  body: string;
  delayMs: string;
  timeout: boolean;
  bindings: {item: string; field: string}[];
};
export type VirtualConfig = {enabled: boolean; clients: string[]; defaultResponse: VirtualBody; rules: VirtualRule[]};
export type VirtualAuthority = {
  registered?: RuntimeMode;
  runtime?: RuntimeMode;
  trusted: boolean;
  groupAllowed: boolean;
  allNodesMatch: boolean;
  generationValid: boolean;
};
export const runtimeMode = (env: string): RuntimeMode | undefined =>
  env === '개발' ? 'DEV' : env === '검증' ? 'TEST' : env === '운영' ? 'PROD' : undefined;
export const newBody = (): VirtualBody => ({
  status: '200',
  headers: '',
  contentType: 'application/json',
  charset: 'UTF-8',
  body: '{"result":"OK"}',
  delayMs: '0',
  timeout: false,
  bindings: []
});
export const newVirtual = (): VirtualConfig => ({enabled: false, clients: [], defaultResponse: newBody(), rules: []});
const bytes = (s: string) => new TextEncoder().encode(s).length;
const safeId = (s: string) => /^[A-Za-z0-9_.:-]{1,64}$/.test(s);
const forbidden =
  /^(authorization|proxy-authorization|proxy-authenticate|www-authenticate|cookie|set-cookie|connection|keep-alive|transfer-encoding|te|trailer|upgrade|host|content-length|content-type|content-encoding|cache-control|x-jag-virtual-response)$/i;
export function virtualGate(a: VirtualAuthority): string | null {
  if (a.trusted !== true || !a.registered || !a.runtime || a.registered !== a.runtime)
    return '실행 모드 또는 등록 정보 확인 필요';
  if (a.runtime !== 'DEV' && a.runtime !== 'TEST') return '운영 서버에서는 가상 응답을 허용하지 않습니다.';
  if (a.groupAllowed !== true) return '서버군 가상 응답 허용 설정이 OFF입니다.';
  if (a.allNodesMatch !== true || a.generationValid !== true) return '대상 노드의 모드 또는 적용 버전 확인 필요';
  return null;
}
export function validateBody(b: VirtualBody, method = 'POST'): string | null {
  if (
    !b ||
    typeof b !== 'object' ||
    !['status', 'headers', 'contentType', 'charset', 'body', 'delayMs'].every(k => typeof (b as any)[k] === 'string') ||
    typeof b.timeout !== 'boolean' ||
    !Array.isArray(b.bindings) ||
    b.bindings.some(x => !x || typeof x.item !== 'string' || typeof x.field !== 'string')
  )
    return '응답 필드 형식 오류';
  if (!/^[2-5]\d\d$/.test(b.status)) return 'HTTP 상태 코드는 200~599입니다.';
  if (!['application/json', 'text/plain', 'application/xml'].includes(b.contentType) || b.charset !== 'UTF-8')
    return '현재 미리보기에서 지원하는 MIME/인코딩을 확인하세요.';
  if (!/^\d+$/.test(b.delayMs) || Number(b.delayMs) > 30000) return '지연은 0~30,000ms 정수입니다.';
  if (bytes(b.body) > 1048576 || bytes(b.headers) > 16384) return '응답 크기 상한 초과';
  if ((['204', '205', '304'].includes(b.status) || method === 'HEAD') && (b.body || b.bindings.length))
    return 'Body가 허용되지 않는 응답입니다.';
  const headers = b.headers ? b.headers.split('\n') : [],
    names = new Set<string>();
  if (headers.length > 32) return 'Header는 최대 32개입니다.';
  for (const row of headers) {
    const m = /^([!#$%&'*+.^_`|~0-9A-Za-z-]+):[ ]*(.*)$/.exec(row);
    if (!m || forbidden.test(m[1]) || names.has(m[1].toLowerCase()) || /[\x00-\x1f\x7f]/.test(m[2]))
      return '보호 Header, 중복 또는 잘못된 Header입니다.';
    names.add(m[1].toLowerCase());
  }
  if (b.bindings.length > 32) return '동적 값 설정은 최대 32개입니다.';
  if (b.contentType === 'application/json' && b.body) {
    try {
      JSON.parse(b.body);
    } catch {
      return 'JSON 형식을 확인하세요.';
    }
  }
  if (b.bindings.length) {
    let parsed: any;
    try {
      parsed = JSON.parse(b.body);
    } catch {
      return '동적 값 설정은 JSON 객체에 적용합니다.';
    }
    if (b.contentType !== 'application/json' || !parsed || Array.isArray(parsed) || typeof parsed !== 'object')
      return '동적 값 설정은 JSON 객체에 적용합니다.';
    const fields = new Set<string>();
    for (const x of b.bindings) {
      if (
        !safeId(x.item) ||
        !safeId(x.field) ||
        ['__proto__', 'constructor', 'prototype'].includes(x.field) ||
        fields.has(x.field) ||
        !Object.prototype.hasOwnProperty.call(parsed, x.field) ||
        (typeof parsed[x.field] === 'object' && parsed[x.field] !== null)
      )
        return '등록 항목과 기존 JSON scalar 목적지를 확인하세요.';
      fields.add(x.field);
    }
  }
  return null;
}
/** 실제 거래의 수신 방식 제약을 가상 응답에서도 유지한다(VR-03). */
export function virtualFlow(source: string, transfer: string, processing: string) {
  if (source === 'HTTP') {
    if (transfer === 'GENERAL' && processing === 'ASYNC')
      return {kind: 'async', help: '저장 후 202 접수 · 아래 설정은 최종 결과입니다. 결과 조회 또는 등록된 비운영 Callback으로 전달합니다.'};
    if (processing === 'SYNC' && ['GENERAL', 'UPLOAD', 'DOWNLOAD'].includes(transfer))
      return {kind: 'http', help: transfer === 'GENERAL' ? '동기 응답을 바로 반환합니다.' :
        transfer === 'UPLOAD' ? '파일은 스트림 검사 후 폐기하고 설정한 응답을 반환합니다.' : '실제 파일에 접근하지 않고 설정한 표본 본문을 반환합니다.'};
  }
  if (transfer !== 'GENERAL' || processing !== 'SYNC') return null;
  if (source === 'TCP') return {kind: 'tcp', help: '같은 TCP 연결에 응답 전문을 반환합니다. 메시징 대상의 접수 확인은 지정된 확인 전문을 사용합니다.'};
  if (source === 'KAFKA' || source === 'RABBITMQ')
    return {kind: 'message', help: '모의 성공을 기록한 뒤에만 ' +
      (source === 'KAFKA' ? '연속 완료 offset을 commit합니다.' : '수신 채널에 ACK를 보냅니다.') +
      ' 실패는 재시도·격리 정책을 따릅니다. 본문은 별도로 발행하지 않습니다.'};
  return null;
}

/** 서버군·Client 권위와 수신 방식, 기본 응답 및 조건별 응답을 함께 검증한다. */
export function validateVirtual(
  v: VirtualConfig | undefined,
  a: VirtualAuthority,
  source: string,
  transfer: string,
  processing: string,
  method: string,
  clientIds: readonly string[]
): string | null {
  if (v === undefined) return null; // legacy absence only; actual typed decode rejects malformed values
  if (
    !v ||
    typeof v.enabled !== 'boolean' ||
    !Array.isArray(v.clients) ||
    !Array.isArray(v.rules) ||
    !v.defaultResponse
  )
    return '가상 응답 설정 형식 오류';
  if (v.enabled) {
    const e = virtualGate(a);
    if (e) return e;
    if (!virtualFlow(source, transfer, processing))
      return '이 전송 유형의 가상 응답 계약을 확인할 수 없습니다.';
    if (
      !v.clients.length ||
      new Set(v.clients).size !== v.clients.length ||
      v.clients.some(x => typeof x !== 'string' || !clientIds.includes(x))
    )
      return '허용된 개발·테스트 Client를 선택하세요.';
  }
  if (v.rules.length > 32) return '조건별 응답은 최대 32개입니다.';
  const check = (b: VirtualBody) =>
    validateBody(b, source === 'HTTP' ? method : '') ||
    (v.enabled && source !== 'HTTP' && b.headers ? 'HTTP 이외 수신 거래는 응답 Header를 비워 주세요.' : null);
  const seen = new Set<string>();
  for (const r of v.rules) {
    if (!r || typeof r.item !== 'string' || typeof r.equals !== 'string' || !r.response) return '응답 조건 형식 오류';
    const k = JSON.stringify([r.item, r.equals]);
    if (!safeId(r.item) || !r.equals || seen.has(k)) return '조건 항목·비교값·중복을 확인하세요.';
    seen.add(k);
    const e = check(r.response);
    if (e) return e;
  }
  return check(v.defaultResponse);
}
/** Sample-only pure response generation, does not run Gateway or send a request. */
export function previewVirtual(v: VirtualConfig, sample: Record<string, unknown>, method = 'POST') {
  const b =
    v.rules.find(r => Object.prototype.hasOwnProperty.call(sample, r.item) && sample[r.item] === r.equals)?.response ||
    v.defaultResponse;
  const e = validateBody(b, method);
  if (e) throw Error(e);
  let body = b.body;
  if (b.bindings.length) {
    const value = JSON.parse(body);
    for (const x of b.bindings) {
      if (!Object.prototype.hasOwnProperty.call(sample, x.item)) throw Error('요청 추출 항목 값 없음: ' + x.item);
      const scalar = sample[x.item];
      if (typeof scalar === 'number' && !Number.isFinite(scalar)) throw Error('유한 숫자만 허용');
      if (scalar !== null && !['string', 'number', 'boolean'].includes(typeof scalar)) throw Error('scalar 값만 허용');
      if (value[x.field] !== null && typeof value[x.field] !== typeof scalar)
        throw Error('요청값과 JSON 목적지의 타입 불일치');
      value[x.field] = scalar;
    }
    body = JSON.stringify(value);
  }
  if (bytes(body) > 1048576) throw Error('응답 크기 상한 초과');
  return {
    status: b.timeout ? '모의 Timeout' : b.status,
    headers: [b.headers, 'X-JAG-Virtual-Response: true', 'Cache-Control: no-store'].filter(Boolean).join('\n'),
    body: b.timeout ? '' : body,
    delayMs: b.delayMs
  };
}
/** 접수·최종 결과·원천 완료를 분리해 표시한다. 미리보기는 저장, ACK, Callback을 실행하지 않는다. */
export function previewFlow(v: VirtualConfig, sample: Record<string, unknown>, method: string,
  source: string, transfer: string, processing: string) {
  const flow = virtualFlow(source, transfer, processing);
  if (!flow) throw Error('수신 설정과 처리 방식을 확인하세요.');
  const result = previewVirtual(v, sample, source === 'HTTP' ? method : '');
  if (flow.kind === 'http') return result;
  if (flow.kind === 'async') return {접수: '202 · 접수 저장 후 작업 ID 반환', 최종결과: result};
  const ok = /^2[0-9]{2}$/.test(result.status);
  const completion = flow.kind === 'tcp' ? (ok ? '응답 전문 또는 접수 확인 전문' : '오류 전문 또는 연결 종료') :
    ok ? (source === 'KAFKA' ? '성공 기록 후 연속 완료 offset commit' : '성공 기록 후 같은 채널 ACK') : '완료 보류 · 재시도 또는 격리';
  return {모의결과: result.status, 지연ms: result.delayMs, 표본본문: result.body, 원천처리: completion};
}

/** Decision table only. It models checks; it is NOT the Gateway execution engine. */
export function virtualBranch(
  enabled: unknown,
  a: VirtualAuthority,
  authenticated: boolean,
  apiGranted: boolean,
  virtualGranted: boolean,
  clientEnvironmentMatches: boolean
): 'REAL' | 'VIRTUAL' | 'DENY' {
  if (authenticated !== true || apiGranted !== true || typeof enabled !== 'boolean') return 'DENY';
  if (!enabled) return 'REAL';
  return !virtualGate(a) && virtualGranted === true && clientEnvironmentMatches === true ? 'VIRTUAL' : 'DENY';
}
