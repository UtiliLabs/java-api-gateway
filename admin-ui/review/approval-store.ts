import {reviewEvents} from './review-events';
import {adapterSample} from './adapter-catalog';
import {
  validateDecision,
  ApprovalChange,
  ApprovalCheck,
  ApprovalDecision,
  ApprovalError,
  ApprovalEvent,
  ApprovalPort,
  ApprovalRequestView,
  ApprovalType
} from '../src/features/api-approval/model/approval-request';
import {receiveLocation, serverSummary} from './configuration-projection';
/**
 * 검토(Mock) 전용 거래 신청 승인 저장소. 목록 행과 거래·Adapter·Client 표본에서 실제 업무처럼 보이는 판단 정보를 만든다.
 * 실제 승인 권위·검증 엔진이 아니며 새로고침 시 초기화된다. 승인/반려는 '승인 대기' 건만 허용한다.
 */
type Rows = () => Record<string, string[][]>;
const reasons: Record<ApprovalType, readonly string[]> = {
  등록: [
    '신규 모바일 주문 채널 오픈(2027-01-05) 대응 거래 등록',
    '협력사 연계 확대에 따른 신규 조회 거래 등록',
    '배치 이관 프로젝트로 기존 파일 연계를 거래로 전환'
  ],
  변경: [
    '연말 트래픽 증가로 응답 지연 발생(INC-2612-041) · 제한 시간 상향 요청',
    '대상 시스템 v2 전환(2026-12-20 배포)에 따른 대상 URI 변경',
    '보안 점검 결과 외부 구간 상호 인증(mTLS) 적용 요청',
    '정산 마감 기간 호출량 증가 대비 처리 한도 상향'
  ],
  '사용 권한': [
    '신규 서비스 오픈을 위한 거래 사용 권한 요청',
    '야간 배치 정산 작업에서 조회 권한 필요',
    '고객센터 상담 화면에서 이력 조회 필요'
  ],
  재처리: ['거래 재처리 신청'],
  폐기: ['대체 거래 전환 완료로 미사용 거래 폐기']
};
const changeSets = [
  (t: string) => [{field: '전체 제한 시간', before: t, after: '8초'}],
  (_: string, path: string) => [{field: 'TGT Endpoint', before: path, after: path.replace('/v1/', '/v2/').replace(/^\/(?!v2)/, '/v2/')}],
  () => [
    {field: '인증 방식', before: 'OAuth', after: 'OAuth + mTLS'},
    {field: 'Client 인증서', before: '없음 (신규)', after: 'CRT-SHOP-002 (만료 2027-12-31)'}
  ],
  () => [{field: '처리 한도', before: '300 TPS', after: '500 TPS'}]
];
const domainClients: Record<string, readonly string[]> = {
  ORD: ['CLI-SHOP-001', 'CLI-ERP-001'],
  ERP: ['CLI-ERP-002'],
  PAY: ['CLI-SHOP-002'],
  INV: ['CLI-ERP-003'],
  CRM: ['CLI-ERP-004'],
  SHP: ['CLI-SHOP-003'],
  PRD: ['CLI-SHOP-004'],
  BIL: ['CLI-ERP-005'],
  NTF: ['CLI-SHOP-005'],
  DOC: ['CLI-ERP-006']
};
const scopes: Record<string, string> = {GET: 'read', POST: 'write', DELETE: 'write', PUT: 'write'};
const seq = (id: string) => Number(id.replace(/\D/g, '')) || 0;
const iso = (v: string, plusSec = 0) => {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?/.exec(v) || /^()(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?/.exec(v);
  if (!m) return v;
  const base = Date.parse(`${m[1] || '2026'}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}+09:00`) + plusSec * 1000;
  return new Date(base + 9 * 3600 * 1000).toISOString().slice(0, 19) + '+09:00';
};
const people: Record<string, string> = {
  '강민준': 'dev01',
  '윤서준': 'dev02',
  '장예린': 'dev03'
};

export function createApprovalStore(
  rows: Rows,
  currentUser: () => string,
  /** 실효 권한 판정(04 U52). 서버처럼 결정 직전에 다시 확인한다. */
  can: (key: string) => boolean = () => true
): ApprovalPort {
  const decided = new Map<string, ApprovalEvent>();
  const build = (id: string): ApprovalRequestView => {
    const data = rows();
    const row = (data.approvals || []).find(r => r[0] === id) || (data['api-requests'] || []).find(r => r[0] === id);
    if (!row) throw new ApprovalError('INVALID');
    const [, apiId, apiName, methodUri, , type, requester, at, state] = row;
    const n = seq(id);
    const api = (data.apis || []).find(r => r[0] === apiId);
    const [method, ...uriParts] = methodUri.split(' ');
    // 거래 행: [3] 'TGT 참조(Adapter ID · 설정명) 경로', [4] SRC 참조 목록(' / ' 구분). 대기 제한은 선택한 TGT 설정의 값이다.
    const srcRef = (api?.[4] || 'ADH-0001 · 내부 업무 수신').split(' / ')[0];
    const [srcId, srcChannel] = srcRef.split(' · ');
    const route = /^(.+? · .+?)(?: (\/.*))?$/.exec(api?.[3] || '');
    const [tgtId, tgtChannel] = (route?.[1] || '').split(' · ');
    const srcA = adapterSample(srcId), tgtA = adapterSample(tgtId);
    const srcC = srcA?.channels.find(c => c.name === srcChannel);
    const tgtC = tgtA?.channels.find(c => c.name === tgtChannel);
    const timeout = tgtC?.timeout || '시스템 30초';
    const path = route?.[2] || '/';
    const domain = apiId.split('-')[1] || '';
    const kind = type as ApprovalType;
    const retry = kind === '재처리';
    const proof = data.reprocessEvidence?.find(item => item[0] === id);
    if (retry && (!proof || !can('transaction-logs:view'))) throw new ApprovalError('FORBIDDEN');
    const clients = kind === '사용 권한' ? [(domainClients[domain] || ['CLI-EXT-001'])[n % (domainClients[domain]?.length || 1)]] : [];
    const scopeList = kind === '사용 권한' ? [`${domain.toLowerCase()}.${scopes[method] || 'read'}`] : [];
    const changes: ApprovalChange[] =
      retry ? [{field: '거래 ID', before: row[4], after: '승인 후 신규 발급'},
        {field: '처리 확인 근거', before: '', after: proof![2]}, {field: '중복 방지 근거', before: '', after: proof![3]}] : kind === '등록'
        ? [
            {field: 'SRC Endpoint', before: '없음 (신규)', after: methodUri},
            {field: 'SRC 통신 설정', before: '없음 (신규)', after: srcRef},
            {field: 'TGT', before: '없음 (신규)', after: route?.[1] || tgtId},
            {field: 'TGT Endpoint', before: '없음 (신규)', after: path},
            {field: '전체 제한 시간', before: '없음 (신규)', after: timeout.replace('시스템 ', '')},
            {field: '인증 방식', before: '없음 (신규)', after: 'OAuth'},
            {field: '사용 상태', before: '없음 (신규)', after: '사용'}
          ]
        : kind === '사용 권한'
          ? [
              {field: 'Client 사용 권한', before: '권한 없음', after: clients.join(', ')},
              {field: 'Scope', before: '권한 없음', after: scopeList.join(', ')},
              {field: '허용 기간', before: '권한 없음', after: '2026-12-15 ~ 2027-12-14'}
            ]
          : kind === '폐기'
            ? [{field: '사용 상태', before: '사용', after: '폐기'}]
            : changeSets[n % changeSets.length](timeout.replace('시스템 ', ''), path);
    const certWarn = tgtId === 'ADH-0012';
    const pathError = kind === '변경' && n % 9 === 8;
    const checks: ApprovalCheck[] = [
      {name: '수신 URI 중복', level: '통과', detail: `${methodUri} · 같은 SRC에 중복 없음`},
      {name: 'SRC·TGT 통신 설정 상태', level: '통과', detail: `${srcRef} 사용 · ${route?.[1] || '미지정'} 사용 · 방향(수신/송신)·자기 호출 검사 통과`},
      certWarn
        ? {name: 'TGT 서버 인증서', level: '주의', detail: 'CRT-PAY-002 만료 21일 전(2027-01-05) · 갱신 일정 확인 필요'}
        : {name: 'TGT 서버 인증서', level: '통과', detail: '유효 · 만료 2027-06-01'},
      pathError
        ? {name: '대상 URI 형식', level: '실패', detail: '경로 변수 {id}가 수신 URI와 일치하지 않음'}
        : {name: '정책 참조', level: '통과', detail: '호출량·응답 코드 정책 참조 유효'}
    ];
    const related = (data.apis || [])
      .filter(r => r[0] !== apiId && (r[3] || '').startsWith(tgtId + ' '))
      .map(r => r[0])
      .slice(0, 4);
    const history: ApprovalEvent[] = [
      {at: iso(at), actor: `${requester} (${people[requester] || '미등록 사용자'})`, action: `${kind} 신청`},
      {at: iso(at, 2), actor: '시스템', action: pathError ? '사전 검증 실패 1건' : '사전 검증 완료'}
    ];
    if (retry) {
      checks.splice(0, checks.length, {name: '재처리 근거', level: '주의', detail: '신청자가 제공한 근거입니다. 대상 시스템의 처리 여부와 중복 방지 조건을 확인하세요.'});
      history.splice(0, history.length, {at: iso(at), actor: requester, action: '재처리 신청'});
    }
    const done = decided.get(id);
    if (done) history.push(done);
    else if (retry && state === '승인 완료') history.push({at: iso(at), actor: requester, action: '즉시 승인'});
    else if (state === '승인 완료')
      history.push({at: iso(at, 1800), actor: '정하은 (ops05)', action: '승인', comment: '운영 반영 일정(야간 배포) 확인 후 승인'});
    else if (state === '반려')
      history.push({
        at: iso(at, 1500),
        actor: '정하은 (ops05)',
        action: '반려',
        comment: '영향 Client 담당자 합의 내역이 없습니다. 합의 후 재신청 바랍니다.'
      });
    return {
      id,
      type: kind,
      state: state as ApprovalRequestView['state'],
      requester,
      requesterId: retry ? requester : people[requester] || '미등록 사용자',
      approvalBlocked: retry && requester === currentUser() && !reviewEvents.choices?.().immediateApproval
        ? '재처리는 다른 승인자가 확인해야 합니다.' : undefined,
      requestedAt: iso(at),
      reason: retry ? proof![1] : reasons[kind][n % reasons[kind].length],
      environment: '개발',
      api: {id: apiId, name: apiName, method, uri: uriParts.join(' ')},
      // 승인 화면도 거래가 고른 통신 설정을 'Adapter ID · 설정명'으로 보인다(04 U79).
      source: {
        id: srcC ? srcRef : srcId,
        name: srcA?.name || '미확인',
        protocol: 'HTTPS',
        location: receiveLocation('HTTP', srcC?.endpoint || '')
      },
      target: {
        id: route?.[1] || '미지정',
        name: tgtA?.name || '미확인',
        protocol: /^http:/i.test(tgtC?.endpoint || '') ? 'HTTP' : 'HTTPS',
        location: tgtC ? serverSummary(tgtC.endpoint.split(',')) : '미확인',
        path,
        timeout
      },
      authentication: kind === '변경' && n % changeSets.length === 2 ? 'OAuth → OAuth + mTLS' : 'OAuth (Client Credentials)',
      clients,
      scopes: scopeList,
      changes,
      impact: {
        clients: (domainClients[domain]?.length || 1) + (n % 3),
        dailyCalls: `${((n * 7919) % 90000 + 3000).toLocaleString('ko-KR')}건`,
        relatedApis: related
      },
      checks,
      history
    };
  };
  return {
    async read(id) {
      return build(id);
    },
    async decide(id, decision: ApprovalDecision, comment) {
      const view = build(id);
      if (view.state !== '승인 대기') throw new ApprovalError('STATE_CHANGED');
      if (view.type === '재처리' && decision === '승인' && view.requesterId === currentUser() && !reviewEvents.choices?.().immediateApproval) throw new ApprovalError('FORBIDDEN');
      if (!can(view.type === '재처리' ? 'transaction-logs:approve' : 'api-requests:approve')) throw new ApprovalError('FORBIDDEN');
      if (decision === '반려' && view.requesterId === currentUser()) throw new ApprovalError('FORBIDDEN');
      if (validateDecision(decision, comment)) throw new ApprovalError('INVALID');
      if (decision === '승인' && view.checks.some(c => c.level === '실패')) throw new ApprovalError('INVALID');
      const data = rows();
      const next = decision === '승인' ? '승인 완료' : '반려';
      for (const screen of ['approvals', 'api-requests'])
        for (const r of data[screen] || []) if (r[0] === id) r[r.length - 1] = next;
      decided.set(id, {
        at: new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 19) + '+09:00',
        actor: `${data['admin-accounts']?.find(r => r[0] === currentUser())?.[1] || '시스템 관리자'} (${currentUser()})`,
        action: decision,
        comment: comment || undefined
      });
      return build(id);
    }
  };
}
