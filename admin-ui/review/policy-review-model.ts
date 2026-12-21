/** Stage A only: non-secret example data for the five policy editors. No CEL/HTTP/runtime implementation. */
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
export const labels: Record<PolicyRoute, string> = {
  'value-extraction': '값 추출 항목',
  'value-validation': '값 검증 규칙',
  'value-assignment': '값 설정 정책',
  'response-mapping': '응답 코드 관리',
  'traffic-control': '호출량·부하 관리'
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
        missing: '다음 후보',
        multiple: '오류'
      }
    : kind === 'value-validation'
      ? {
          item: '',
          expression: '',
          errorCode: '',
          message: '',
          condition: '필수',
          min: '0',
          max: '80',
          unit: '문자',
          regex: ''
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
        ? {cost: '', sampleMethod: 'GET', sampleStatus: '200'}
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
const protectedHeader = (s: string) =>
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
    'x-jag-virtual-response'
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
  if (!d.name.trim() || d.name.trim().length > 80 || !safe(d.name)) e.push('명칭: 1~80자, 제어문자 금지.');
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
        (r.source === 'Header' ? r.selector.toLowerCase() : r.selector) +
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
      if (r.source === '고정길이' && (!nonneg(r.offset) || !pos(r.length))) e.push(tag + '위치/길이 확인.');
      else if (r.source === '구분자' && (!r.delimiter || !pos(r.index))) e.push(tag + '구분자/순번 확인.');
      else if (!['고정길이', '구분자'].includes(r.source) && !r.selector.trim()) e.push(tag + '추출 위치 입력 필요.');
    });
  }
  if (kind === 'value-validation') {
    if (!pos(f.cost)) e.push('비용 한도: 양의 정수(승인 상한은 서버 검증).');
    d.rules.forEach((r, i) => {
      if (!r.item || !r.expression.trim() || !r.errorCode.trim() || !r.message.trim())
        e.push(`검증 조건 ${i + 1}: 항목·CEL·오류 코드·메시지 필수.`);
      if (r.condition === '길이' && (!nonneg(r.min) || !nonneg(r.max) || Number(r.min) > Number(r.max)))
        e.push(`검증 조건 ${i + 1}: 최소/최대 길이 확인.`);
      if (r.condition === '정규식') {
        if (!r.regex.trim()) e.push(`검증 조건 ${i + 1}: 패턴 필수.`);
        else
          try {
            new RegExp(r.regex);
          } catch {
            e.push(`검증 조건 ${i + 1}: 패턴 형식 오류.`);
          }
      }
    });
  }
  if (kind === 'value-assignment')
    d.rules.forEach((r, i) => {
      const tag = `값 설정 ${i + 1}: `;
      if (r.destination === 'HTTP Header' && (!header(r.selector) || protectedHeader(r.selector)))
        e.push(tag + '유효하고 보호 대상이 아닌 Header 필요.');
      if (r.destination === 'JSON Body' && (!r.selector.trim() || f.transfer !== '일반 HTTP'))
        e.push(tag + '제한 JSON 경로 및 일반 HTTP 본문에서만 가능.');
      const noValue = ['DELETE', 'ALLOW', 'DENY', 'KEEP', 'REMOVE'].includes(r.action);
      if (noValue && r.source !== '없음') e.push(tag + '값 불필요 동작의 출처는 없음.');
      if (!noValue && r.source === '없음') e.push(tag + '값 출처 필수.');
      if (r.source === '등록 항목' && !r.item) e.push(tag + '등록 항목 선택 필요.');
      if (r.source === '고정값' && (!r.fixed || !safe(r.fixed))) e.push(tag + '안전한 고정값 필요.');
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
    if (Number(f.probe) > Number(f.local)) e.push('Half-open probe는 한 대 동시 한도 이내.');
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
export function previewPolicy(kind: PolicyRoute, d: PolicyDraft): string {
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
  if (kind === 'value-validation')
    return (
      '입력 구조는 입력 검증 버튼에서 별도 확인합니다. CEL 컴파일/비용/실제 판정은 서버 전용입니다. 이 시안은 임의 CEL을 실행하거나 성공으로 표시하지 않습니다.\n예상 결과: ' +
      (d.expected || '미입력')
    );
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
  if (kind === 'value-extraction') {
    const r = d.rules[0];
    if (!r) return '추출 위치 없음';
    let obj: unknown;
    try {
      obj = JSON.parse(d.sample);
    } catch {
      return '가상 Header/Body 샘플은 JSON 객체로 입력하세요.';
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return 'JSON 객체 필요';
    const o = obj as Record<string, unknown>;
    let v: unknown;
    if (r.source === 'Header') {
      const hs = Object.keys(o).filter(k => k.toLowerCase() === r.selector.toLowerCase());
      if (hs.length > 1) return '대소문자 중복 Header · 판정 불가';
      const h = hs[0];
      if (h && !protectedHeader(h)) v = o[h];
    } else if (r.source === 'JSON' && /^\$\.[A-Za-z0-9_]+$/.test(r.selector)) v = o[r.selector.slice(2)];
    else return '해당 selector의 실제 해석·타입·비용 판정은 서버 시험에서 확인합니다.';
    if (v !== undefined && v !== null && typeof v === 'object' && !Array.isArray(v))
      return '스칼라 값만 표시할 수 있습니다.';
    if (typeof v === 'string' && (!safe(v) || v.length > Number(f.maxLength)))
      return '길이 또는 제어문자 제한으로 샘플 원문을 표시하지 않습니다.';
    return v === undefined
      ? '누락 예시 · 실제 후보 우선순위/타입 검증은 서버 소유'
      : Array.isArray(v)
        ? '다중값 예시 · 운영 정책 검증 필요'
        : `가상 첫 위치 결과: ${String(v)}\n실제 전체 후보·길이·타입·민감도 판정은 서버 소유.`;
  }
  return `원본 가상 입력\n${d.sample || '미입력'}\n변경 예정 규칙 ${d.rules.length}건: ${d.rules.map(r => `${r.action} ${r.destination} ${r.selector}`).join(', ')}\n실제 전후 전문 비교·보호·충돌·타입은 서버 시험에서 확인합니다. 원본/운영 상태는 변경하지 않습니다.`;
}
