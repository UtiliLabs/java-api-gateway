/**
 * 정책 5종(값 추출·값 검증·값 설정·응답 코드·호출량·부하)의 상세 읽기 모델(검토 대역).
 * 상세 화면, 진행 중인 변경의 비교 표, 수정 양식의 초깃값이 모두 여기 한 곳을 쓴다. 그래서 같은 정책이 화면마다 다른 값으로 보이지 않는다.
 * 실제 제품에서는 서버가 돌려주는 정책 원본(활성 버전·변경 후보)이 표본(policySeed) 자리를 맡는다.
 */
import type {DetailField, DetailSection, DetailView} from '../src/shared/ui/pages/detail-view';
import type {Values} from '../src/shared/ui/forms/record-spec';
import {tradePolicies, tradesWhere} from './api-references';
import {specSections, tradeSection, type Row, type Rows} from './detail-parts';
import {newPolicy, policyIdLabels, type PolicyDraft, type PolicyRoute} from './policy-review-model';
import {reviewEvents} from './review-events';

/** 검증 규칙 한 줄 요약(상세 표). 길이 단위(문자·byte)를 반드시 함께 보인다. */
function validationSummary(x: Record<string, string>): string {
  switch (x.condition) {
    case '허용값': return `허용값 ${x.allowed}`;
    case '데이터 타입': return `타입 ${x.dataType}`;
    case '정확한 길이': return `길이 = ${x.exact} ${x.unit}`;
    case '길이 범위': return `길이 ${x.min}~${x.max} ${x.unit}`;
    case '정규식': return `정규식 ${x.regex}`;
    case '복합': return `복합(${x.logic.startsWith('하나') ? 'OR' : 'AND'}) ` + x.terms.split('\n').map(t => t.split('\t').join(' ')).join(' / ');
    default: return x.condition;
  }
}
export function policySeed(screen: string, r: Row): {description: string; rules: Record<string, string>[]; fields?: Record<string, string>} | undefined {
  const id = r[0];
  const base = {encoding: 'UTF-8', namespace: '', offset: '0', length: '1', unit: '문자', delimiter: ',', index: '1', escape: '', quote: ''};
  switch (screen) {
    case 'value-extraction': {
      // TCP 전문 표본(ADT-0001: 'JAG1' + 명령코드 4 + 계좌 12 + 금액 8, EUC-KR 고정길이)의 위치 정의.
      const tcpFixed: Record<string, [string, string, string]> = {TCP_CMD: ['4', '4', '명령코드'], ACCT_NO: ['8', '12', '계좌번호'], TX_AMOUNT: ['20', '8', '거래 금액']};
      if (tcpFixed[id]) {
        const [offset, length] = tcpFixed[id];
        return {
          description: `${r[1]}(${id})를 TCP 요청 전문 본문의 ${offset}번째 byte부터 ${length}byte에서 읽습니다(EUC-KR).`,
          rules: [{...base, source: '고정길이', selector: '', offset, length, unit: 'byte', encoding: 'EUC-KR', missing: '오류', multiple: '오류'}]
        };
      }
      const lower = id.toLowerCase();
      const candidates = [
        {source: 'Header', selector: `X-${id.replace(/_/g, '-')}`},
        {source: 'JSON', selector: `$.header.${lower}`},
        {source: 'JSON', selector: `$.data.${lower}`},
        {source: 'XML', selector: `/Envelope/Header/${id}`},
        {source: 'Header', selector: `X-${id}`}
      ];
      const count = Math.max(1, Math.min(5, Number(r[3]) || 1));
      return {
        description: `${r[1]}(${id})를 ${r[2]} 전문에서 찾습니다. 등록한 위치를 차례로 찾고 처음 찾은 값을 사용합니다.`,
        fields: ['GLOBAL_ID','TRANSACTION_ID'].includes(id) ? {purpose:'거래 ID'} : {},
        rules: candidates.slice(0, count).map((c, i) => ({
          ...base,
          ...c,
          missing: i === count - 1 ? '오류' : '다음 위치',
          multiple: '오류'
        }))
      };
    }
    case 'value-validation': {
      const rule = (x: Record<string, string>) => ({
        commands: '', allowed: '', dataType: '문자열', exact: '', min: '0', max: '80', unit: '문자', regex: '', logic: '모두 만족 (AND)', terms: '',
        whenItem: '', whenOp: '같음', whenValue: '', expression: '', ...x
      });
      if (id === 'VAL-COR-001')
        return {
          description: `${r[1]} · TCP 전문의 명령코드(TCP_CMD)에 따라 계좌번호·금액을 다르게 확인합니다.`,
          fields: {commandItem: 'TCP_CMD', sampleProtocol: 'TCP', cost: '1000'},
          rules: [
            rule({commands: '0101,0102', item: 'ACCT_NO', condition: '필수', errorCode: 'E-3001', message: '계좌번호 누락'}),
            rule({commands: '0101,0102', item: 'ACCT_NO', condition: '정확한 길이', exact: '12', unit: 'byte', errorCode: 'E-3002', message: '계좌번호 길이 오류'}),
            rule({commands: '0102', item: 'TX_AMOUNT', condition: '데이터 타입', dataType: '숫자 문자열', errorCode: 'E-3003', message: '금액 형식 오류'}),
            rule({commands: '0102', item: 'ACCT_NO', condition: '복합', logic: '하나 이상 만족 (OR)', terms: 'ACCT_NO\t시작\t3021\nACCT_NO\t시작\t1002', errorCode: 'E-3004', message: '지원하지 않는 계좌 종류'})
          ]
        };
      return {
        description: `${r[1]} · 업무 시스템 호출 전에 필수값과 형식을 확인합니다.`,
        rules: [
          rule({item: 'CHANNEL_CODE', condition: '허용값', allowed: 'WEB,APP,BATCH', errorCode: 'E-1001', message: '채널 코드 오류'}),
          rule({item: 'TRANSACTION_ID', condition: '정규식', regex: '^[A-Za-z0-9-]{20,36}$', errorCode: 'E-1002', message: '거래 ID 형식 오류'}),
          rule({item: 'ORDER_ID', condition: '정확한 길이', exact: '12', unit: '문자', errorCode: 'E-2001', message: '주문 번호 길이 오류'})
        ]
      };
    }
    case 'value-assignment':
      return {
        description: `${r[1]} · 대상 시스템으로 보내기 전에 ${r[3]} 값을 설정합니다.`,
        rules: [
          id === 'FWD-COM-001'
            ? {destination: 'HTTP Header', selector: 'X-Trace-ID', action: 'SET', source: '대표 거래 ID', item: '', fixed: '', condition: '항상', conflict: '명시 변경'}
            : {destination: 'JSON Body', selector: '$.header.systemCode', action: 'SET', source: '등록 항목', item: 'SYSTEM_CODE', fixed: '', condition: '항상', conflict: '기존 값 유지'}
        ]
      };
    case 'response-mapping': {
      const jag = r[2].startsWith('JAG.');
      return {
        description: `${r[1]} · ${jag ? 'JAG 자체 판정' : '대상 시스템 응답'} 코드를 호출자에게 표준 코드로 돌려줍니다.`,
        rules: [{stage: jag ? 'JAG 자체 오류' : '대상 응답', original: r[2], final: r[3], internal: `${id}-01`, message: r[4], headers: 'Content-Type: application/json'}],
        fields: {status: r[3]}
      };
    }
    case 'traffic-control':
      return {
        description: `${r[1]} · 초당 ${r[3]}건을 넘으면 ${r[4]}합니다.`,
        rules: [],
        fields: {scope: r[2] === '시스템' ? '시스템' : 'TGT', target: r[2] === '시스템' ? '' : r[2], rate: r[3], minute: String(Number(r[3]) * 60), burst: r[3], queue: '200', wait: '2000'}
      };
    default:
      return undefined;
  }
}

/** 표본 행의 정책 원본. 목록에 없는 값은 새 정책 기본값과 표본 규칙으로 채운다(상세와 수정 양식이 같은 값을 쓴다). */
export function samplePolicy(kind: PolicyRoute, row: Row): PolicyDraft {
  const base = newPolicy(kind, String(row[0]), String(row[1]), row[2] === '응답' ? '응답' : '요청');
  const seed = policySeed(kind, row);
  return {
    ...base,
    description: seed?.description || '',
    enabled: row[screenUse[kind]] !== '미사용',
    fields: {...base.fields, ...seed?.fields},
    rules: seed?.rules.length ? seed.rules.map(r => ({...base.rules[0], ...r})) : base.rules
  };
}
/** 목록 행에서 '사용 여부' 열의 자리. */
const screenUse: Record<PolicyRoute, number> = {
  'value-extraction': 4,
  'value-validation': 4,
  'value-assignment': 5,
  'response-mapping': 5,
  'traffic-control': 5
};

/** 정책 원본 → 목록 행(그 메뉴의 목록 열 순서). 새 정책을 저장하거나 변경을 적용하면 목록이 이 행으로 바뀐다. */
export function policyRow(kind: PolicyRoute, d: PolicyDraft): string[] {
  const use = d.enabled ? '사용' : '미사용',
    first = d.rules[0] || {},
    rules = String(d.rules.length);
  switch (kind) {
    case 'value-extraction':
      return [d.id, d.name, d.direction, rules, use];
    case 'value-validation':
      return [d.id, d.name, d.direction, '검증됨', use];
    case 'value-assignment':
      return [d.id, d.name, d.direction, first.destination || '—', rules, use, '변경 저장'];
    case 'response-mapping':
      return [d.id, d.name, first.original || '—', first.final || '—', first.message || d.fields.template || '—', use];
    case 'traffic-control':
      return [d.id, d.name, d.fields.scope === '시스템' ? '시스템' : d.fields.target || d.fields.scope, d.fields.rate, '제한 응답', use];
  }
}

const count = (v: string, unit: string) => (v && Number.isFinite(Number(v)) ? `${Number(v).toLocaleString()}${unit}` : v || '—');
/** 추출 위치: 고정길이·구분자는 위치와 길이를, 나머지는 선택자를 보인다. */
const extractAt = (x: Record<string, string>) =>
  x.source === '고정길이' ? `${x.offset}번째부터 ${x.length}${x.unit}` : x.source === '구분자' ? `'${x.delimiter}'로 나눈 ${x.index}번째` : x.source === 'XML' && x.namespace ? x.selector+' ('+x.namespace+')' : x.selector;
/** 적용 범위 두 칸(범위·대상 ID). 시스템 범위는 대상이 없다. */
const scopeOf = (f: Record<string, string>): DetailField[] => [['적용 범위', f.scope], ...(f.scope === '시스템' ? [] : [['범위 대상 ID', f.target || '—'] as DetailField])];

/** 메뉴별 기본 정보 항목(ID·이름·사용 여부 뒤에 이어진다). 항목 이름·순서는 수정 화면(PolicyReviewEditor)과 같다(04 U124). */
function basics(kind: PolicyRoute, d: PolicyDraft): DetailField[] {
  const f = d.fields;
  switch (kind) {
    case 'value-extraction':
      return [
        ['방향', d.direction],
        ['값 타입', f.type],
        ['최대 길이', count(f.maxLength, '자')],
        ['필수 여부', f.required],
        ['민감도', f.sensitivity],
        ['허용 용도', f.purpose],
        ['거래별 재정의', f.override]
      ];
    case 'value-validation':
      return [['방향', d.direction], ['명령코드 항목', f.commandItem || '선택 안 함'], ['검사 비용 한도', count(f.cost, '')]];
    case 'value-assignment':
      return [
        ['방향', d.direction],
        ['기본 전달 방식', f.base],
        ['전송 유형', f.transfer]
      ];
    case 'response-mapping':
      return [
        ['종류', f.kind],
        ...(f.kind === '오류 메시지'
          ? ([['언어', f.language], ['HTTP 상태', f.status], ['허용 변수', f.variables || '—'], ['메시지 템플릿', f.template || '—']] as DetailField[])
          : [...scopeOf(f), ['상속 정책 ID', f.inherit || '—'] as DetailField, ['전송 유형', f.transfer || '—'] as DetailField])
      ];
    case 'traffic-control':
      return [...scopeOf(f), ['공유 용량 그룹 ID', f.shared || '—']];
  }
}
/** 메뉴별 고유 내용(규칙 표 또는 한도). */
function contents(kind: PolicyRoute, d: PolicyDraft): DetailSection[] {
  const f = d.fields,
    rules = d.rules;
  const caption = `${rules.length}개`;
  switch (kind) {
    case 'value-extraction':
      return [
        {
          title: '추출 위치',
          caption: `${caption} · 위에서부터 먼저 찾은 값을 사용`,
          table: {columns: ['순서', '출처', '추출 위치', '누락 처리', '다중값 처리'], rows: rules.map((x, i) => [String(i + 1), x.source, extractAt(x), x.missing, x.multiple])}
        }
      ];
    case 'value-validation':
      return [
        {
          title: '검증 규칙',
          caption,
          table: {
            columns: ['순서', '적용 명령코드', '항목', '검사', '실패 시 오류'],
            rows: rules.map((x, i) => [String(i + 1), x.commands || '전체', x.item, validationSummary(x), `${x.errorCode} ${x.message}`])
          }
        }
      ];
    case 'value-assignment':
      return [
        {
          title: '설정 규칙',
          caption,
          table: {
            columns: ['순서', '목적지', '목적지 위치', '동작', '값 출처', '적용 조건', '충돌 처리'],
            rows: rules.map((x, i) => [
              String(i + 1),
              x.destination,
              x.selector,
              x.action,
              x.source === '등록 항목' ? `추출 항목 ${x.item}` : x.source === '고정값' ? `고정값 ${x.fixed}` : x.source,
              x.condition || '항상',
              x.conflict
            ])
          }
        }
      ];
    case 'response-mapping':
      return f.kind === '오류 메시지'
        ? []
        : [
            {
              title: '응답 변환',
              caption,
              table: {
                columns: ['순서', '오류 발생 위치', '원본 코드', '최종 코드', '메시지'],
                rows: rules.map((x, i) => [String(i + 1), x.stage, x.original, x.final, x.message])
              }
            }
          ];
    case 'traffic-control':
      return [
        {
          title: '호출 한도',
          fields: [
            ['초당 호출 한도', count(f.rate, '건')],
            ['60초 호출 한도', count(f.minute, '건')],
            ['순간 허용량', count(f.burst, '건')],
            ['일 Quota', f.daily ? count(f.daily, '건') : '없음'],
            ['월 Quota', f.monthly ? count(f.monthly, '건') : '없음'],
            ['Quota 시간대', f.timezone || '—'],
            ['초과 시 처리', '제한 응답(429)']
          ]
        },
        {
          title: '동시 처리와 크기',
          fields: [
            ['한 대 동시 처리', count(f.local, '건')],
            ['서버군 동시 처리', count(f.global, '건')],
            ['대기열 상한', count(f.queue, '건')],
            ['최대 대기', count(f.wait, 'ms')],
            ['요청 최대 크기', count(f.requestBytes, '바이트')],
            ['응답 최대 크기', count(f.responseBytes, '바이트')],
            ['Header 최대 크기', count(f.headerBytes, '바이트')]
          ]
        },
        {
          title: '장애 제어',
          fields: [
            ['연결 제한 시간', count(f.connect, 'ms')],
            ['유휴 연결 종료', count(f.idle, 'ms')],
            ['전체 제한 시간', count(f.total, 'ms')],
            ['차단 기준 단위', f.thresholdType],
            ['차단 기준', `실패 ${f.failure}${f.thresholdType === '비율' ? '%' : '회'}`],
            ['차단 유지 시간', count(f.open, 'ms')],
            ['재개 확인 호출', count(f.probe, '건')],
            ['판정 최소 호출', count(f.minCalls, '건')],
            ['재시도 횟수', Number(f.retry) > 0 ? `${f.retry}회` : '안 함'],
            ...(Number(f.retry) > 0 ? ([['재시도 간격', count(f.backoff, 'ms')], ['멱등 조건', f.idempotency || '—']] as DetailField[]) : []),
            ['경고 기준', `${f.warning}%`],
            ['위험 기준', `${f.danger}%`],
            ['회복 기준', `${f.recovery}% 이하`],
            ['회복 연속 확인', `${f.observations}회`],
            ['재통제 대기', count(f.cooldown, 'ms')]
          ]
        }
      ];
  }
}
/** 정책 상세 섹션: 기본 정보(ID·이름·상태 먼저) → 그 정책의 규칙 또는 한도. */
export function policySections(kind: PolicyRoute, d: PolicyDraft, applied = true): DetailSection[] {
  const [id, name] = policyIdLabels[kind];
  return [
    {
      title: '기본 정보',
      fields: [
        [id, d.id],
        [name, d.name],
        ['사용 여부', {status: applied ? (d.enabled ? '사용' : '미사용') : '적용 전'}],
        ...basics(kind, d),
        ['설명', d.description || '—']
      ]
    },
    ...contents(kind, d)
  ];
}

/**
 * 정책 사용처(04 U83): 등록 거래의 참조 정책과 다른 규칙의 참조, Adapter의 호출량 정책에서 계산한다.
 * 이 정책을 바꾸거나 중지할 때 영향을 받는 곳이다. 해당하는 종류만 보인다.
 */
function policyUsage(kind: PolicyRoute, id: string, d: Rows): DetailSection[] {
  const trades = tradesWhere(t => tradePolicies(t).includes(id));
  // 값 추출 항목은 값 검증·값 설정 규칙이 참조한다(규칙의 item·terms에 항목 ID).
  const rules =
    kind !== 'value-extraction'
      ? []
      : ([['value-validation', '값 검증'], ['value-assignment', '값 설정']] as const).flatMap(([screen, menu]) =>
          (d[screen] || [])
            .filter(r => (policySeed(screen, r)?.rules || []).some(x => x.item === id || (x.terms || '').split(/\s/).includes(id)))
            .map(r => [r[0], r[1], menu])
        );
  // 호출량·부하 정책은 Adapter 단위로도 쓴다: 그 Adapter를 대상으로 한 정책이 없으면 공통 정책(TRF-COM-001)을 쓴다.
  const own = new Map((d['traffic-control'] || []).map(r => [r[2], r[0]]));
  const adapters = kind !== 'traffic-control' ? [] : (d.adapters || []).filter(r => (own.get(r[0]) || 'TRF-COM-001') === id).map(r => [r[0], r[1]]);
  return [
    ...(kind === 'value-extraction' ? [{title: '이 항목을 쓰는 규칙', caption: `${rules.length}건`, table: {columns: ['규칙 ID', '규칙 이름', '구분'], rows: rules}}] : []),
    ...(kind === 'value-extraction' ? [] : [tradeSection('사용 거래', trades, d)]),
    ...(adapters.length ? [{title: '사용 Adapter', caption: `${adapters.length}건`, table: {columns: ['Adapter ID', 'Adapter 이름'], rows: adapters}}] : [])
  ];
}
/** 정책 5종 상세. 운영 중인 정책 원본이 있으면 그것을, 표본 정책이면 표본 원본을 보인다(진행 중인 변경은 화면이 따로 보인다). */
export function policyDetail(kind: PolicyRoute, r: Row, d: Rows): DetailView {
  const item = reviewEvents.workbookItems?.()[`${kind}|${r[0]}`];
  // 한 번도 적용하지 않은 정책은 현재 값이 없으므로 저장한 내용을 보인다.
  const applied = item ? item.rev > 0 : true;
  const draft = item?.policy || (applied ? undefined : item?.candidate?.policy) || samplePolicy(kind, r);
  return {title: `${r[1]} · ${r[0]}`, sections: [...policySections(kind, draft, applied), ...policyUsage(kind, r[0], d)]};
}
/** 통신·비동기 정책 상세: 등록 화면과 같은 항목 + 사용 거래. */
export const communicationDetail = (r: Row, d: Rows, v: Values): DetailView => ({
  title: `${r[1]} · ${r[0]}`,
  sections: [...specSections('communication-policies', v), tradeSection('사용 거래', tradesWhere(t => tradePolicies(t).includes(r[0])), d)]
});
