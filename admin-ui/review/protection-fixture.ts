import type {
  ProtectionSnapshot,
  ProtectionObservation
} from '../src/features/traffic-control/model/protection-observation';
/** 오프라인 업무 데이터만. 임계 숫자는 운영 승인값이 아니다. */
export function protectionFixture(environment: string): ProtectionSnapshot {
  const observedAt = '2026-12-17T11:20:00Z',
    since = '2026-12-17T11:18:00Z',
    next = '2026-12-17T11:20:05Z';
  const common = {
    policyOrigin: '공통 기본 정책 상속',
    observedAt,
    since,
    nextProbe: next,
    manual: false,
    security: false,
    fresh: true,
    affectedApis: [],
    affectedCount: 0,
    history: []
  };
  const records: ProtectionObservation[] = [
    {
      ...common,
      id: 'endpoint-pay',
      scope: 'ENDPOINT',
      policyOrigin: 'TGT Endpoint 예외 정책',
      target: 'TAH-PAY-001 / EP-02',
      state: 'OPEN',
      reason: '연결 Timeout 연속 발생',
      effectiveThreshold: '연속 실패 5회 / 최소 표본 20건',
      resource: '연결 Pool 8/8',
      affectedApis: ['API-PAY-0001'],
      affectedCount: 1,
      history: [
        {at: since, description: '연결 실패로 Endpoint 자동 차단'},
        {at: '2026-12-17T11:19:00Z', description: '제한된 복구 확인 실패 · 차단 유지'}
      ]
    },
    {
      ...common,
      id: 'client-orders',
      scope: 'CLIENT',
      target: 'CLIENT-ORD-001',
      state: 'LIMIT',
      reason: 'Client 동시 처리 한도 도달',
      effectiveThreshold: '동시 처리 최대 32건',
      resource: '32/32건',
      affectedApis: ['API-ORD-0001'],
      affectedCount: 1
    },
    {
      ...common,
      id: 'group-erp',
      scope: 'GROUP',
      target: 'ERP-GROUP',
      state: 'RECOVERING',
      reason: '공유 Pool 포화 후 제한 복구',
      effectiveThreshold: '복구 단계 4/32건',
      resource: '3/4건',
      manual: true,
      affectedCount: 2,
      affectedApis: ['API-ERP-0001', 'API-ERP-0002']
    },
    {
      ...common,
      id: 'aux-export',
      scope: 'AUX',
      target: '관리자 Excel 다운로드',
      state: 'LIMIT',
      reason: '노드 메모리 여유 부족',
      effectiveThreshold: '보조 작업 동시 2건',
      resource: '2/2건'
    },
    {
      ...common,
      id: 'consumer-orders',
      scope: 'CONSUMER',
      target: 'ORD-CONSUMER-01',
      state: 'UNKNOWN',
      fresh: false,
      reason: '관측 유효기간 만료',
      resource: '미확인',
      effectiveThreshold: '미확인',
      affectedCount: null,
      nextProbe: null
    },
    {
      ...common,
      id: 'normal-acc',
      scope: 'TGT',
      target: 'TAH-ACC-001',
      state: 'NORMAL',
      reason: '정상',
      effectiveThreshold: '동시 처리 최대 64건',
      resource: '12/64건',
      since: null,
      nextProbe: null,
      affectedCount: 0
    },
    {
      ...common,
      id: 'src-002',
      scope: 'SRC',
      target: 'SAH-EXT-001',
      state: 'WARN',
      reason: '수신 연결 사용량 증가',
      effectiveThreshold: '주의 60% / 제한 75%',
      resource: '64/100 연결',
      affectedCount: 1,
      affectedApis: ['API-ORD-0002'],
      nextProbe: null
    },
    {
      ...common,
      id: 'api-auth',
      scope: 'API',
      target: 'API-AUTH-0001',
      state: 'NORMAL',
      reason: '자동 제한 없음',
      effectiveThreshold: '동시 처리 최대 16건',
      resource: '2/16건',
      security: true,
      affectedCount: 1,
      affectedApis: ['API-AUTH-0001'],
      since: null,
      nextProbe: null
    },
    {
      ...common,
      id: 'node-01',
      scope: 'NODE',
      target: 'GW-NODE-01',
      state: 'WARN',
      reason: 'Direct Memory 여유 감소 · 보조 제한',
      effectiveThreshold: '주의 60% / 제한 75%',
      resource: '68% 사용',
      affectedCount: null,
      nextProbe: null
    }
  ];
  return {environment, observedAt, records, partial: true};
}
