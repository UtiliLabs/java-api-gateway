/** 조회 시점·기록 시각은 서버 계약의 값이다. 검토 데이터는 대역에서만 제공한다. */
export type HistoryScreen = 'auth-history' | 'transaction-logs' | 'admin-audit';
export interface TransactionHistoryMetadata {
  /** 실행 당시의 GID와 출처다. 과거 누락값은 거래 ID로 대체하지 않는다. */
  gid?: string;
  eid?: string;
  gidSource?: string;
  /** 권한과 마스킹 적용 후의 선택 정보만 받는다. */
  info?: readonly (string | null)[];
  nodeId: string;
  apiName: string;
  srcAdapter: string;
  tgtAdapter: string | null;
  /** 실제 중계인지 가상 응답인지(VR-05). 근거가 없으면 '미확인'. */
  origin?: '실제' | '가상';
  /**
   * 거래를 받은 수신 프로토콜 표시값(HTTP·HTTPS·TCP·Kafka·RabbitMQ, 04 U66). 기록 당시 SRC 기준이며 현재 설정으로 추정하지 않는다.
   * 응답 코드의 뜻(HTTP 상태 / TCP 응답 전문 코드)이 이 값에 따라 달라진다.
   */
  protocol?: string;
  /** 기록 당시 인증된 호출 Client ID. Client 인증이 없는 수신(TCP 전문·배치)은 '—'. */
  clientId?: string;
  /** 실행 계기(공통 코드 TRIGGER_TYPE 표시 이름: 요청 수신·메시지 수신·스케줄·수동·On-Demand·Polling·선행 거래 연계·재처리, 04 U89). */
  trigger?: string;
  /** 실행 주체: 호출 Client, 스케줄 실행 주체(SCHEDULER · 스케줄 ID), 수동·재처리 관리자. 기록 당시 값이다. */
  actor?: string;
}
export interface HistoryContext {
  transactionMetadata?: Readonly<Record<string, TransactionHistoryMetadata>>;
  screen: HistoryScreen;
  /** 화면을 연 때의 서버 시각(KST, `yyyy-MM-ddTHH:mm:ss`). 기본 조회 기간의 끝이다. */
  anchor: string;
  /** 지금 서버 시각. 빠른 기간(최근 N시간)으로 다시 조회할 때 쓴다. 없으면 anchor를 쓴다. */
  now?: () => string;
  /** 행 ID → 발생 시각. 브라우저에서 기간을 거르는 목록만 쓰며, 서버가 기간으로 조회한 목록은 비워 둔다. */
  timestamps: Record<string, string>;
  /** 거래 코드 → 이름·SRC Endpoint 표시값(`routeKeyLabel`로 만든 값: `POST /v1/orders`·`전문 0101`·`토픽 x`·`큐 x`). */
  apiRefs?: Record<string, {name: string; url: string}>;
}
export interface HistoryQuery {
  from: string;
  to: string;
  key: 'id' | 'name' | 'url';
  target: string;
  status: string;
}
