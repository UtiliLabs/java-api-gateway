/**
 * 통합 Adapter의 통신 설정 계약(04 U79). Adapter는 수신/송신 역할이 고정된 객체가 아니라 프로토콜 계열 하나의
 * 연결·실행 자원 묶음이다. 실제 통신은 Adapter 안의 **통신 설정**(0:N) 단위로 일어나고, 각 설정은
 * 수신 계열(SRC로 쓸 수 있음) 또는 송신 계열(TGT로 쓸 수 있음) 기능 하나를 가진다.
 * - 통신 설정은 서버가 만든 불변 내부 키(`key`)와 운영자가 보는 설정명(`name`, Adapter 안에서 고유)을 가진다.
 * - 송신 계열 설정 안의 대상 서버(1:N)는 분배·장애 제외·연결 풀 단위이며, 복수 송신 설정과 다른 개념이다.
 * - 거래는 SRC/TGT마다 Adapter와 통신 설정을 **명시적으로** 고른다(첫 설정·전체 설정 자동 사용 없음).
 * 서버도 같은 표로 단건·복사·엑셀·이관·승인·동기화 입력을 다시 검증한다.
 */

/** 통합 Adapter 프로토콜 계열(공통 코드 ADAPTER_PROTOCOL 값). 하나의 Adapter는 계열 하나만 쓴다. */
export type AdapterFamily = 'HTTP' | 'TCP' | 'KAFKA' | 'RABBITMQ' | 'SFTP' | 'LOCAL_FILE' | 'JDBC';
/** 통신 설정 방향: IN = 수신·수집·읽기·조회(SRC 후보), OUT = 송신·전송·쓰기·반영(TGT 후보). */
export type ChannelDirection = 'IN' | 'OUT';
/** 통신 기능 코드(공통 코드 CHANNEL_FUNCTION 값). */
export type ChannelFunction =
  | 'SERVER'
  | 'CLIENT'
  | 'CONSUMER'
  | 'PRODUCER'
  | 'COLLECT'
  | 'SEND'
  | 'READ'
  | 'WRITE'
  | 'QUERY'
  | 'APPLY';

/** 프로토콜별 통신 기능 A(수신 계열)·B(송신 계열)와 표시 이름, ID 약자. */
export const familyChannels: Readonly<
  Record<AdapterFamily, {readonly prefix: string; readonly label: string; readonly in: readonly [ChannelFunction, string]; readonly out: readonly [ChannelFunction, string]}>
> = {
  HTTP: {prefix: 'ADH', label: 'HTTP/HTTPS', in: ['SERVER', 'Server'], out: ['CLIENT', 'Client']},
  TCP: {prefix: 'ADT', label: 'TCP', in: ['SERVER', 'Server'], out: ['CLIENT', 'Client']},
  KAFKA: {prefix: 'ADK', label: 'Kafka', in: ['CONSUMER', 'Consumer'], out: ['PRODUCER', 'Producer']},
  RABBITMQ: {prefix: 'ADR', label: 'RabbitMQ', in: ['CONSUMER', 'Consumer'], out: ['PRODUCER', 'Producer']},
  SFTP: {prefix: 'ADS', label: 'SFTP', in: ['COLLECT', '파일 수집'], out: ['SEND', '파일 전송']},
  LOCAL_FILE: {prefix: 'ADL', label: '로컬 디렉터리', in: ['READ', '파일 읽기'], out: ['WRITE', '파일 쓰기']},
  JDBC: {prefix: 'ADJ', label: 'JDBC', in: ['QUERY', '데이터 조회'], out: ['APPLY', '데이터 반영']}
};

/** 통신 기능 → 방향. */
export const functionDirection = (fn: ChannelFunction): ChannelDirection =>
  ['SERVER', 'CONSUMER', 'COLLECT', 'READ', 'QUERY'].includes(fn) ? 'IN' : 'OUT';
/** 계열·방향의 통신 기능 [코드, 표시 이름]. */
export const familyFunction = (family: AdapterFamily, dir: ChannelDirection) => (dir === 'IN' ? familyChannels[family].in : familyChannels[family].out);
/** 통신 기능 표시 이름(계열 무관 공통 이름). */
export const functionLabel = (fn: ChannelFunction): string =>
  ({SERVER: 'Server', CLIENT: 'Client', CONSUMER: 'Consumer', PRODUCER: 'Producer', COLLECT: '파일 수집', SEND: '파일 전송', READ: '파일 읽기', WRITE: '파일 쓰기', QUERY: '데이터 조회', APPLY: '데이터 반영'})[fn];

/** Adapter ID 약자 → 계열(ADH → HTTP). 이전 형식 ID(SAH·TAH 등)는 null — 계열은 저장된 설정에서 읽는다. */
export const familyOfAdapterId = (id: string): AdapterFamily | null =>
  (Object.keys(familyChannels) as AdapterFamily[]).find(f => id.startsWith(familyChannels[f].prefix + '-')) ?? null;

/** 화면·로그에서 'Adapter ID · 설정명'으로 통신 설정을 가리킨다(설정명은 Adapter 안에서 고유). */
export const channelRef = (adapterId: string, channelName: string) => (channelName ? `${adapterId} · ${channelName}` : adapterId);
/** 'ADH-0001 · 내부 업무 수신' → {adapter, channel}. 설정명이 없으면 channel ''. */
export function parseChannelRef(ref: string): {adapter: string; channel: string} {
  const i = ref.indexOf(' · ');
  return i < 0 ? {adapter: ref.trim(), channel: ''} : {adapter: ref.slice(0, i).trim(), channel: ref.slice(i + 3).trim()};
}

/** 통신 설정·Adapter 운영 상태 표준 값(04 U81). 화면·API·알림이 같은 단어를 쓴다. */
export type ChannelHealth = '정상' | '일부 장애' | '장애' | '사용 중지' | '설정 없음' | '미관측' | '적용 실패';
/**
 * 통신 설정별 상태를 Adapter 전체 운영 상태로 요약한다(04 U81). 대상 서버 → 통신 설정 → Adapter 순으로 올린다.
 * - 설정이 없으면 '설정 없음', 모든 설정이 사용 중지면 '사용 중지'.
 * - 사용 중인 설정이 전부 장애면 '장애', 일부만 장애(또는 설정 안의 일부 서버 장애)면 '일부 장애'.
 * - 어떤 인스턴스에서 새 설정 적용이 실패해 이전 설정으로 동작 중이면 '적용 실패'(장애가 없을 때).
 * - 관측 보고가 아직 없는 설정이 있으면 '미관측'(정상으로 단정하지 않는다).
 * 한 설정의 장애·적용 실패는 다른 설정의 거래를 막지 않는다. 이 값은 표시 요약일 뿐 거래 허용 판정에 쓰지 않는다.
 */
export function adapterHealth(states: readonly string[]): ChannelHealth {
  if (!states.length) return '설정 없음';
  const live = states.filter(s => s !== '사용 중지');
  if (!live.length) return '사용 중지';
  const down = live.filter(s => s === '장애').length;
  if (down === live.length) return '장애';
  if (down || live.includes('일부 장애')) return '일부 장애';
  if (live.includes('적용 실패')) return '적용 실패';
  return live.includes('미관측') ? '미관측' : '정상';
}

/** 통신 설정 운영 명령: 재구동(수신 리스너·구독 소비자를 닫고 다시 연다) · 재접속(송신 연결 풀·세션을 새 연결로 교체). */
export type ChannelCommand = 'RESTART' | 'RECONNECT' | 'SHARED_RESTART';
/**
 * 프로토콜·기능별 실제 연결 자원에 맞춘 운영 명령(04 U81). 연결 자원이 없는 설정에는 명령을 제공하지 않는다(null).
 * - HTTP Server: 같은 업무 Connector의 설정 전체가 영향을 받으므로 재인증과 공유 범위 확인이 필수다.
 * - TCP Server: 설정마다 자기 포트의 Netty 리스너 → 재구동.
 * - Kafka·RabbitMQ Consumer: 설정마다 Camel 소비 경로 → 재구동(그룹 재참여·채널 재생성).
 * - 송신 계열(HTTP·TCP Client, Producer, SFTP, JDBC)과 SFTP 수집·JDBC 조회: 연결 풀·세션 → 재접속.
 * - 로컬 디렉터리: 네트워크 연결이 없어 재접속·재구동이 없다(디렉터리 권한은 접속 테스트로 확인).
 * 서버도 같은 표로 명령 요청을 다시 검증하며, 표에 없는 명령은 거절한다.
 */
export function channelOperation(family: AdapterFamily | null | undefined, fn: ChannelFunction): ChannelCommand | null {
  if (!family || family === 'LOCAL_FILE') return null;
  if (fn === 'SERVER') return family === 'TCP' ? 'RESTART' : family === 'HTTP' ? 'SHARED_RESTART' : null;
  if (fn === 'CONSUMER') return 'RESTART';
  return 'RECONNECT';
}

/**
 * 통신 설정 ID(04 U80): `Adapter ID-IN01`(수신 계열) · `Adapter ID-OUT01`(송신 계열). 설정을 추가할 때 방향별 다음 번호를
 * 서버가 한 번 부여하며 이후 바뀌거나 재사용되지 않는다(설정명은 바꿀 수 있다). 목록·로그·통계 표는 이 ID만 보이고
 * 설정명은 마우스를 올리면 보인다. 상세는 ID와 설정명을 함께 보인다.
 */
export const channelIdOf = (adapterId: string, dir: ChannelDirection, seq: number) => `${adapterId}-${dir}${String(seq).padStart(2, '0')}`;
export const CHANNEL_ID = /^AD[A-Z]-\d{4}-(IN|OUT)\d{2}$/;
/** 통신 설정 ID → Adapter ID(형식이 아니면 그대로). */
export const adapterOfChannelId = (id: string) => id.replace(/-(IN|OUT)\d{2}$/, '');

/** 'Adapter ID · 설정명' → 통신 설정 ID. 서버가 준 통신 설정 목록으로 채운다(로그인 후·Adapter 적용 후 갱신). */
const refIds = new Map<string, string>();
let refOrder: string[] = [];
/** 통신 설정 목록 행 [참조('ID · 설정명'), …, 통신 설정 ID(마지막 열)]으로 표시 사전을 바꾼다. */
export function registerChannelIds(rows: readonly (readonly string[])[]): void {
  refIds.clear();
  for (const r of rows) {
    const id = r[r.length - 1];
    if (r[0] && CHANNEL_ID.test(id || '')) refIds.set(r[0], id);
  }
  // 긴 참조부터 바꿔 'ADH-0001 · 수신'이 'ADH-0001 · 수신 2'의 앞부분을 먼저 바꾸지 않게 한다.
  refOrder = [...refIds.keys()].sort((a, b) => b.length - a.length);
}
/** 참조 하나의 통신 설정 ID(모르면 원래 값). */
export const channelDisplayId = (ref: string) => refIds.get(ref.trim()) ?? ref;
/**
 * 표 칸 표시용: 글 안의 'Adapter ID · 설정명' 참조를 통신 설정 ID로 바꾼다(경로·화살표 등 나머지는 그대로).
 * 바뀐 경우 원래 글을 title(마우스 올리면 보임)로 쓰도록 changed를 돌려준다. 검색·정렬·내보내기는 원래 값을 쓴다.
 */
export function compactChannelRefs(text: string): {text: string; changed: boolean} {
  if (!text || !text.includes(' · ')) return {text, changed: false};
  let out = text;
  for (const ref of refOrder) if (out.includes(ref)) out = out.split(ref).join(refIds.get(ref)!);
  // 거래 처리 때 기록한 '통신 설정 ID · 당시 설정명'은 사전 없이 ID만 남긴다(설정명이 나중에 바뀌어도 과거 행은 그대로).
  out = out.replace(CHANNEL_WITH_NAME, '$1');
  return {text: out, changed: out !== text};
}
/** '통신 설정 ID · 설정명' 한 덩어리. 설정명은 다음 구분자(` / `·`,`·`→`·`(`) 앞까지. */
const CHANNEL_WITH_NAME = /(AD[A-Z]-\d{4}-(?:IN|OUT)\d{2}) · [^/,→(]+?(?=\s*(?:\/|,|→|\(|$))/g;
/**
 * 거래 처리 때 남기는 통신 설정 값: '통신 설정 ID · 당시 설정명'(04 U81 ⑤). 로그·통계 행은 이 값을 그대로 보관하며
 * 현재 설정 사전으로 다시 풀지 않는다. 사전에 없는 예전 참조는 원래 값을 그대로 둔다.
 */
export function recordedChannelRef(ref: string): string {
  const r = ref.trim();
  if (!r || CHANNEL_ID.test(r.split(' · ')[0])) return r;
  const id = refIds.get(r);
  return id ? `${id} · ${parseChannelRef(r).channel}` : r;
}
