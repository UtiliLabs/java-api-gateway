/**
 * 검토(Mock) 전용: 통합 Adapter 표본(04 U79). Adapter 목록·상세·입력 초안·거래 선택지가 모두 이 한 곳을 쓴다.
 * - Adapter = 프로토콜 계열 하나 + 통신 설정 0:N(수신 계열·송신 계열). 송신 설정 안의 대상 서버는 1:N.
 * - 표본 ID는 새 표준(AD + 프로토콜-번호 4자리)이다. `legacy`는 U79 이전 표본 ID(SAH·TAH 등)와 그 통신 설정의 대응으로,
 *   검토 자료·문서의 참조를 옮길 때만 쓴다. 실제 설치의 이전 형식 ID는 바꾸지 않고 그대로 유효하다(04 U79 ⑥).
 * 실제 제품은 서버가 준 Adapter 목록(config_object ADAPTER + 활성 version document의 channels)이 이 자리를 맡는다.
 */
import {defaultTcp, type TcpFields} from './tcp-model';
import {defaultFile, defaultJdbc, type FileFields, type JdbcFields} from './batch-adapter-model';
import {defaultMessaging, type MessagingFields} from './messaging-model';
import {defaultHttp, type HttpFields} from './http-model';
import {
  adapterHealth,
  channelIdOf,
  channelRef,
  familyChannels,
  functionDirection,
  functionLabel,
  type AdapterFamily,
  type ChannelFunction
} from '../src/shared/config/adapter-channels';

/** 통신 설정 표본. 송신 계열은 endpoint에 대상 서버를 쉼표로 나열한다(분배·장애 제외 단위). */
export interface ChannelSample {
  /** 불변 내부 키(서버 생성, 화면에 보이지 않음). */
  readonly key: string;
  /** 설정명(Adapter 안에서 고유, 거래·로그에 'Adapter ID · 설정명'으로 보임). */
  readonly name: string;
  readonly fn: ChannelFunction;
  readonly enabled: boolean;
  readonly endpoint: string;
  /** 관측 상태(인스턴스 보고 요약): 정상·장애·사용 중지·미확인. 송신 계열은 대상 서버별 상태를 servers에 둔다. */
  readonly state: '정상' | '장애' | '사용 중지' | '미관측' | '적용 실패';
  readonly servers?: readonly (readonly [string, '정상' | '장애' | '미관측'])[];
  readonly timeout?: string;
  readonly http?: HttpFields;
  readonly tcp?: TcpFields;
  readonly messaging?: MessagingFields;
  readonly jdbc?: JdbcFields;
  readonly file?: FileFields;
  /** U79 이전 표본 ID(이 설정이 옮겨 온 SRC·TGT Adapter). */
  readonly legacy?: string;
}
export interface AdapterSample {
  readonly id: string;
  readonly name: string;
  readonly family: AdapterFamily;
  readonly description: string;
  readonly channels: readonly ChannelSample[];
}

/** HTTP Server 표본. port는 업무 Connector 포트(8443·8444·8080) 중 하나다 — 설정마다 포트를 열지 않는다(BE-05). */
const server = (key: string, name: string, port: number, legacy?: string, http?: Partial<HttpFields>): ChannelSample => ({
  key, name, fn: 'SERVER', enabled: true, endpoint: `0.0.0.0:${port}`, state: '정상', legacy, ...(http ? {http: {...defaultHttp(), ...http}} : {})
});
const client = (key: string, name: string, hosts: readonly string[], timeout: string, legacy?: string, down: readonly number[] = [], http?: Partial<HttpFields>): ChannelSample => ({
  key,
  name,
  fn: 'CLIENT',
  enabled: true,
  endpoint: hosts.map(h => 'https://' + h).join(', '),
  servers: hosts.map((h, n) => ['https://' + h, down.includes(n) ? '장애' : '정상'] as const),
  state: '정상',
  timeout,
  legacy,
  ...(http ? {http: {...defaultHttp(), ...http}} : {})
});
/** HTTP Client 표본의 세부 값(상태 확인·송신 인증·분배 예시). 나머지 설정은 권장 기본값이다. */
const clientHttp: Readonly<Record<string, Partial<HttpFields>>> = {
  'TAH-ORD-001': {health: 'HTTP', healthPath: '/actuator/health', healthMethod: 'GET', connectMs: '1000'},
  'TAH-ERP-001': {auth: 'OAUTH', oauthTokenUrl: 'https://erp-auth.corp.local/oauth2/token', oauthClientId: 'jag-gateway', oauthScope: 'erp.journal', secretRef: 'SEC-ERP-003', health: 'CONNECT'},
  'TAH-PAY-001': {auth: 'API_KEY', apiKeyHeader: 'X-Pay-Key', secretRef: 'SEC-PAY-001', balance: 'FAILOVER', health: 'HTTP', healthPath: '/ping', healthMethod: 'HEAD', healthCodes: '200,204', poolPerServer: '100'},
  'TAH-CRM-001': {auth: 'BASIC', basicUser: 'jag-crm', secretRef: 'SEC-CRM-001'},
  'TAH-INV-001': {auth: 'FORWARD', forwardHeaders: 'Authorization'}
};

/** 기존 HTTP 수신 표본(포트·이름). 내부·외부 수신은 한 Adapter의 Server 설정 두 개로 묶었다(복수 Server 예시). */
const httpServers: readonly (readonly [string, string, number, string])[] = [
  ['ADH-0002', '모바일 업무 연계', 8443, 'SAH-MOB-001'],
  ['ADH-0003', '배치 업무 연계', 8080, 'SAH-BAT-001'],
  ['ADH-0004', '제휴 업무 연계', 8444, 'SAH-PTN-001'],
  ['ADH-0005', '금융 기관 연계', 8444, 'SAH-FIN-001'],
  ['ADH-0006', '사내 모바일 연계', 8443, 'SAH-MOB-002'],
  ['ADH-0007', '물류 업무 연계', 8443, 'SAH-LGS-001'],
  ['ADH-0008', '관리 업무 연계', 8080, 'SAH-ADM-001'],
  ['ADH-0009', '공공 기관 연계', 8444, 'SAH-GOV-001']
];
/** 기존 HTTP 송신 표본 [이전 ID, 시스템 이름, 서버 대역, 타임아웃]. 순서대로 ADH-0010부터 번호를 받는다. */
const httpClients: readonly (readonly [string, string, number, string])[] = [
  ['TAH-ORD-001', '주문 시스템', 20, '8초'], ['TAH-ERP-001', '전사 자원관리', 21, '시스템 30초'], ['TAH-PAY-001', '결제 시스템', 22, '5초'],
  ['TAH-INV-001', '재고 시스템', 23, '시스템 30초'], ['TAH-CRM-001', '고객관리', 24, '시스템 30초'], ['TAH-SHP-001', '배송 시스템', 25, '시스템 30초'],
  ['TAH-PRD-001', '상품 시스템', 26, '시스템 30초'], ['TAH-BIL-001', '정산 시스템', 27, '시스템 30초'], ['TAH-NTF-001', '알림 시스템', 28, '시스템 30초'],
  ['TAH-DOC-001', '문서 시스템', 29, '시스템 30초'], ['TAH-WMS-001', '창고 관리', 30, '시스템 30초'], ['TAH-SUP-001', '공급사 관리', 31, '시스템 30초'],
  ['TAH-ACC-001', '회계 시스템', 32, '시스템 30초'], ['TAH-MKT-001', '마케팅 시스템', 33, '시스템 30초'], ['TAH-PTS-001', '포인트 시스템', 34, '시스템 30초'],
  ['TAH-CPN-001', '쿠폰 시스템', 35, '시스템 30초'], ['TAH-RET-001', '반품 시스템', 36, '시스템 30초'], ['TAH-RFD-001', '환불 시스템', 37, '시스템 30초'],
  ['TAH-STL-001', '정산 대사', 38, '시스템 30초'], ['TAH-TAX-001', '세금계산서', 39, '시스템 30초'], ['TAH-CAT-001', '상품 카탈로그', 40, '시스템 30초'],
  ['TAH-PRC-001', '가격 관리', 41, '시스템 30초'], ['TAH-MEM-001', '회원 시스템', 42, '시스템 30초'], ['TAH-CS-001', '고객 상담', 43, '시스템 30초'],
  ['TAH-SMS-001', '문자 발송', 44, '시스템 30초'], ['TAH-MAIL-001', '메일 발송', 45, '시스템 30초'], ['TAH-FILE-001', '파일 연계', 46, '시스템 30초'],
  ['TAH-RPT-001', '업무 보고', 47, '시스템 30초'], ['TAH-AUD-001', '업무 감사', 48, '시스템 30초'], ['TAH-EXT-001', '외부 기관 연계', 49, '시스템 30초']
];
const pad = (n: number) => String(n).padStart(4, '0');

export const adapterSamples: readonly AdapterSample[] = [
  {
    id: 'ADH-0001',
    name: '게이트웨이 HTTP 수신',
    family: 'HTTP',
    description: '사내 업무망과 외부 기관이 호출하는 대표 수신 포트(복수 Server 설정)',
    // 외부 기관 수신은 허용 대역과 채널코드 허용 조건(WEB·MOBILE)을 둔 예다.
    channels: [
      server('c-int', '내부 업무 수신', 8443, 'SAH-INT-001'),
      server('c-ext', '외부 기관 수신', 8444, 'SAH-EXT-001', {allowCidrs: '203.0.113.0/24\n198.51.100.20', allowRules: [{item: 'CHANNEL_CODE', values: 'WEB,MOBILE'}], maxBodyBytes: '2097152'})
    ]
  },
  ...httpServers.map(([id, name, port, legacy]) => ({
    id, name, family: 'HTTP' as const, description: name + ' 호출 수신', channels: [server('c-1', name.replace(/ 연계$/, '') + ' 수신', port, legacy)]
  })),
  ...httpClients.map(([legacy, name, net, timeout], n) => ({
    id: 'ADH-' + pad(10 + n),
    name,
    family: 'HTTP' as const,
    description: name + ' 호출',
    channels: [
      // 표본 관측: 결제 운영 서버군 전부 장애(설정 장애), 전사 자원관리·고객관리는 서버 1대 장애(일부 장애). 대시보드 표본과 같다.
      client('c-1', '운영 서버군', [`10.10.${net}.11:8443`, `10.10.${net}.12:8443`], timeout, legacy, legacy === 'TAH-PAY-001' ? [0, 1] : ['TAH-CRM-001', 'TAH-ERP-001'].includes(legacy) ? [1] : [], clientHttp[legacy]),
      // 결제 시스템: 같은 대상 시스템의 다른 서버군을 별도 Client 설정으로 둔 예(복수 Client, 거래가 명시 선택).
      ...(legacy === 'TAH-PAY-001' ? [client('c-2', '대외 승인 서버군', ['10.10.22.21:8443', '10.10.22.22:8443'], '5초')] : [])
    ]
  })),
  {
    id: 'ADT-0001',
    name: '계정계 TCP',
    family: 'TCP',
    description: '계정계 전문 수신·송신(Server와 Client를 한 Adapter에)',
    channels: [
      {
        key: 'c-in', name: '계정계 전문 수신', fn: 'SERVER', enabled: true, endpoint: '0.0.0.0:9100', state: '정상', legacy: 'SAT-COR-001',
        tcp: {...defaultTcp(), codeOffset: '4', codeLength: '4', allowCidrs: '10.20.5.0/24', certificateRef: 'CRT-INT-001', payloadFormat: 'FIXED_TEXT', charset: 'EUC-KR', errorTemplate: 'JAG19999{CODE}'}
      },
      {
        key: 'c-out', name: '계정계 전문 송신', fn: 'CLIENT', enabled: true, endpoint: 'core-a.corp.local:9100, core-b.corp.local:9100', state: '정상', legacy: 'TAT-COR-001',
        servers: [['core-a.corp.local:9100', '정상'], ['core-b.corp.local:9100', '장애']],
        tcp: {...defaultTcp(), maxConnections: '20', certificateRef: 'CRT-INT-001', payloadFormat: 'FIXED_TEXT', charset: 'EUC-KR'}
      }
    ]
  },
  {
    id: 'ADK-0001',
    name: '주문 이벤트 Kafka',
    family: 'KAFKA',
    description: '주문 이벤트 구독과 결과 발행(Consumer·Producer)',
    channels: [
      {key: 'c-in', name: '주문 접수 구독', fn: 'CONSUMER', enabled: true, endpoint: 'kafka-1.corp.local:9093, kafka-2.corp.local:9093', state: '정상', messaging: {...defaultMessaging(), destination: 'order.received', group: 'jag-order', credentialRef: 'SEC-KFK-001', certificateRef: 'CRT-COM-001'}},
      {key: 'c-out', name: '주문 결과 발행', fn: 'PRODUCER', enabled: true, endpoint: 'kafka-1.corp.local:9093, kafka-2.corp.local:9093', state: '정상', messaging: {...defaultMessaging(), destination: 'order.result', credentialRef: 'SEC-KFK-001', certificateRef: 'CRT-COM-001'}}
    ]
  },
  {
    id: 'ADJ-0001',
    name: 'ERP DB',
    family: 'JDBC',
    description: 'ERP 주문 조회와 입금 반영(조회·반영 계정 분리)',
    channels: [
      {key: 'c-q', name: 'ERP 주문 조회', fn: 'QUERY', enabled: true, endpoint: 'jdbc:oracle:thin:@//erp-db.corp.local:1521/ERPPRD', state: '정상', legacy: 'SAD-ERP-001',
        jdbc: {...defaultJdbc(), dbKind: 'Oracle', driverRef: 'DRV-ORACLE', credentialRef: 'SEC-ERP-001', readOnly: true}},
      {key: 'c-a', name: 'ERP 입금 반영', fn: 'APPLY', enabled: true, endpoint: 'jdbc:oracle:thin:@//erp-db.corp.local:1521/ERPPRD', state: '정상', legacy: 'TAD-ERP-001',
        jdbc: {...defaultJdbc(), dbKind: 'Oracle', driverRef: 'DRV-ORACLE', credentialRef: 'SEC-ERP-002'}}
    ]
  },
  {
    id: 'ADJ-0002',
    name: 'DW DB',
    family: 'JDBC',
    description: 'DW 적재',
    channels: [
      {key: 'c-a', name: 'DW 적재', fn: 'APPLY', enabled: true, endpoint: 'jdbc:postgresql://dw-db.corp.local:5432/dw', state: '정상', legacy: 'TAD-DW-001',
        jdbc: {...defaultJdbc(), dbKind: 'PostgreSQL', driverRef: 'DRV-PGSQL', credentialRef: 'SEC-DW-001', poolMax: '8'}}
    ]
  },
  {
    id: 'ADS-0001',
    name: '은행 SFTP',
    family: 'SFTP',
    description: '은행 입금 파일 수집',
    channels: [{key: 'c-in', name: '입금 파일 수집', fn: 'COLLECT', enabled: true, endpoint: 'sftp.bank.example:22', state: '정상', legacy: 'SAS-BNK-001',
      file: {...defaultFile(), root: '/outbound/deposit', credentialRef: 'SEC-BNK-001', hostKey: 'SHA256:8Vd1kM0w9pXy2QzR4tH6uJ3bN5cF7gL1aS0dE2rT4yU='}}]
  },
  {
    id: 'ADS-0002',
    name: '거래처 EDI SFTP',
    family: 'SFTP',
    description: '거래처 EDI 수신함',
    channels: [{key: 'c-in', name: 'EDI 수신함 수집', fn: 'COLLECT', enabled: true, endpoint: 'edi.partner.example:22', state: '정상', legacy: 'SAS-EDI-001',
      file: {...defaultFile(), root: '/edi/out', credentialRef: 'SEC-EDI-001', hostKey: 'SHA256:3kF9pQ2wE7rT1yU5iO8aS4dG6hJ0lZ2xC9vB3nM7qW1='}}]
  },
  {
    id: 'ADS-0003',
    name: '금융결제원 SFTP',
    family: 'SFTP',
    description: '정산 파일 송신',
    channels: [{key: 'c-out', name: '정산 파일 전송', fn: 'SEND', enabled: true, endpoint: 'sftp.fin.example:22', state: '정상', legacy: 'TAS-FIN-001',
      file: {...defaultFile(), root: '/inbound/settle', credentialRef: 'SEC-FIN-001', hostKey: 'SHA256:Qw2Er4Ty6Ui8Op0As1Df3Gh5Jk7Lz9Xc2Vb4Nm6Qw8E='}}]
  },
  {
    id: 'ADL-0001',
    name: 'EDI 보관 디렉터리',
    family: 'LOCAL_FILE',
    description: 'EDI 원본 보관',
    channels: [{key: 'c-out', name: '보관 쓰기', fn: 'WRITE', enabled: true, endpoint: '/data/jag/archive/edi', state: '정상', legacy: 'TAL-ARC-001',
      file: {...defaultFile(), root: '/data/jag/archive/edi', credentialRef: ''}}]
  }
];

/** 설정 관측 상태: 사용 중지 → '사용 중지', 대상 서버 일부 장애 → '일부 장애', 전부 장애 → '장애'. */
export function sampleChannelState(c: Pick<ChannelSample, 'enabled' | 'state' | 'servers'>): string {
  if (!c.enabled) return '사용 중지';
  const bad = (c.servers || []).filter(s => s[1] === '장애').length;
  return !c.servers?.length || c.state === '장애' ? c.state : bad === 0 ? c.state : bad === c.servers.length ? '장애' : '일부 장애';
}
/** 이전 표본 ID → 새 참조(Adapter ID와 설정명). 검토 자료 이관·시험 전용. */
export const legacyAdapterRefs: Readonly<Record<string, {readonly id: string; readonly channel: string}>> = Object.fromEntries(
  adapterSamples.flatMap(a => a.channels.filter(c => c.legacy).map(c => [c.legacy!, {id: a.id, channel: c.name}]))
);
export const adapterSample = (id: string) => adapterSamples.find(a => a.id === id);
/** 통신 설정 요약(목록 열): 'Server 2' · 'Server 1 · Client 1'. */
export function channelSummary(fns: readonly ChannelFunction[]): string {
  const counts = new Map<string, number>();
  for (const f of fns) counts.set(functionLabel(f), (counts.get(functionLabel(f)) || 0) + 1);
  return counts.size ? [...counts].map(([l, n]) => `${l} ${n}`).join(' · ') : '설정 없음';
}
/** Adapter 목록 행 [Adapter ID, Adapter 이름, 통신 설정, 운영 상태](프로토콜·사용·적용 상태는 공통 열). */
export const adapterRows = (): string[][] =>
  adapterSamples.map(a => [a.id, a.name, channelSummary(a.channels.map(c => c.fn)), adapterHealth(a.channels.map(sampleChannelState))]);
/**
 * 서버가 주는 통신 설정 선택지(거래 SRC·TGT 선택 원천) [참조, Adapter ID, Adapter 이름, 설정명, 기능, 방향, 프로토콜, 연결 위치, 상태].
 */
/** 표본 통신 설정 ID: 방향별 선언 순서(04 U80). 목록 행의 마지막 열. */
export const sampleChannelId = (a: AdapterSample, c: ChannelSample) => {
  const dir = functionDirection(c.fn);
  return channelIdOf(a.id, dir, a.channels.filter(x => functionDirection(x.fn) === dir).indexOf(c) + 1);
};
export const channelRows = (): string[][] =>
  adapterSamples.flatMap(a =>
    a.channels.map(c => [channelRef(a.id, c.name), a.id, a.name, c.name, functionLabel(c.fn), functionDirection(c.fn) === 'IN' ? '수신' : '송신', familyChannels[a.family].label, c.endpoint, sampleChannelState(c), sampleChannelId(a, c)])
  );
