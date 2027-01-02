/** Stage A only: non-secret example data for the five policy editors. No CEL/HTTP/runtime implementation. */
import {codeName} from '../src/shared/codes/built-in-codes';

export type PolicyRoute =
  'value-extraction' | 'value-validation' | 'value-assignment' | 'response-mapping' | 'traffic-control';
export const policyRoutes: PolicyRoute[] = [
  'value-extraction',
  'value-validation',
  'value-assignment',
  'response-mapping',
  'traffic-control'
];
export const isPolicy = (s: string): s is PolicyRoute => policyRoutes.includes(s as PolicyRoute);
export type Fields = Record<string, string>;
export interface PolicyDraft {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  direction: string;
  fields: Fields;
  rules: Fields[];
  reason: string;
  sample: string;
  expected: string;
  example: boolean;
}
/** 메뉴마다 다른 ID·이름 항목 이름. 목록 열·상세·입력 화면·오류 문구가 함께 쓴다. */
export const policyIdLabels: Record<PolicyRoute, readonly [string, string]> = {
  'value-extraction': ['항목 ID', '항목 이름'],
  'value-validation': ['규칙 ID', '규칙 이름'],
  'value-assignment': ['정책 ID', '정책 이름'],
  'response-mapping': ['정책 ID', '정책 이름'],
  'traffic-control': ['정책 ID', '정책 이름']
};
export const labels: Record<PolicyRoute, string> = {
  'value-extraction': '값 추출 항목',
  'value-validation': '값 검증 규칙',
  'value-assignment': '값 설정 정책',
  'response-mapping': '응답 코드 정책',
  'traffic-control': '호출량·부하 정책'
};
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
export const ruleDefaults = (kind: PolicyRoute): Fields =>
  kind === 'value-extraction'
    ? {
        source: 'Header',
        selector: '',
        encoding: 'UTF-8',
        namespace: '',
        offset: '0',
        length: '1',
        unit: '문자',
        delimiter: ',',
        index: '1',
        escape: '',
        quote: '',
        missing: '다음 위치',
        multiple: '오류'
      }
    : kind === 'value-validation'
      ? {
          commands: '',
          item: '',
          condition: '필수',
          allowed: '',
          dataType: '문자열',
          exact: '',
          min: '0',
          max: '80',
          unit: '문자',
          regex: '',
          logic: '모두 만족 (AND)',
          terms: '',
          whenItem: '',
          whenOp: '같음',
          whenValue: '',
          expression: '',
          errorCode: '',
          message: ''
        }
      : kind === 'value-assignment'
        ? {
            destination: 'HTTP Header',
            selector: '',
            action: 'SET',
            source: '등록 항목',
            item: '',
            fixed: '',
            condition: '',
            conflict: '실패'
          }
        : kind === 'response-mapping'
          ? {stage: '대상 응답', original: '', final: '', internal: '', message: '', headers: ''}
          : {};
export function newPolicy(
  kind: PolicyRoute,
  id = '',
  name = '',
  direction = '요청',
  source?: PolicyDraft
): PolicyDraft {
  if (source) return {...copy(source), id, name, reason: '', example: source.example};
  const fields: Fields =
    kind === 'value-extraction'
      ? {type: '문자열', maxLength: '80', required: '선택', sensitivity: '일반', purpose: '검증', override: '상속'}
      : kind === 'value-validation'
        ? {cost: codeName('VALIDATION_POLICY','DEFAULT_COST'), commandItem: '', sampleProtocol: 'HTTP'}
        : kind === 'value-assignment'
          ? {base: '안전 기본 전달', transfer: '일반 HTTP'}
          : kind === 'response-mapping'
            ? {
                kind: '응답 코드 정책',
                scope: '시스템',
                target: '',
                inherit: '',
                language: 'ko-KR',
                template: '',
                variables: '',
                status: '400',
                method: 'GET',
                transfer: '일반 HTTP'
              }
            : {
                scope: '시스템',
                target: '',
                shared: '',
                rate: '100',
                minute: '6000',
                burst: '100',
                daily: '',
                monthly: '',
                timezone: 'Asia/Seoul',
                local: '60',
                global: '100',
                queue: '100',
                wait: '500',
                requestBytes: '1048576',
                responseBytes: '1048576',
                headerBytes: '8192',
                connect: '3000',
                total: '30000',
                idle: '15000',
                thresholdType: '횟수',
                failure: '5',
                open: '30000',
                probe: '1',
                retry: '0',
                backoff: '100',
                idempotency: '',
                warning: '70',
                danger: '90',
                recovery: '50',
                observations: '3',
                minCalls: '10',
                cooldown: '30000',
                sampleApi: '',
                sampleClient: '',
                sampleActive: '0',
                sampleRate: '0',
                sampleQueue: '0',
                sampleNodes: '2'
              };
  return {
    id,
    name,
    description: '',
    enabled: true,
    direction,
    fields,
    rules: kind === 'traffic-control' ? [] : [ruleDefaults(kind)],
    reason: '',
    sample: '',
    expected: '',
    example: !!id
  };
}
const pos = (s: string) => /^\d+$/.test(s) && Number(s) > 0 && Number.isSafeInteger(Number(s));
const nonneg = (s: string) => /^\d+$/.test(s) && Number.isSafeInteger(Number(s));
const http = (s: string) => /^\d{3}$/.test(s) && Number(s) >= 100 && Number(s) <= 599;
const safe = (s: string) => !/[\x00-\x1f\x7f]/.test(s);
const header = (s: string) => /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(s);
// A deliberately conservative preview list; production uses approved HTTP protection catalog.
export const usesAssignmentValue = (action:string) => action === 'ADD' || action === 'SET';
const protectedHeader = (s: string) => /^(x-forwarded-|x-jag-)/i.test(s) ||
  [
    'authorization',
    'proxy-authorization',
    'cookie',
    'set-cookie',
    'host',
    'content-length',
    'transfer-encoding',
    'connection',
    'upgrade',
    'te',
    'trailer',
    'keep-alive',
    'proxy-connection','expect','proxy-authenticate','forwarded','x-real-ip','x-api-key','x-auth-token',
    'traceparent','tracestate','baggage','password','access_token','refresh_token','private_key',
    'content-encoding','content-type','content-range','content-md5','digest','signature','signature-input'
  ].includes(s.trim().toLowerCase());
export function validatePolicy(kind: PolicyRoute, d: PolicyDraft): string[] {
  const e: string[] = [];
  if (
    !d ||
    typeof d.enabled !== 'boolean' ||
    !['id', 'name', 'description', 'direction', 'reason', 'sample', 'expected'].every(
      k => typeof (d as any)[k] === 'string'
    ) ||
    !d.fields ||
    typeof d.fields !== 'object' ||
    Object.values(d.fields).some(v => typeof v !== 'string') ||
    !Array.isArray(d.rules) ||
    d.rules.some(r => !r || typeof r !== 'object' || Object.values(r).some(v => typeof v !== 'string'))
  )
    return ['정책 필드 형식 오류'];
  const f = d.fields;
  if (!d.id.trim() || !safe(d.id) || /\s/.test(d.id) || d.id.length > 64)
    e.push('식별 코드: 1~64자, 공백·제어문자 없는 값을 입력하세요.');
  if (!d.name.trim() || d.name.trim().length > 80 || !safe(d.name)) e.push(`${policyIdLabels[kind][1]}: 1~80자, 제어문자 금지.`);
  if (!d.reason.trim() || d.reason.trim().length > 500) e.push('변경 사유: 1~500자.');
  if (kind !== 'traffic-control' && !(kind === 'response-mapping' && f.kind === '오류 메시지') && !d.rules.length)
    e.push('최소 한 개 규칙을 입력하세요.');
  if (kind === 'value-extraction') {
    if (!pos(f.maxLength)) e.push('최대 길이: 양의 정수.');
    const seen = new Set<string>();
    d.rules.forEach((r, i) => {
      const tag = `추출 위치 ${i + 1}: `;
      if (!['Header', 'JSON', 'XML', '고정길이', '구분자', 'TEXT', '인증 정보'].includes(r.source)) {
        e.push(tag + '허용된 출처 선택 필요.');
        return;
      }
      const k =
        r.source +
        '|' +
        (r.source === 'Header' ? r.selector.toLowerCase() : r.source === 'XML' ? JSON.stringify([r.selector,r.namespace]) : r.selector) +
        '|' +
        (r.source === '고정길이'
          ? `${r.offset}|${r.length}|${r.unit}`
          : r.source === '구분자'
            ? `${r.delimiter}|${r.index}`
            : '');
      if (seen.has(k)) e.push(tag + '중복 위치.');
      seen.add(k);
      if (r.source === 'Header' && !header(r.selector)) e.push(tag + '유효한 Header 이름 필요.');
      if (r.source === 'Header' && protectedHeader(r.selector))
        e.push(tag + '보호 Header 원문을 이 시안에서 추출할 수 없습니다.');
      if (r.multiple && r.multiple!=='오류') e.push(tag + '승인된 다중값 선택 정책을 확인하세요.');
      if (r.source === '인증 정보' && r.selector!=='client_id' &&
          (!/^claim[.][A-Za-z0-9_-]{1,128}$/.test(r.selector) || protectedNames.has(r.selector.slice(6).toLowerCase())))
        e.push(tag + '인증 정보는 client_id 또는 허용된 claim.이름을 입력하세요.');
      if (r.source === 'XML' && !validXmlPath(r.selector,r.namespace))
        e.push(tag + '루트부터 /주문/번호 형태로 입력하고 이름 공간에는 절대 URI를 사용하세요.');
      if (r.source === '고정길이' && (!nonneg(r.offset) || !pos(r.length))) e.push(tag + '위치/길이 확인.');
      else if (r.source === '구분자') {
        const symbols=[r.delimiter,r.escape,r.quote].filter(Boolean);
        if (!r.delimiter || !pos(r.index) || symbols.some(s=>s.length!==1 || !s.trim()) || new Set(symbols).size!==symbols.length)
          e.push(tag + '구분자·따옴표·이스케이프는 서로 다른 한 글자, 필드 순번은 1 이상으로 지정하세요.');
      }
      else if (!['고정길이', '구분자'].includes(r.source) && !r.selector.trim()) e.push(tag + '추출 위치 입력 필요.');
    });
  }
  if (kind === 'value-validation') e.push(...validationIssues(d));
  if (kind === 'value-assignment')
    d.rules.forEach((r, i) => {
      const tag = `값 설정 ${i + 1}: `;
      if (r.destination === 'HTTP Header' && (!header(r.selector) || protectedHeader(r.selector)))
        e.push(tag + '유효하고 보호 대상이 아닌 Header 필요.');
      if (r.destination === 'JSON Body' && (!r.selector.trim() || f.transfer !== '일반 HTTP'))
        e.push(tag + '제한 JSON 경로 및 일반 HTTP 본문에서만 가능.');
      const noValue = !usesAssignmentValue(r.action);
      if (r.action === 'RENAME' && (!header(r.rename||'') || protectedHeader(r.rename||'') ||
          r.selector.toLowerCase()===r.rename?.toLowerCase())) e.push(tag+'보호 대상이 아닌 다른 새 이름을 입력하세요.');
      if (noValue && r.source !== '없음') e.push(tag + '값 불필요 동작의 출처는 없음.');
      if (!noValue && r.source === '없음') e.push(tag + '값 출처 필수.');
      if (r.source === '등록 항목' && !r.item) e.push(tag + '등록 항목 선택 필요.');
      if (r.source === '고정값') {
        const value = r.fixed ?? '';
        if (!value.trim() || /[\x00-\x1f\x7f-\x9f]/.test(value) ||
            (r.destination === 'HTTP Header' && /[^\x00-\xff]/.test(value)))
          e.push(tag + '고정값과 대상 위치의 문자 범위를 확인하세요.');
        if (/^(bearer|basic) +.+/i.test(value.trimStart()) ||
            r.selector.split('/').some(part => /(password|token|secret|apikey|privatekey|authorization)$/i.test(part.replace(/[-_]/g,''))))
          e.push(tag + '인증 정보는 송신 인증 설정에 등록하세요.');
      }
      if (r.destination === 'JSON Body' && !['SET', 'KEEP', 'REMOVE'].includes(r.action))
        e.push(tag + 'JSON 허용 동작 확인.');
      if (r.destination === 'HTTP Header' && !['ADD', 'DELETE', 'RENAME', 'SET', 'ALLOW', 'DENY'].includes(r.action))
        e.push(tag + 'Header 허용 동작 확인.');
    });
  if (kind === 'response-mapping') {
    if (f.kind === '오류 메시지') {
      if (!f.template.trim() || !http(f.status) || !f.language) e.push('메시지·언어·HTTP 상태 필수.');
      const declared = f.variables
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      for (const m of f.template.matchAll(/\{([^{}]+)\}/g))
        if (!declared.includes(m[1])) e.push(`미선언 변수: ${m[1]}`);
    } else {
      if (f.scope !== '시스템' && !f.target) e.push('범위 대상 선택 필요.');
      const seen = new Set<string>();
      d.rules.forEach((r, i) => {
        const k = r.stage + '|' + r.original;
        if (seen.has(k)) e.push(`매핑 ${i + 1}: 원본 중복.`);
        seen.add(k);
        if (
          !http(r.final) ||
          !r.internal.trim() ||
          !r.message.trim() ||
          (r.stage === '대상 응답' ? !http(r.original) : !r.original.trim())
        )
          e.push(`매핑 ${i + 1}: HTTP 코드·내부 코드·메시지 확인.`);
        if (http(r.original) && Math.floor(Number(r.original) / 100) !== Math.floor(Number(r.final) / 100))
          e.push(`매핑 ${i + 1}: 이 시안의 안전 예시는 HTTP 의미 범주 변경을 허용하지 않습니다.`);
      });
    }
  }
  if (kind === 'traffic-control') {
    const must = [
      'rate',
      'minute',
      'burst',
      'local',
      'global',
      'queue',
      'wait',
      'requestBytes',
      'responseBytes',
      'headerBytes',
      'connect',
      'total',
      'idle',
      'failure',
      'open',
      'probe',
      'observations',
      'minCalls',
      'cooldown'
    ];
    must.forEach(k => {
      if (!pos(f[k])) e.push(`${k}: 양의 정수 필요.`);
    });
    ['daily', 'monthly'].forEach(k => {
      if (f[k] && !pos(f[k])) e.push(`${k}: 미설정 또는 양의 정수.`);
    });
    if (f.scope !== '시스템' && !f.target) e.push('제어 범위 대상 선택 필요.');
    if (Number(f.local) > Number(f.global)) e.push('한 대 처리 상한이 서버군 상한보다 큽니다.');
    if (Number(f.connect) > Number(f.total) || Number(f.idle) > Number(f.total))
      e.push('연결/idle 제한은 전체 deadline 이내.');
    if (Number(f.probe) > Number(f.local)) e.push('재개 확인 호출은 한 대 동시 처리 한도 이내여야 합니다.');
    if (f.thresholdType === '비율' && Number(f.failure) > 100) e.push('실패 비율 0~100%.');
    if (!nonneg(f.retry) || (Number(f.retry) > 0 && (!pos(f.backoff) || !f.idempotency.trim())))
      e.push('재시도 횟수·백오프·멱등 조건 확인.');
    if (
      ![f.recovery, f.warning, f.danger].every(x => nonneg(x) && Number(x) <= 100) ||
      !(Number(f.recovery) < Number(f.warning) && Number(f.warning) < Number(f.danger))
    )
      e.push('회복 < 경고 < 위험, 0~100%.');
  }
  return e;
}
/** Review output is intentionally not a successful server compile/test. No user code evaluation or outbound calls. */
export function previewPolicy(kind: PolicyRoute, d: PolicyDraft, items?: Readonly<Record<string, ExtractionItem>>): string {
  const f = d.fields;
  // 입력 검증과 미리보기의 동일 보호 경계. 시험용 입력은 저장하지 않는다.
  const issues = validatePolicy(kind, {
    ...d,
    id: d.id || 'PREVIEW',
    name: d.name || '미리보기',
    reason: d.reason || '시안 검토'
  });
  if (issues.length) return '입력 검증 필요: ' + issues.join(' / ');
  if (kind === 'value-extraction' && f.sensitivity === '보호')
    return '보호 항목의 샘플 원문은 표시하지 않습니다. 실제 민감 조회·재인증·감사는 서버 전용입니다.';
  if (d.sample.length > 16384) return '가상 샘플은 16,384자 이하로 입력하세요.';
  if (kind === 'traffic-control') {
    if (
      ![f.sampleRate, f.sampleActive, f.sampleQueue, f.sampleNodes].every(nonneg) ||
      !pos(f.rate) ||
      !pos(f.local) ||
      !pos(f.global) ||
      !pos(f.queue)
    )
      return '가정 호출·점유·대기 수·노드 수와 한도를 확인하세요.';
    const limit = Math.min(Number(f.local) * Number(f.sampleNodes), Number(f.global));
    const rate = Number(f.sampleRate),
      active = Number(f.sampleActive),
      q = Number(f.sampleQueue);
    return `정상 노드 가정 ${f.sampleNodes}대 · 업무 상한 ${limit}건 · 추가 1대 장애 상한 ${Math.min(Math.max(0, Number(f.sampleNodes) - 1) * Number(f.local), Number(f.global))}건\n${Number(f.sampleNodes) === 0 ? '허가 불가 (가동 노드 없음)' : rate >= Number(f.rate) ? '429 제한 예시 (호출량 상한)' : active >= limit ? (q >= Number(f.queue) ? '503 거절 예시 (대기열 포화)' : '대기 예시 (동시 처리 포화)') : '신규 허가 가능 예시'}\n권위 점유·rolling·공유 교집합·실제 외부 응답은 검증하지 않았습니다.`;
  }
  if (kind === 'value-validation') return sampleValidation(d, items || {});
  if (kind === 'response-mapping' && f.kind === '오류 메시지')
    return (
      '렌더링 전 템플릿: ' +
      f.template +
      '\n허용 변수: ' +
      f.variables +
      '\n실제 escape·변수 타입·길이 검증은 서버 소유입니다.'
    );
  if (kind === 'response-mapping') {
    const r = d.rules.find(r => r.stage === '대상 응답' && r.original === d.sample.trim());
    return `원본 상태 ${d.sample || '미입력'} → ${r?.final || d.sample || '미입력'} (가정)\n${f.method === 'HEAD' || f.transfer !== '일반 HTTP' ? '본문 변경 금지' : '업무 본문 원본 유지'} · 필수 Header/HTTP 의미 최종 검증은 서버 소유.`;
  }
  if (kind === 'value-extraction') return previewExtraction(d);
  return `원본 가상 입력\n${d.sample || '미입력'}\n변경 예정 규칙 ${d.rules.length}건: ${d.rules.map(r => `${r.action} ${r.destination} ${r.selector}`).join(', ')}\n실제 전후 전문 비교·보호·충돌·타입은 서버 시험에서 확인합니다. 원본/운영 상태는 변경하지 않습니다.`;
}

// ───────────────────────── 값 검증: 명령코드별 선택형 규칙 (04 U67) ─────────────────────────
/**
 * 검증 규칙은 관리자가 CEL을 쓰지 않고 선택형으로 만든다. 서버는 같은 구조를 CEL 프로그램으로 한 번 컴파일하고
 * 명령코드 → 규칙 목록 맵으로 스냅샷에 넣는다(거래 중 DB 조회·재컴파일·정규식 재컴파일 없음).
 * 이 파일의 celOf는 서버 컴파일 결과를 사람이 확인하도록 보여 주는 같은 규칙의 표현이며, 시안은 CEL을 실행하지 않는다.
 */
export interface ExtractionItem {
  id: string;
  /** 값 추출 항목의 추출 위치(위에서부터 처음 찾은 값). 샘플 시험에서 같은 추출 결과를 재사용한다. */
  rules?: readonly Fields[];
}
/** 복합 조건 한 줄: 항목 · 비교 · 값. terms 필드에 줄바꿈으로 묶고 항목·비교·값은 탭으로 나눈다. */
export interface Term {
  item: string;
  op: string;
  value: string;
}
export const parseTerms = (raw: string): Term[] =>
  raw
    .split('\n')
    .filter(Boolean)
    .map(line => {
      const [item = '', op = '같음', value = ''] = line.split('\t');
      return {item, op, value};
    });
export const formatTerms = (terms: readonly Term[]) => terms.map(t => [t.item, t.op, t.value].join('\t')).join('\n');
/** 비교 연산자(공통 코드 COMPARE_OP 표시명) 중 값이 필요 없는 것. */
export const noValueOps = ['비어 있음', '비어 있지 않음'];
const MAX_TERMS = 5,
  MAX_ALLOWED = 100,
  MAX_REGEX = 256;
/** 명령코드 목록. 빈 값 = 명령코드와 무관하게 모든 거래에 적용. */
export const commandList = (raw: string) =>
  raw
    .split(',')
    .map(v => v.trim())
    .filter(Boolean);
const q = (v: string) => "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
const ref = (item: string) => `v.${item}`;
/** 형식 검사용 고정 패턴(서버 기본 제공, 관리자 입력 아님). */
const typePattern: Record<string, string> = {
  정수: '^-?[0-9]+$',
  소수: '^-?[0-9]+(\\.[0-9]+)?$',
  '숫자 문자열': '^[0-9]+$',
  'Boolean': '^(true|false)$'
};
function termCel(t: Term): string {
  const v = ref(t.item);
  switch (t.op) {
    case '같음':
      return `${v} == ${q(t.value)}`;
    case '다름':
      return `${v} != ${q(t.value)}`;
    case '포함':
      return `${v}.contains(${q(t.value)})`;
    case '시작':
      return `${v}.startsWith(${q(t.value)})`;
    case '비어 있음':
      return `(!has(${v}) || ${v} == '')`;
    case '비어 있지 않음':
      return `(has(${v}) && ${v} != '')`;
    case '큼':
      return `double(${v}) > ${Number(t.value)}`;
    case '작음':
      return `double(${v}) < ${Number(t.value)}`;
    case '이상':
      return `double(${v}) >= ${Number(t.value)}`;
    case '이하':
      return `double(${v}) <= ${Number(t.value)}`;
    default:
      return 'false';
  }
}
/** 길이 식: 문자 = 문자 수(size), byte = 추출 항목 인코딩 기준 byte 수(jag.byteLen, 추출 단계의 원본 byte 길이 재사용). */
const lenOf = (r: Fields) => (r.unit === '문자' ? `size(${ref(r.item)})` : `jag.byteLen(${ref(r.item)})`);
/** 규칙 → CEL 표현(읽기 전용 미리보기). 필수 외 검사는 값이 없으면 건너뛴다(필수 규칙이 따로 판정). */
export function celOf(r: Fields): string {
  if (r.condition === 'CEL 직접 작성 (고급)') return r.expression;
  const v = ref(r.item);
  const present = `has(${v}) && ${v} != ''`;
  let check: string;
  switch (r.condition) {
    case '필수':
      check = present;
      break;
    case '허용값':
      check = `${v} in [${commandList(r.allowed).map(q).join(', ')}]`;
      break;
    case '데이터 타입':
      check =
        r.dataType === '날짜 (yyyyMMdd)'
          ? `jag.isDate(${v}, 'yyyyMMdd')`
          : r.dataType === '일시 (yyyyMMddHHmmss)'
            ? `jag.isDate(${v}, 'yyyyMMddHHmmss')`
            : typePattern[r.dataType]
              ? `${v}.matches(${q(typePattern[r.dataType])})`
              : 'true';
      break;
    case '정확한 길이':
      check = `${lenOf(r)} == ${Number(r.exact)}`;
      break;
    case '길이 범위':
      check = `${lenOf(r)} >= ${Number(r.min)} && ${lenOf(r)} <= ${Number(r.max)}`;
      break;
    case '정규식':
      check = `${v}.matches(${q(r.regex)})`;
      break;
    case '복합': {
      const terms = parseTerms(r.terms).map(termCel);
      check = '(' + terms.join(r.logic.startsWith('하나') ? ' || ' : ' && ') + ')';
      break;
    }
    default:
      check = 'false';
  }
  const body = r.condition === '필수' || r.condition === '복합' ? check : `!has(${v}) || ${v} == '' || (${check})`;
  return r.whenItem ? `!(${termCel({item: r.whenItem, op: r.whenOp, value: r.whenValue})}) || (${body})` : body;
}
/**
 * 정규식 안전 검사. 서버는 RE2(선형 시간) 문법으로 컴파일하므로 RE2가 지원하지 않는 역참조·전후방 탐색은 저장 단계에서 거절한다.
 * 길이 상한으로 컴파일 비용도 묶는다.
 */
export function regexIssue(p: string): string | null {
  if (!p.trim()) return '정규식 패턴을 입력하세요.';
  if (p.length > MAX_REGEX) return `정규식은 ${MAX_REGEX}자 이하로 입력하세요.`;
  if (/\\[1-9]|\(\?<?[=!]|\(\?P?<[A-Za-z]/.test(p)) return '역참조·전후방 탐색은 쓸 수 없습니다(RE2 문법).';
  try {
    new RegExp(p);
  } catch {
    return '정규식 형식 오류입니다.';
  }
  return null;
}
function validationIssues(d: PolicyDraft): string[] {
  const e: string[] = [],
    f = d.fields;
  if (!pos(f.cost) || Number(f.cost) > 10_000) e.push('비용 한도는 1~10,000 사이 정수로 입력하세요.');
  if (!['HTTP', 'HTTPS', 'TCP', 'Kafka', 'RabbitMQ'].includes(f.sampleProtocol || 'HTTP')) e.push('샘플 프로토콜 확인.');
  const seen = new Set<string>();
  d.rules.forEach((r, i) => {
    const tag = `검증 규칙 ${i + 1}: `;
    if (!r.item) e.push(tag + '검증할 항목을 고르세요.');
    if (!r.errorCode.trim() || !/^[A-Za-z0-9_.-]{1,32}$/.test(r.errorCode.trim())) e.push(tag + '오류 코드: 영문·숫자·._- 1~32자.');
    if (!r.message.trim() || r.message.length > 200 || !safe(r.message)) e.push(tag + '실패 메시지: 1~200자.');
    const cmds = commandList(r.commands || '');
    if (!f.commandItem && cmds.length) e.push(tag + '명령코드 항목을 고르지 않으면 적용 명령코드를 비워 두세요.');
    if (cmds.length > 50 || cmds.some(c => !/^[A-Za-z0-9_.:-]{1,64}$/.test(c)) || new Set(cmds).size !== cmds.length)
      e.push(tag + '적용 명령코드: 영문·숫자·._:- 1~64자, 쉼표 구분, 중복 없이 50개 이하.');
    switch (r.condition) {
      case '필수':
        break;
      case '허용값': {
        const a = commandList(r.allowed);
        if (!a.length || a.length > MAX_ALLOWED || new Set(a).size !== a.length || a.some(x => x.length > 128 || !safe(x)))
          e.push(tag + `허용값: 쉼표로 구분한 1~${MAX_ALLOWED}개, 중복 없이.`);
        break;
      }
      case '데이터 타입':
        if (!['문자열', '정수', '소수', '숫자 문자열', '날짜 (yyyyMMdd)', '일시 (yyyyMMddHHmmss)', 'Boolean'].includes(r.dataType))
          e.push(tag + '데이터 타입을 고르세요.');
        break;
      case '정확한 길이':
        if (!pos(r.exact) || Number(r.exact) > 65536) e.push(tag + '정확한 길이: 1~65,536 정수.');
        if (!['문자', 'byte'].includes(r.unit)) e.push(tag + '길이 단위(문자·byte)를 고르세요.');
        break;
      case '길이 범위':
        if (!nonneg(r.min) || !pos(r.max) || Number(r.min) > Number(r.max) || Number(r.max) > 65536)
          e.push(tag + '최소 ≤ 최대, 최대 1~65,536 정수.');
        if (!['문자', 'byte'].includes(r.unit)) e.push(tag + '길이 단위(문자·byte)를 고르세요.');
        break;
      case '정규식': {
        const x = regexIssue(r.regex);
        if (x) e.push(tag + x);
        break;
      }
      case '복합': {
        const t = parseTerms(r.terms);
        if (t.length < 2 || t.length > MAX_TERMS) e.push(tag + `복합 조건은 2~${MAX_TERMS}줄입니다.`);
        t.forEach((x, j) => {
          if (!x.item) e.push(tag + `조건 ${j + 1}의 항목을 고르세요.`);
          if (!noValueOps.includes(x.op) && !x.value.trim()) e.push(tag + `조건 ${j + 1}의 값을 입력하세요.`);
          if (['큼', '작음', '이상', '이하'].includes(x.op) && !/^-?\d+(\.\d+)?$/.test(x.value)) e.push(tag + `조건 ${j + 1}: 크기 비교 값은 숫자.`);
        });
        break;
      }
      case 'CEL 직접 작성 (고급)':
        if (!r.expression.trim() || r.expression.length > 2000) e.push(tag + 'CEL 식: 1~2,000자(컴파일·비용은 서버 검증).');
        break;
      default:
        e.push(tag + '검사 유형을 고르세요.');
    }
    if (r.whenItem && !noValueOps.includes(r.whenOp) && !r.whenValue.trim()) e.push(tag + '적용 조건의 값을 입력하세요.');
    const key = [cmds.join(','), r.item, r.condition, celOf(r)].join('|');
    if (seen.has(key)) e.push(tag + '같은 명령코드·항목·조건의 규칙이 이미 있습니다.');
    seen.add(key);
  });
  return e;
}

/** 문자셋 기준 byte 길이. UTF-8은 실제 인코딩, EUC-KR·MS949는 비ASCII 2byte, 그 밖의 1byte 문자셋은 1byte. */
export function byteLength(v: string, charset = 'UTF-8'): number {
  if (/^utf-?8$/i.test(charset)) return new TextEncoder().encode(v).length;
  if (/^(euc-kr|ms949|cp949)$/i.test(charset)) return [...v].reduce((n, c) => n + (c.charCodeAt(0) < 0x80 ? 1 : 2), 0);
  return v.length;
}
/** 샘플 전문: 위쪽 `이름: 값` 줄은 Header(또는 메시지 속성), 빈 줄 뒤는 Body(TCP는 전문 본문). Header가 없으면 전체가 Body. */
function previewExtraction(d:PolicyDraft):string {
  const sample=splitSample(d.sample);
  if (sample.duplicate) return '중복 Header · 판정 불가';
  // 기존 시안에 입력하던 단일 헤더 JSON도 유지한다. Body와 Header를 함께 쓸 때는 빈 줄로 구분한다.
  if (d.rules.every(row=>row.source==='Header') && !Object.keys(sample.headers).length) {
    try {
      const obj:unknown=JSON.parse(d.sample);
      if (!obj || typeof obj!=='object' || Array.isArray(obj)) return 'Header 이름과 값을 입력하세요.';
      for (const [key,value] of Object.entries(obj)) {
        const name=key.toLowerCase();
        if (Object.hasOwn(sample.headers,name)) return '중복 Header · 판정 불가';
        if (value!=null && typeof value!=='object') sample.headers[name]=String(value);
      }
    } catch { return 'Header는 이름: 값 형식으로 한 줄에 하나씩 입력하세요.'; }
  }
  const lines:string[]=[];
  let stopped=false;
  for (const [i,rule] of d.rules.entries()) {
    const prefix=(i+1)+'. '+rule.source+' · ';
    if (stopped) {lines.push(prefix+'선택 제외');continue;}
    const {value,note}=extractSample({id:d.id,rules:[rule]},sample);
    if (note) {lines.push(prefix+note);stopped=true;continue;}
    const type=d.fields.type;
    let why='';
    if (value===undefined || !value.trim()) why='누락 또는 빈 값';
    else if (!safe(value) || [...value].length>Number(d.fields.maxLength)) why='길이 또는 제어문자 제한';
    else if ((type==='숫자' && !/^-?[0-9]+(?:[.][0-9]+)?(?:[eE][+-]?[0-9]+)?$/.test(value)) ||
      (type==='Boolean' && value!=='true' && value!=='false')) why='타입 불일치';
    lines.push(prefix+(why || '선택 · '+value));
    stopped=!why || rule.missing==='오류';
  }
  return lines.join('\n');
}

function splitSample(sample: string): {headers: Record<string, string>; body: string;duplicate?:boolean} {
  const normalized=sample.replace(/\r\n/g,'\n');
  const at=normalized.indexOf('\n\n');
  const lines=(at<0?normalized:normalized.slice(0,at)).split('\n');
  const headers:Record<string,string>=Object.create(null);
  if (!lines.every(line=>/^[A-Za-z0-9_-]+:/.test(line))) return {headers,body:sample};
  for (const line of lines) {
    const i=line.indexOf(':');
    const name=line.slice(0,i).toLowerCase();
    if (Object.hasOwn(headers,name)) return {headers:Object.create(null),body:'',duplicate:true};
    headers[name]=line.slice(i+1).trim();
  }
  return {headers,body:at<0?sample:normalized.slice(at+2)};
}
/** byte 단위 고정길이 자르기(시안: UTF-8은 실제 byte, 2byte 문자셋은 비ASCII 2byte로 셈). */
function sliceBytes(body: string, offset: number, length: number, charset: string): string {
  let pos = 0,
    out = '';
  for (const c of body) {
    const w = byteLength(c, charset);
    if (pos >= offset && pos + w <= offset + length) out += c;
    pos += w;
    if (pos >= offset + length) break;
  }
  return out;
}
const protectedNames = new Set(['authorization','proxy-authorization','cookie','set-cookie','x-api-key','x-auth-token',
  'password','access_token','refresh_token','private_key']);

/** XML 경로는 서버와 같이 요소 이름만 허용하며 XPath 표현식을 실행하지 않는다. */
function validXmlPath(path:string,namespace:string) {
  const names=path.slice(1).split('/');
  return path.startsWith('/') && path.length<=512 && names.length<=64 &&
    names.every(name=>/^[\p{L}_][\p{L}\p{N}_.-]*$/u.test(name) && !protectedNames.has(name.toLowerCase())) &&
    (!namespace || (namespace.length<=512 && URL.canParse(namespace) && !/\s/.test(namespace)));
}

/** 검토용 예시의 외부 선언을 파싱 전에 제외한다. DOM은 표시 화면에 삽입하지 않는다. */
function sampleXml(text:string) {
  if (text.length>65536 || new TextEncoder().encode(text).length>65536 || /<!DOCTYPE|<!ENTITY/i.test(text)) return null;
  const doc=new DOMParser().parseFromString(text,'application/xml');
  return doc.getElementsByTagName('parsererror').length ? null : doc;
}

/** 추출 항목의 위치 정의로 샘플에서 값을 찾는다(처음 찾은 위치). 실제 제품은 거래당 한 번 추출한 결과를 검증·설정이 공유한다. */
export function extractSample(item: ExtractionItem | undefined, sample: {headers: Record<string, string>; body: string}): {value?: string; charset: string; note?: string} {
  if (!item?.rules?.length) return {charset: 'UTF-8', note: '추출 위치 정의 없음'};
  let json: unknown;
  let xml:Document|null|undefined;
  for (const r of item.rules) {
    const charset = r.encoding && r.encoding !== '기타 승인 인코딩' ? r.encoding : 'UTF-8';
    if (r.source === 'Header') {
      const v = sample.headers[r.selector.toLowerCase()];
      if (v !== undefined) return {value: v, charset};
    } else if (r.source === 'JSON') {
      if (json === undefined)
        try {
          json = JSON.parse(sample.body);
        } catch {
          json = null;
        }
      const parts=r.selector.startsWith('/') ? r.selector.slice(1).split('/').map(key=>key.replace(/~1/g,'/').replace(/~0/g,'~')) :
        r.selector.startsWith('$.') ? r.selector.slice(2).split('.') : [];
      if (parts.length && json && typeof json==='object') {
        let cur:unknown=json;
        for (const key of parts) {
          if (protectedNames.has(key.toLowerCase())) return {charset,note:'보호 경로'};
          cur=cur && typeof cur==='object' && Object.hasOwn(cur,key) ? (cur as Record<string,unknown>)[key] : undefined;
        }
        if (cur!=null && typeof cur!=='object') return {value:String(cur),charset};
      }
    } else if (r.source === 'XML' && validXmlPath(r.selector,r.namespace)) {
      if (xml===undefined) xml=sampleXml(sample.body);
      let nodes:(Document|Element)[]=xml?[xml]:[];
      for (const name of r.selector.slice(1).split('/')) {
        nodes=nodes.flatMap(node=>Array.from(node.children).filter(child=>
          child.localName===name && (child.namespaceURI??'')===(r.namespace??'')));
      }
      if (nodes.length===1 && !nodes[0].children.length) return {value:nodes[0].textContent??'',charset};
    } else if (r.source === '고정길이') {
      const off = Number(r.offset),
        len = Number(r.length);
      const v = r.unit === '문자' ? [...sample.body].slice(off, off + len).join('') : sliceBytes(sample.body, off, len, charset);
      if (v) return {value: v, charset};
    } else if (r.source === '구분자') {
      if (r.quote || r.escape || /[\r\n]/.test(sample.body))
        return {charset,note:'따옴표·이스케이프·여러 줄은 서버 추출 시험에서 확인하세요.'};
      const parts = sample.body.split(r.delimiter);
      const v = parts[Number(r.index) - 1];
      if (v !== undefined) return {value: v, charset};
    } else if (r.source === 'TEXT') {
      return {charset,note:'제한 패턴은 서버 추출 시험에서 확인하세요.'};
    } else return {charset, note: `${r.source} 위치는 서버 시험에서 확인`};
    if (r.missing === '오류') break;
  }
  return {charset: 'UTF-8'};
}
const num = (v: string) => (/^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN);
function termHolds(t: Term, values: Record<string, string | undefined>): boolean {
  const v = values[t.item];
  const empty = v === undefined || v === '';
  switch (t.op) {
    case '비어 있음':
      return empty;
    case '비어 있지 않음':
      return !empty;
    case '같음':
      return v === t.value;
    case '다름':
      return v !== t.value;
    case '포함':
      return !!v && v.includes(t.value);
    case '시작':
      return !!v && v.startsWith(t.value);
    case '큼':
      return num(v || '') > Number(t.value);
    case '작음':
      return num(v || '') < Number(t.value);
    case '이상':
      return num(v || '') >= Number(t.value);
    case '이하':
      return num(v || '') <= Number(t.value);
  }
  return false;
}
function isDate(v: string, withTime: boolean): boolean {
  const m = (withTime ? /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/ : /^(\d{4})(\d{2})(\d{2})$/).exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)));
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +(m[4] || 0) < 24 && +(m[5] || 0) < 60 && +(m[6] || 0) < 60;
}
/** 규칙 하나의 시안 판정(구조화된 규칙 직접 평가 — CEL 실행 아님). */
export function judgeRule(r: Fields, values: Record<string, string | undefined>, charsets: Record<string, string>): {pass: boolean|null; reason: string} {
  const v = values[r.item],
    empty = v === undefined || v === '';
  if (r.condition === '필수') return empty ? {pass: false, reason: '값 없음'} : {pass: true, reason: '값 있음'};
  if (empty) return {pass: true, reason: '값 없음 → 건너뜀(필수 규칙이 판정)'};
  if (r.condition === 'CEL 직접 작성 (고급)') return {pass: null, reason: '고급 CEL은 서버에서 시험하세요.'};
  if (r.condition === '복합') {
    const t = parseTerms(r.terms).map(x => termHolds(x, values));
    const ok = r.logic.startsWith('하나') ? t.some(Boolean) : t.every(Boolean);
    return {pass: ok, reason: `조건 ${t.map(x => (x ? '참' : '거짓')).join(' · ')}`};
  }
  const val = v as string;
  const len = r.unit === '문자' ? [...val].length : byteLength(val, charsets[r.item]);
  const u = r.unit === '문자' ? '문자' : `byte(${charsets[r.item] || 'UTF-8'})`;
  switch (r.condition) {
    case '허용값': {
      const ok = commandList(r.allowed).includes(val);
      return {pass: ok, reason: ok ? '허용값' : `허용값 아님: ${val}`};
    }
    case '데이터 타입': {
      const ok = r.dataType.startsWith('날짜')
        ? isDate(val, false)
        : r.dataType.startsWith('일시')
          ? isDate(val, true)
          : typePattern[r.dataType]
            ? new RegExp(typePattern[r.dataType]).test(val)
            : true;
      return {pass: ok, reason: ok ? `${r.dataType} 형식` : `${r.dataType} 형식 아님`};
    }
    case '정확한 길이':
      return {pass: len === Number(r.exact), reason: `길이 ${len}${u} / 기준 ${r.exact}`};
    case '길이 범위':
      return {pass: len >= Number(r.min) && len <= Number(r.max), reason: `길이 ${len}${u} / 기준 ${r.min}~${r.max}`};
    case '정규식': {
      const ok = new RegExp(r.regex).test(val);
      return {pass: ok, reason: ok ? '패턴 일치' : '패턴 불일치'};
    }
  }
  return {pass: false, reason: '검사 유형 확인'};
}
/** 프로토콜별 검증 실패 처리(TGT 미송신). 핵심 엔진 §2.6.1과 같은 문구를 쓴다. */
export const failureAction: Record<string, string> = {
  HTTP: 'TGT 미송신 · HTTP 400 + 공통 오류 본문(오류 코드·메시지·추적 ID), 응답 코드 관리 매핑이 있으면 그 상태',
  HTTPS: 'TGT 미송신 · HTTP 400 + 공통 오류 본문(오류 코드·메시지·추적 ID), 응답 코드 관리 매핑이 있으면 그 상태',
  TCP: 'TGT 미송신 · SRC Adapter의 오류 응답 전문({CODE} 자리에 오류 코드)을 같은 연결로 반환, 연결 유지',
  Kafka: 'TGT 미송신 · 응답 없음 → 원본을 실패 정책의 DLT로 보내고 offset commit(같은 메시지 재시도 안 함)',
  RabbitMQ: 'TGT 미송신 · 응답 없음 → 원본을 실패 정책의 DLQ로 보내고 ACK(같은 메시지 재시도 안 함)'
};
/** 샘플 시험: 추출 → 명령코드로 규칙 선택 → 규칙별 판정 → 첫 실패의 오류 코드와 프로토콜별 처리. */
export function sampleValidation(d: PolicyDraft, items: Readonly<Record<string, ExtractionItem>>): string {
  const issues = validationIssues(d);
  if (issues.length) return '입력 검증 필요: ' + issues.join(' / ');
  if (!d.sample.trim()) return '샘플 전문을 입력하세요. Header가 있으면 `이름: 값` 줄 뒤에 빈 줄을 두고 Body를 적습니다.';
  if (d.sample.length > 16384) return '샘플은 16,384자 이하로 입력하세요.';
  const sample = splitSample(d.sample);
  if (sample.duplicate) return '중복 Header · 판정 불가';
  const ids = new Set([d.fields.commandItem, ...d.rules.flatMap(r => [r.item, r.whenItem, ...parseTerms(r.terms || '').map(t => t.item)])].filter(Boolean));
  const values: Record<string, string | undefined> = {},
    charsets: Record<string, string> = {},
    lines: string[] = [];
  for (const id of ids) {
    const x = extractSample(items[id], sample);
    values[id] = x.value;
    charsets[id] = x.charset;
    lines.push(`  ${id} = ${x.value === undefined ? '(없음)' : JSON.stringify(x.value)}${x.note ? ' · ' + x.note : ''}`);
  }
  const cmd = d.fields.commandItem ? values[d.fields.commandItem] : undefined;
  const out = ['추출 결과(거래당 1회, 검증·설정이 같은 결과 사용)', ...lines, d.fields.commandItem ? `명령코드 ${d.fields.commandItem} = ${cmd ?? '(없음)'}` : '명령코드 구분 없음', ''];
  let first: Fields | undefined;
  let pending=false;
  d.rules.forEach((r, i) => {
    if (pending||first) return void out.push(`규칙 ${i+1} · ${r.item} · 미실행`);
    const cmds = commandList(r.commands || '');
    if (cmds.length && (!cmd || !cmds.includes(cmd))) return void out.push(`규칙 ${i + 1} · ${r.item} · 해당 없음(명령코드 ${cmds.join(',')})`);
    if (r.whenItem && !termHolds({item: r.whenItem, op: r.whenOp, value: r.whenValue}, values))
      return void out.push(`규칙 ${i + 1} · ${r.item} · 해당 없음(적용 조건 불일치)`);
    const j = judgeRule(r, values, charsets);
    if (j.pass===null) {
      pending=true;
      return void out.push(`규칙 ${i+1} · ${r.item} · ${j.reason}`);
    }
    out.push(`규칙 ${i + 1} · ${r.item} · ${r.condition} · ${j.pass ? '통과' : '실패'} · ${j.reason}`);
    if (!j.pass && !first) first = r;
  });
  const proto = d.fields.sampleProtocol || 'HTTP';
  out.push('', pending?'판정 보류 · 서버 시험 필요':first ? `판정: 실패 · ${first.errorCode} ${first.message}\n처리(${proto}): ${failureAction[proto] || failureAction.HTTP}` : '판정: 통과 · 실제 송신 없음');
  out.push('시안 판정입니다. 실제 CEL 컴파일·비용·판정은 서버 시험에서 확인합니다.');
  return out.join('\n');
}
