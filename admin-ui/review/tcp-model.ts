/**
 * TCP 업무 중계 Adapter 설정(04 U66 · core-engine-design §2.2.2 · 02 A.02~04 TCP 입력) 검토 모델.
 *
 * 책임: SRC(수신 리스너)·TGT(송신 대상) TCP Adapter의 전문 경계·전문 형식·연결·응답 매핑·상태 확인·TLS 입력을
 * 한 형식으로 정의하고, 화면·엑셀·적용 재검증이 같은 함수({@link validateTcp})로 입력을 확인하게 한다.
 * 경계: 실제 소켓 처리는 서버 transport(Netty 4.2 NIO 이벤트 루프 + 공통 실행기의 가상 스레드, U66)가 하며
 * 이 모델은 값 형식만 본다. 본문은 원본 바이트를 그대로 중계한다. 이 설정은 프레임 경계·거래 식별·응답 매핑만
 * 정하고 본문을 변환하지 않는다(범용 전문 변환·FEP는 제품 범위 밖).
 * 길이는 모두 **바이트** 단위다(문자 수가 아니다).
 */
export type TcpFraming = 'LENGTH' | 'DELIMITER' | 'FIXED';
export type TcpLengthFormat = 'BINARY' | 'ASCII';
export type TcpByteOrder = 'BIG' | 'LITTLE';
export type TcpLengthScope = 'BODY' | 'WHOLE';
export type TcpPayload = 'BINARY' | 'TEXT' | 'JSON' | 'XML' | 'FIXED_TEXT';
export type TcpConnection = 'SHORT' | 'POOLED';
export type TcpMatch = 'SEQUENTIAL' | 'TRANSACTION_ID';
export type TcpHealth = 'PASSIVE' | 'CONNECT' | 'HEARTBEAT';
export type TcpTls = 'NONE' | 'TLS' | 'MTLS';

/** TCP Adapter 설정 값. 화면 입력과 같은 문자열 형태로 보관하고 서버가 typed 값으로 다시 검증한다. */
export interface TcpFields {
  /** 전문 경계 방식: 길이 헤더 · 종료 구분자 · 고정 길이. 전문 형식(payload)과 별개다. */
  framing: TcpFraming;
  /** 길이 필드 시작 위치(프레임 첫 바이트부터, 바이트). 앞에 고정 헤더가 있으면 그 길이. */
  lengthOffset: string;
  /** 길이 필드 바이트 수(이진 1·2·4, 숫자 문자 2~10). */
  lengthBytes: string;
  /** 길이 필드 표현: 이진 정수 또는 0 채움 숫자 문자(ASCII). */
  lengthFormat: TcpLengthFormat;
  /** 이진 길이의 바이트 순서. */
  byteOrder: TcpByteOrder;
  /** 길이 값이 세는 범위: 길이 필드 뒤 본문만(BODY) 또는 프레임 전체(WHOLE, 앞 헤더·길이 필드 포함). */
  lengthScope: TcpLengthScope;
  /** 종료 구분자(16진수 1~4바이트). framing=DELIMITER일 때만. */
  delimiterHex: string;
  /** 고정 프레임 길이(바이트). framing=FIXED일 때만. */
  fixedLength: string;
  /** 전문 형식(값 추출·마스킹 해석 방식). BINARY는 문자셋을 쓰지 않는다. */
  payloadFormat: TcpPayload;
  /** 문자셋(공통 코드 CHARSET 표시 이름). 바이너리 외 형식에서만. */
  charset: string;
  /** 한 프레임 최대 바이트. 길이 필드가 이 값을 넘으면 본문을 읽기 전에 거절한다(메모리 선할당 금지). */
  maxFrameBytes: string;
  /** 전문 완성 제한(ms): 프레임 첫 바이트부터 마지막 바이트까지. 헤더만 오고 본문이 늦으면 끊는다. */
  frameTimeout: string;
  /** SRC: 전문 코드(거래 식별) 시작 위치(바이트, 프레임 첫 바이트 기준). */
  codeOffset: string;
  /** SRC: 전문 코드 길이(바이트, ASCII). */
  codeLength: string;
  /** SRC: 허용 IP/CIDR(한 줄에 하나). 목록 밖 연결은 TLS·전문 읽기 전에 끊는다. */
  allowCidrs: string;
  /** SRC: 메시징 TGT로 보낼 때 접수 확인 응답 프레임 본문(16진수). 비우면 TCP→메시징 거래를 등록할 수 없다. */
  ackHex: string;
  /**
   * SRC: 값 검증·인가 실패 시 같은 연결로 돌려줄 오류 응답 전문 본문(문자셋 기준 문자, {CODE}에 오류 코드가 들어간다).
   * 전문 경계(길이 헤더 등)는 엔진이 수신 규칙대로 붙인다. 비우면 실패 시 연결을 닫고 이력에 '오류 응답 미정의'로 남긴다.
   * 바이너리 전문은 문자셋이 없어 지정할 수 없다.
   */
  errorTemplate: string;
  /** SRC: 동시 연결 상한 · TGT(POOLED): 대상 서버별 유지 연결 수. */
  maxConnections: string;
  /** TGT: 연결 방식 — 거래마다 새 연결(SHORT) 또는 유지 연결 풀(POOLED). */
  connection: TcpConnection;
  /** TGT: 응답 매핑 — 연결당 진행 1건(SEQUENTIAL, 기본) 또는 거래 ID로 매핑(TRANSACTION_ID, 다중). */
  responseMatch: TcpMatch;
  /** TGT: 응답 매핑에 쓰는 거래 ID 추출 항목([값 추출 관리] 등록 ID). TRANSACTION_ID일 때만. */
  transactionIdRef: string;
  /** TGT: 연결당 동시 진행 상한(TRANSACTION_ID일 때 2~64, SEQUENTIAL은 1 고정). */
  inflightPerConnection: string;
  /** TGT: 복수 대상 서버 분배 방식. */
  balance: string;
  /** 연결 수립 제한 시간(ms). */
  connectTimeout: string;
  /** TGT: 응답 프레임 대기 제한(ms). 송신 후 초과는 결과 불명이다. */
  responseTimeout: string;
  /** 유휴 연결 종료(초). */
  idleSeconds: string;
  /** TCP Keepalive(SO_KEEPALIVE) 사용. 연결 생존 확인일 뿐 업무 정상 판정이 아니다. */
  keepalive: boolean;
  /** TGT: 재연결 최소·최대 간격(ms). 지수 증가 + 무작위 분산으로 재연결 폭주를 막는다. */
  reconnectMinMs: string;
  reconnectMaxMs: string;
  /** TGT: 상태 확인 — 실거래 결과(PASSIVE) · 연결 확인(CONNECT) · 합의된 Heartbeat 전문(HEARTBEAT). */
  health: TcpHealth;
  /** TGT: 상대 시스템과 합의한 Heartbeat 요청·기대 응답(16진수). 업무 전문을 쓰지 않는다. */
  heartbeatRequestHex: string;
  heartbeatResponseHex: string;
  /** 연결 보안. TLS·MTLS는 [키·인증서 관리] 자산 참조가 필요하다. */
  tls: TcpTls;
  /** SRC: 서버 인증서 · TGT: 대상 신뢰 CA. */
  certificateRef: string;
  /** MTLS — SRC: 호출자 신뢰 CA · TGT: 송신 Client 인증서. */
  peerRef: string;
}

/** 새 TCP Adapter의 안전한 기본값(권장값): 길이 헤더 4바이트 이진·본문 길이, 최대 1 MiB, 연결당 1건, TLS. */
export const defaultTcp = (): TcpFields => ({
  framing: 'LENGTH',
  lengthOffset: '0',
  lengthBytes: '4',
  lengthFormat: 'BINARY',
  byteOrder: 'BIG',
  lengthScope: 'BODY',
  delimiterHex: '',
  fixedLength: '',
  payloadFormat: 'BINARY',
  charset: '',
  maxFrameBytes: '1048576',
  frameTimeout: '5000',
  codeOffset: '0',
  codeLength: '',
  allowCidrs: '',
  ackHex: '',
  errorTemplate: '',
  maxConnections: '200',
  connection: 'POOLED',
  responseMatch: 'SEQUENTIAL',
  transactionIdRef: '',
  inflightPerConnection: '1',
  balance: 'ROUND_ROBIN',
  connectTimeout: '3000',
  responseTimeout: '30000',
  idleSeconds: '300',
  keepalive: true,
  reconnectMinMs: '1000',
  reconnectMaxMs: '30000',
  health: 'PASSIVE',
  heartbeatRequestHex: '',
  heartbeatResponseHex: '',
  tls: 'TLS',
  certificateRef: '',
  peerRef: ''
});

const int = (v: string, min: number, max: number) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max;
const hex = (v: string, maxBytes: number) => /^(?:[0-9A-Fa-f]{2})+$/.test(v) && v.length / 2 <= maxBytes;
const ref = (v: string) => /^[A-Za-z0-9_.:-]{1,128}$/.test(v);
const cidr =
  /^((25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}(\/(3[0-2]|[12]?\d))?|[0-9a-fA-F:]+(\/(12[0-8]|1[01]\d|\d?\d))?)$/;
const hostPort = (v: string) => {
  const r = /^(?:[A-Za-z0-9.-]+|\[[0-9a-fA-F:]+\]):(\d{1,5})$/.exec(v.trim());
  return !!r && Number(r[1]) > 0 && Number(r[1]) <= 65535;
};
/** TGT 대상 서버 목록(쉼표 구분 host:port). */
export const tcpEndpoints = (endpoint: string) => endpoint.split(',').map(v => v.trim()).filter(Boolean);

/** 이진 길이 필드가 표현할 수 있는 최대 값. */
const binaryMax = (bytes: number) => (bytes >= 4 ? 4294967295 : 256 ** bytes - 1);

/**
 * TCP Adapter 입력 검증(화면·엑셀·적용 재검증 공통). 서버는 같은 규칙과 포트 충돌·자산 존재·추출 항목 용도를 다시 검사한다.
 * @param src true면 SRC(수신 리스너)
 * @returns 오류 문구, 통과하면 null
 */
export function validateTcp(src: boolean, endpoint: string, t: TcpFields | undefined): string | null {
  if (!t || typeof t !== 'object') return 'TCP 설정이 없습니다.';
  const eps = tcpEndpoints(endpoint);
  if (src ? eps.length !== 1 || !hostPort(eps[0]) : !eps.length || eps.length > 16 || !eps.every(hostPort) || new Set(eps).size !== eps.length)
    return src
      ? '수신 Bind 주소는 host:port 하나로 입력하세요.'
      : '대상 서버는 host:port를 쉼표로 구분해 1~16개, 중복 없이 입력하세요(URI·자격 증명 입력 금지).';
  if (!['LENGTH', 'DELIMITER', 'FIXED'].includes(t.framing)) return '전문 구분 방식을 선택하세요.';
  if (!int(t.maxFrameBytes, 64, 16777216)) return '최대 전문 크기는 64바이트~16 MiB입니다.';
  if (t.framing === 'LENGTH') {
    if (!['BINARY', 'ASCII'].includes(t.lengthFormat) || !['BODY', 'WHOLE'].includes(t.lengthScope)) return '길이 필드 형식과 포함 범위를 선택하세요.';
    if (!int(t.lengthOffset, 0, 64)) return '길이 필드 위치는 0~64바이트입니다.';
    if (t.lengthFormat === 'BINARY' ? !['1', '2', '4'].includes(t.lengthBytes) : !int(t.lengthBytes, 2, 10))
      return '길이 필드 크기는 이진 1·2·4바이트, 숫자 문자 2~10바이트입니다.';
    if (t.lengthFormat === 'BINARY' && !['BIG', 'LITTLE'].includes(t.byteOrder)) return '바이트 순서를 선택하세요.';
    const most = t.lengthFormat === 'BINARY' ? binaryMax(Number(t.lengthBytes)) : 10 ** Number(t.lengthBytes) - 1;
    if (most < 1) return '길이 필드 크기를 확인하세요.';
  }
  if (t.framing === 'DELIMITER') {
    if (!hex(t.delimiterHex, 4)) return '종료 구분자는 16진수 1~4바이트(예: 0A, 0D0A)로 입력하세요.';
    // 바이너리 본문에는 구분자와 같은 바이트가 나올 수 있어 경계가 깨진다(구분자 충돌).
    if (t.payloadFormat === 'BINARY') return '바이너리 전문은 구분자 충돌 위험이 있어 길이 헤더 또는 고정 길이를 쓰세요.';
  }
  if (t.framing === 'FIXED' && (!int(t.fixedLength, 1, 16777216) || Number(t.fixedLength) > Number(t.maxFrameBytes)))
    return '고정 길이는 1바이트 이상, 최대 전문 크기 이하입니다.';
  if (!['BINARY', 'TEXT', 'JSON', 'XML', 'FIXED_TEXT'].includes(t.payloadFormat)) return '전문 형식을 선택하세요.';
  if (t.payloadFormat !== 'BINARY' && !t.charset.trim()) return '문자 전문은 문자셋을 선택하세요(바이트 수와 문자 수는 다릅니다).';
  if (t.payloadFormat === 'BINARY' && t.charset) return '바이너리 전문에는 문자셋을 지정하지 않습니다.';
  if (!int(t.frameTimeout, 100, 600000)) return '전문 완성 제한 시간은 100ms~10분입니다.';
  if (src) {
    if (!int(t.codeOffset, 0, 65535) || !int(t.codeLength, 1, 64)) return '전문 코드 위치(0 이상)와 길이(1~64바이트)를 입력하세요.';
    if (t.framing === 'FIXED' && Number(t.codeOffset) + Number(t.codeLength) > Number(t.fixedLength))
      return '전문 코드 위치가 고정 길이 밖에 있습니다.';
    const lines = t.allowCidrs.split('\n').map(v => v.trim()).filter(Boolean);
    if (!lines.length || !lines.every(v => cidr.test(v))) return '허용 IP/CIDR를 한 줄에 하나씩 입력하세요(비우면 모든 연결을 거절합니다).';
    if (t.ackHex && !hex(t.ackHex, 4096)) return '접수 확인 응답은 16진수(최대 4,096바이트)로 입력하세요.';
    if (t.errorTemplate) {
      // 오류 응답은 거래마다 새로 조립하지 않도록 {CODE} 한 곳만 치환하는 고정 본문으로 제한한다.
      if (t.payloadFormat === 'BINARY') return '바이너리 전문에는 오류 응답 전문을 지정할 수 없습니다(실패 시 연결을 닫습니다).';
      if (t.errorTemplate.length > 4096 || t.errorTemplate.split('{CODE}').length !== 2)
        return '오류 응답 전문은 {CODE}를 한 번 포함한 4,096자 이하 본문으로 입력하세요.';
      if (t.framing === 'FIXED' && t.errorTemplate.length > Number(t.fixedLength)) return '오류 응답 전문이 고정 길이보다 깁니다.';
    }
    if (!int(t.maxConnections, 1, 10000)) return '동시 연결 상한은 1~10,000입니다.';
    if (!int(t.idleSeconds, 1, 86400)) return '유휴 연결 종료 시간을 확인하세요.';
  } else {
    if (!['SHORT', 'POOLED'].includes(t.connection)) return '연결 방식을 선택하세요.';
    if (t.connection === 'POOLED' && !int(t.maxConnections, 1, 1000)) return '대상 서버별 유지 연결 수는 1~1,000입니다.';
    if (!['SEQUENTIAL', 'TRANSACTION_ID'].includes(t.responseMatch)) return '응답 매핑 방식을 선택하세요.';
    if (t.responseMatch === 'TRANSACTION_ID') {
      // 다중 처리는 거래 ID를 믿고 응답을 찾으므로 추출 규칙이 확정된 경우에만 허용한다.
      if (t.connection !== 'POOLED') return '거래 ID 매핑은 유지 연결(POOLED)에서만 씁니다.';
      if (!ref(t.transactionIdRef)) return '응답 매핑에 쓸 거래 ID 추출 항목을 선택하세요.';
      if (!int(t.inflightPerConnection, 2, 64)) return '연결당 동시 진행은 2~64건입니다.';
    } else if (t.inflightPerConnection !== '1' || t.transactionIdRef) return '연결당 진행 1건 방식에는 거래 ID 매핑 값을 두지 않습니다.';
    if (!['ROUND_ROBIN', 'FAILOVER'].includes(t.balance)) return '대상 서버 분배 방식을 선택하세요.';
    if (!int(t.responseTimeout, 100, 600000)) return '응답 대기 제한 시간을 확인하세요.';
    if (!int(t.reconnectMinMs, 100, 60000) || !int(t.reconnectMaxMs, 1000, 600000) || Number(t.reconnectMinMs) > Number(t.reconnectMaxMs))
      return '재연결 최소 간격은 최대 간격 이하여야 합니다(0.1~60초 / 1~600초).';
    if (!['PASSIVE', 'CONNECT', 'HEARTBEAT'].includes(t.health)) return '상태 확인 방식을 선택하세요.';
    if (t.health === 'HEARTBEAT' && (!hex(t.heartbeatRequestHex, 1024) || !hex(t.heartbeatResponseHex, 1024)))
      return 'Heartbeat는 상대 시스템과 합의한 요청·응답 전문(16진수)이 있을 때만 씁니다.';
    if (t.health !== 'HEARTBEAT' && (t.heartbeatRequestHex || t.heartbeatResponseHex)) return 'Heartbeat 방식이 아니면 Heartbeat 전문을 두지 않습니다.';
    if (!int(t.idleSeconds, 1, 86400)) return '유휴 연결 종료 시간을 확인하세요.';
  }
  if (!int(t.connectTimeout, 100, 60000)) return '연결 제한 시간을 확인하세요.';
  if (typeof t.keepalive !== 'boolean') return 'Keepalive 값을 확인하세요.';
  if (!['NONE', 'TLS', 'MTLS'].includes(t.tls)) return '연결 보안을 선택하세요.';
  if (t.tls !== 'NONE' && !ref(t.certificateRef)) return src ? '수신 서버 인증서를 선택하세요.' : '대상 신뢰 CA를 선택하세요.';
  if (t.tls === 'MTLS' && !ref(t.peerRef)) return src ? '호출자 신뢰 CA를 선택하세요.' : '송신 Client 인증서를 선택하세요.';
  if (t.tls === 'NONE' && (t.certificateRef || t.peerRef)) return '평문 연결에는 인증서를 지정하지 않습니다.';
  return null;
}

/** 방향·방식에 맞지 않는 값을 저장 후보에서 지운다(반대 방향·다른 방식 값 보존 금지). */
export function normalizedTcp(src: boolean, t: TcpFields): TcpFields {
  const d = defaultTcp(),
    len = t.framing === 'LENGTH',
    multi = !src && t.responseMatch === 'TRANSACTION_ID';
  return {
    ...t,
    lengthOffset: len ? t.lengthOffset : d.lengthOffset,
    lengthBytes: len ? t.lengthBytes : d.lengthBytes,
    lengthFormat: len ? t.lengthFormat : d.lengthFormat,
    byteOrder: len && t.lengthFormat === 'BINARY' ? t.byteOrder : d.byteOrder,
    lengthScope: len ? t.lengthScope : d.lengthScope,
    delimiterHex: t.framing === 'DELIMITER' ? t.delimiterHex.toUpperCase() : '',
    fixedLength: t.framing === 'FIXED' ? t.fixedLength : '',
    charset: t.payloadFormat === 'BINARY' ? '' : t.charset,
    codeOffset: src ? t.codeOffset : '',
    codeLength: src ? t.codeLength : '',
    allowCidrs: src ? t.allowCidrs.trim() : '',
    ackHex: src ? t.ackHex.toUpperCase() : '',
    errorTemplate: src && t.payloadFormat !== 'BINARY' ? t.errorTemplate || '' : '',
    connection: src ? d.connection : t.connection,
    responseMatch: src ? d.responseMatch : t.responseMatch,
    transactionIdRef: multi ? t.transactionIdRef : '',
    inflightPerConnection: multi ? t.inflightPerConnection : '1',
    balance: src ? d.balance : t.balance,
    responseTimeout: src ? d.responseTimeout : t.responseTimeout,
    reconnectMinMs: src ? d.reconnectMinMs : t.reconnectMinMs,
    reconnectMaxMs: src ? d.reconnectMaxMs : t.reconnectMaxMs,
    health: src ? d.health : t.health,
    heartbeatRequestHex: !src && t.health === 'HEARTBEAT' ? t.heartbeatRequestHex.toUpperCase() : '',
    heartbeatResponseHex: !src && t.health === 'HEARTBEAT' ? t.heartbeatResponseHex.toUpperCase() : '',
    certificateRef: t.tls === 'NONE' ? '' : t.certificateRef,
    peerRef: t.tls === 'MTLS' ? t.peerRef : ''
  };
}

/** 목록·상세에 보이는 전문 구분 요약(예: "길이 헤더 4B 이진·본문"). */
export function framingSummary(t: TcpFields | undefined): string {
  if (!t) return '미확인';
  if (t.framing === 'LENGTH')
    return `길이 헤더 ${t.lengthBytes}B ${t.lengthFormat === 'BINARY' ? '이진' : '숫자 문자'}·${t.lengthScope === 'BODY' ? '본문' : '전체'}`;
  if (t.framing === 'DELIMITER') return `구분자 ${t.delimiterHex || '?'}`;
  return `고정 ${t.fixedLength || '?'}B`;
}

/**
 * TCP 표본 거래(04 U66, 검토 대역 전용). 거래 설정·거래 로그·거래 상세가 같은 전문 코드와 Adapter를 쓰도록 한 곳에 둔다.
 * 전문 코드 0101은 ADT-0001 '계정계 전문 수신' 설정의 전문 코드 위치(4~7바이트)에서 읽은 값이다.
 */
export const tcpSampleApi = {id: 'TRX-COR-0001', name: '계좌 잔액 조회', code: '0101', src: 'ADT-0001', srcChannel: 'c-in', tgt: 'ADT-0001', tgtChannel: 'c-out'} as const;
