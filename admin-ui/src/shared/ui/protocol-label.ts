/**
 * 업무 프로토콜(HTTP/HTTPS·TCP·Kafka·RabbitMQ, 04 U66) 공통 표시 규칙.
 *
 * 목록·상세·거래 로그가 같은 값을 같은 모양으로 보이도록 이곳에서만 만든다. 화면마다 'TCP 0101', '0101', 'orders.in'처럼
 * 제각각 표기하지 않는다. SRC Endpoint는 "무엇으로 거래를 찾았는가", TGT Endpoint는 "어디로 보내는가"를
 * 프로토콜 이름 없이 읽히게 앞말을 붙인다(04 U80: 목록 용어는 SRC·SRC Endpoint·TGT·TGT Endpoint).
 */
export type ProtocolCode = 'HTTP' | 'TCP' | 'KAFKA' | 'RABBITMQ' | 'JDBC' | 'SFTP' | 'LOCAL_FILE';

/** 프로토콜 표시 이름. HTTP 계열의 HTTP/HTTPS 구분은 연결 보안을 아는 호출 측이 정한다. */
export const protocolText: Readonly<Record<ProtocolCode, string>> = {
  HTTP: 'HTTP',
  TCP: 'TCP',
  KAFKA: 'Kafka',
  RABBITMQ: 'RabbitMQ',
  JDBC: 'JDBC',
  SFTP: 'SFTP',
  LOCAL_FILE: '로컬 디렉터리'
};

/**
 * SRC Endpoint 표시값. 거래를 식별한 값을 프로토콜별 앞말과 함께 돌려준다.
 * HTTP `POST /v1/orders` · TCP `전문 0101`(SRC 전문 코드 위치의 값) · Kafka `토픽 orders.in` · RabbitMQ `큐 orders.q`.
 * 값이 없으면 '미확인'이며, 프로토콜을 모르면 원래 값을 그대로 둔다(추정 금지).
 */
export function routeKeyLabel(protocol: ProtocolCode | undefined, method: string, path: string): string {
  if (!path) return '미확인';
  switch (protocol) {
    case 'TCP':
      return `전문 ${path}`;
    case 'KAFKA':
      return `토픽 ${path}`;
    case 'RABBITMQ':
      return `큐 ${path}`;
    // 파일·DB(04 U69)는 거래가 아니라 처리 단계 거래에서 쓰며, 이 값은 업무의 처리 대상(테이블·경로)을 뜻한다.
    case 'JDBC':
      return `DB ${path}`;
    case 'SFTP':
    case 'LOCAL_FILE':
      return `경로 ${path}`;
    default:
      return method ? `${method} ${path}` : path;
  }
}

/**
 * TGT Endpoint 표시값. 거래가 보내는 곳을 프로토콜별로 돌려준다.
 * HTTP 대상 상대 경로(없으면 '기본 경로') · TCP 대상 서버(여럿이면 '첫 서버 외 N대') · Kafka `토픽 x` · RabbitMQ `Exchange x · key`.
 * 파일·DB는 처리 단계 거래의 적재 대상(`DB 테이블`·`경로 x`)이다. 값을 알 수 없으면 '—'(추정 금지).
 */
export function targetEndpointLabel(protocol: ProtocolCode | undefined, value: string, extra = ''): string {
  const v = value.trim();
  switch (protocol) {
    case 'HTTP':
      return v || '기본 경로';
    case 'TCP': {
      const servers = v.split(',').map(x => x.trim()).filter(Boolean);
      return servers.length ? servers[0] + (servers.length > 1 ? ` 외 ${servers.length - 1}대` : '') : '—';
    }
    case 'KAFKA':
      return v ? `토픽 ${v}` : '—';
    case 'RABBITMQ':
      return `Exchange ${v || '(기본)'}` + (extra ? ` · ${extra}` : '');
    case 'JDBC':
      return v ? `DB ${v}` : '—';
    case 'SFTP':
    case 'LOCAL_FILE':
      return v ? `경로 ${v}` : '—';
    default:
      return v || '—';
  }
}

/** 응답 코드의 뜻을 결정하는 수신 프로토콜이 HTTP 계열인가. HTTP 상태(4xx·5xx) 강조는 이때만 한다. */
export const isHttpText = (protocol: string | undefined) => /^HTTPS?\b/.test(protocol || '');
