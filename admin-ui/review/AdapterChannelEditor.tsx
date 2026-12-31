/**
 * 검토(Mock) 전용: Adapter 등록·수정 화면의 통신 설정 편집기(04 U79).
 *
 * - Adapter 하나는 프로토콜 계열 하나다. 그 안에 수신 계열·송신 계열 통신 설정을 각각 0개 이상 둔다(상한 16개).
 * - 카드 하나 = 통신 설정 하나. 설정명·사용 여부·연결 위치와 그 프로토콜·기능에 필요한 값만 보인다.
 * - 송신 계열(Client·Producer·파일 전송·데이터 반영)과 밖으로 연결하는 수신 계열(Consumer·파일 수집·데이터 조회)은
 *   [접속 테스트]로 **저장 전 입력값**의 접속 가능 여부를 대상 서버마다 먼저 확인한다(결과는 저장하지 않음).
 * - 거래가 쓰는 설정은 삭제·사용 중지할 수 없다(버튼 비활성 + 사유). 서버도 적용 직전에 다시 막는다.
 * - 수신 계열 묶음(Server…)을 항상 위에, 송신 계열 묶음(Client…)을 아래에 둔다. 묶음마다 [＋ 추가] 버튼이 있고 같은 묶음 안은 추가 순서다.
 * - 프로토콜별 세부 설정(필수 항목 포함)은 기본으로 펼쳐 둔다. 접은 설정만 기억한다(입력 중 접힘 방지).
 * 기존 필드 컴포넌트(TLS·HTTP·TCP·메시징·파일/DB)를 그대로 재사용한다(프로토콜별 화면 중복 없음).
 */
import * as React from 'react';
import {TlsPolicyFields} from './TlsPolicyFields';
import {businessConnectors, connectorOf} from './tls-policy';
import {TcpFields} from './TcpFields';
import {HttpFields} from './HttpFields';
import {defaultHttp, normalizedHttp, type HttpFields as HttpValues} from './http-model';
import {MessagingFields} from './MessagingFields';
import {BatchAdapterFields} from './BatchAdapterFields';
import {defaultMessaging, isProtocol, normalizedMessaging, type AdapterProtocol, type MessagingFields as MessagingValues} from './messaging-model';
import {defaultTcp, normalizedTcp, type TcpFields as TcpValues} from './tcp-model';
import {defaultFile, defaultJdbc, isJobProtocol, normalizedFile, type FileFields as FileValues, type JdbcFields as JdbcValues} from './batch-adapter-model';
import {channelIdFor, channelLimits, channelSeq, isInbound, issuedSeq, orderChannels, type AdapterChannel} from './design-model';
import {connectionTest, testable, type ConnectionTestResult} from './connection-test';
import {familyChannels, functionLabel, type ChannelFunction} from '../src/shared/config/adapter-channels';

/** 편집 중인 통신 설정. 프로토콜별 값은 기본값을 채워 두고 저장할 때 해당 프로토콜 값만 남긴다. */
export interface ChannelDraft extends AdapterChannel {
  http: HttpValues;
  tcp: TcpValues;
  messaging: MessagingValues;
  jdbc: JdbcValues;
  file: FileValues;
}
/** 저장된 설정 → 편집 초안. copy면 비밀 참조(인증서·계정)를 비운다(복사 등록 시 자격 재선택). */
export function toDraft(c: AdapterChannel, copy = false): ChannelDraft {
  return {
    ...c,
    tls: c.tls ? (copy ? {...c.tls, serverKey: '', trustCa: '', clientKey: ''} : c.tls) : undefined,
    http: c.http ? {...defaultHttp(), ...c.http, ...(copy ? {secretRef: ''} : {})} : defaultHttp(),
    tcp: c.tcp ? {...c.tcp, ...(copy ? {certificateRef: '', peerRef: ''} : {})} : defaultTcp(),
    messaging: c.messaging ? {...c.messaging, ...(copy ? {credentialRef: '', certificateRef: ''} : {})} : defaultMessaging(),
    jdbc: c.jdbc ? {...c.jdbc, ...(copy ? {credentialRef: ''} : {})} : defaultJdbc(),
    file: c.file ? {...c.file, ...(copy ? {credentialRef: ''} : {})} : defaultFile()
  };
}
/** 편집 초안 → 저장 모델. 프로토콜·기능에 해당하지 않는 값은 저장하지 않는다. */
export function fromDraft(p: AdapterProtocol, d: ChannelDraft): AdapterChannel {
  const src = isInbound(d);
  return {
    key: d.key,
    ...(d.seq ? {seq: d.seq} : {}),
    name: d.name.trim(),
    fn: d.fn,
    enabled: d.enabled,
    endpoint: d.endpoint.trim(),
    // 설정 단위 전체 제한 시간은 HTTP Client만 쓴다(TCP는 TCP 고급 설정의 응답 대기 제한 시간 하나만 쓴다).
    ...(p === 'HTTP' && !src && d.timeout ? {timeout: d.timeout} : {}),
    ...(p === 'HTTP' && d.tls ? {tls: d.tls} : {}),
    ...(p === 'HTTP' ? {http: normalizedHttp(src, d.http)} : {}),
    ...(p === 'TCP' ? {tcp: normalizedTcp(src, d.tcp)} : {}),
    ...(isProtocol(p) && p !== 'HTTP' && p !== 'TCP' ? {messaging: normalizedMessaging(p, src, d.messaging)} : {}),
    ...(p === 'JDBC' ? {jdbc: d.jdbc} : {}),
    ...(isJobProtocol(p) && p !== 'JDBC' ? {file: normalizedFile(p, d.file)} : {})
  };
}
/** 새 통신 설정. 내부 키는 서버가 만드는 불변 값을 흉내 낸다(화면에 보이지 않음). 설정명은 기능 이름 + 순번. */
export function newChannel(p: AdapterProtocol, fn: ChannelFunction, existing: readonly AdapterChannel[], issued = 0): ChannelDraft {
  const base = functionLabel(fn);
  let n = existing.filter(c => c.fn === fn).length + 1;
  while (existing.some(c => c.name === `${base} ${n}`)) n++;
  // 통신 설정 ID 순번: 이미 발급한 최대 순번(지운 설정 포함) + 1. 지운 순번을 다시 쓰지 않는다(서버가 방향별 최대값을 보관, 04 U80).
  const seq = nextChannelSeq(existing, isInbound({fn}), issued);
  return toDraft({
    key: 'ch-' + (globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 8)),
    seq,
    name: `${base} ${n}`,
    fn,
    enabled: true,
    endpoint: '',
    ...(p === 'JDBC' && fn === 'QUERY' ? {jdbc: {...defaultJdbc(), readOnly: true}} : {})
  });
}
/** 통신 설정 ID 순번 상한(IN01~IN99·OUT01~OUT99). 넘으면 새 설정을 만들지 않는다(세 자리 ID를 만들지 않음). */
export const CHANNEL_SEQ_MAX = 99;
/** 방향별 다음 순번 = max(남은 설정의 최대 순번, 이미 발급한 최대 순번) + 1. */
export function nextChannelSeq(existing: readonly AdapterChannel[], inbound: boolean, issued = 0): number {
  return Math.max(issued, 0, ...existing.filter(c => isInbound(c) === inbound).map(c => channelSeq(existing, c))) + 1;
}
/** 프로토콜·방향별 연결 위치 이름과 예시. */
export function endpointLabel(p: AdapterProtocol, src: boolean): [string, string] {
  if (p === 'JDBC') return ['JDBC URL', 'jdbc:postgresql://db.example.invalid:5432/orders'];
  if (p === 'LOCAL_FILE') return ['기준 디렉터리', src ? '/data/jag/inbound/erp' : '/data/jag/outbound/erp'];
  if (p === 'SFTP') return ['서버 주소 (host:port)', 'files.example.invalid:22'];
  if (p === 'TCP') return src ? ['수신 Bind 주소:포트', '0.0.0.0:9100'] : ['대상 서버 목록 (host:port, 쉼표 구분)', 'core-a.example.invalid:9100, core-b.example.invalid:9100'];
  if (p === 'KAFKA') return ['Broker 주소 목록 (host:port, 쉼표 구분)', 'kafka.example.invalid:9093'];
  if (p === 'RABBITMQ') return ['Broker 주소 목록 (host:port, 쉼표 구분)', 'rabbit.example.invalid:5671'];
  return src ? ['수신 Connector', '업무 Connector 선택'] : ['대상 서버 목록 (URL, 쉼표 구분)', 'https://target-a.example.invalid:8443, https://target-b.example.invalid:8443'];
}

interface Props {
  adapterId: string;
  protocol: AdapterProtocol;
  channels: readonly ChannelDraft[];
  onChange: (channels: ChannelDraft[]) => void;
  /** 이 설정을 쓰는 거래 코드(삭제·사용 중지 차단 사유). */
  usersOf: (key: string) => readonly string[];
  /** 저장된 방향별 발급 최대 순번(지운 번호 포함). 새 설정은 이 다음 번호를 받는다. */
  issued?: {in: number; out: number};
  /** 이 편집에서 순번을 발급하면 최대값을 알린다(저장 시 함께 보관). */
  onIssued?: (issued: {in: number; out: number}) => void;
  /** 접속 테스트 권한(등록·수정). 없으면 [접속 테스트] 버튼이 보이지 않는다(04 U88). 기본은 있음. */
  canTest?: boolean;
  /** 접속 테스트 실행 기록(감사 대역). */
  onTested?: (channel: ChannelDraft, result: ConnectionTestResult) => void;
  certificates: readonly string[];
  /** 용도별 인증서 ID(TLS 서버·TLS Client·호출자 신뢰 CA·대상 신뢰 CA). 서버가 용도를 다시 검사한다. */
  certificatesFor?: (use: 'server' | 'client' | 'callerCa' | 'targetCa') => readonly string[];
  extractions: readonly string[];
  credentials: readonly string[];
  /** HTTP 송신 인증 비밀(API Key·Basic·OAuth Secret) ID. */
  sendSecrets?: readonly string[];
  /** Kafka·RabbitMQ 브로커 접속 계정 ID. */
  brokerCredentials?: readonly string[];
  drivers: (dbKind: string) => readonly string[];
  showError?: boolean;
}
interface State {
  results: Record<string, ConnectionTestResult>;
  /** 세부 설정을 접은 통신 설정 키. 기본은 펼침이며 사용자가 접은 설정만 접힌 채로 둔다(입력 중 접힘 방지). */
  closed: readonly string[];
}
export class AdapterChannelEditor extends React.Component<Props, State> {
  state: State = {results: {}, closed: []};
  /**
   * 이 편집에서 방향별로 이미 발급한 최대 순번. 저장된 설정의 순번에서 시작하고, 추가했다 지운 순번도 기억해
   * 다시 쓰지 않는다(서버는 방향별 최대값을 영구 보관한다).
   */
  private issued = issuedSeq(this.props.channels, this.props.issued);
  private emit = (cs: ChannelDraft[]) => this.props.onChange(orderChannels(cs));
  private patch = (k: string, p: Partial<ChannelDraft>) => {
    this.emit(this.props.channels.map(c => (c.key === k ? {...c, ...p} : c)));
    // 입력이 바뀌면 이전 테스트 결과는 더 이상 이 입력의 결과가 아니다.
    if (this.state.results[k]) this.setState(s => ({results: Object.fromEntries(Object.entries(s.results).filter(([x]) => x !== k))}));
  };
  private add = (fn: ChannelFunction) => {
    // 같은 계열 묶음의 끝에 넣는다(orderChannels: 수신 묶음 → 송신 묶음).
    const inbound = isInbound({fn});
    const c = newChannel(this.props.protocol, fn, this.props.channels, inbound ? this.issued.in : this.issued.out);
    if ((c.seq || 0) > CHANNEL_SEQ_MAX) return;
    if (inbound) this.issued.in = c.seq || 0;
    else this.issued.out = c.seq || 0;
    this.props.onIssued?.({...this.issued});
    this.emit([...this.props.channels, c]);
  };
  /** 이 방향의 다음 순번이 상한을 넘는가. */
  private exhausted = (inbound: boolean) =>
    nextChannelSeq(this.props.channels, inbound, inbound ? this.issued.in : this.issued.out) > CHANNEL_SEQ_MAX;
  private remove = (k: string) => this.emit(this.props.channels.filter(c => c.key !== k));
  private test = (c: ChannelDraft) => {
    const result = connectionTest(this.props.adapterId, this.props.protocol, fromDraft(this.props.protocol, c));
    this.setState(s => ({results: {...s.results, [c.key]: result}}));
    this.props.onTested?.(c, result);
  };
  render() {
    const {protocol: p, channels} = this.props;
    const fam = familyChannels[p];
    const full = channels.length >= channelLimits.perAdapter;
    const group = (src: boolean) => {
      const [fn, label] = src ? fam.in : fam.out,
        list = channels.filter(c => isInbound(c) === src);
      return (
        <div className={'adapter-channel-group ' + (src ? 'in' : 'out')} role="group" aria-label={`${label} 설정 (${src ? '수신' : '송신'})`}>
          <div className="adapter-channel-group-head">
            <div>
              <b>
                {label} 설정 <span className="adapter-channel-count">{list.length}개</span>
              </b>
              <small>{src ? `${label}: 요청·메시지·파일을 받는 쪽입니다. 거래의 SRC로 고릅니다.` : `${label}: 대상으로 보내는 쪽입니다. 거래의 TGT로 고릅니다.`}</small>
            </div>
            <button
              disabled={full || this.exhausted(src)}
              title={
                full
                  ? `통신 설정은 최대 ${channelLimits.perAdapter}개입니다.`
                  : this.exhausted(src)
                  ? `${src ? 'IN' : 'OUT'} 통신 설정 ID 순번(${CHANNEL_SEQ_MAX})을 모두 썼습니다. 지운 번호는 다시 쓰지 않으므로 새 Adapter에 추가하세요.`
                  : undefined
              }
              onClick={() => this.add(fn)}
            >
              ＋ {label} 추가
            </button>
          </div>
          {list.length ? list.map(c => this.card(c)) : <p className="adapter-channel-empty">{label} 설정이 없습니다. 이 Adapter로 {src ? '받지 않으면' : '보내지 않으면'} 비워 둡니다.</p>}
        </div>
      );
    };
    return (
      <section className="rv-panel adapter-channels" aria-label="통신 설정">
        <header className="rv-panel-head">
          <div>
            <h3>통신 설정</h3>
            <p>
              {fam.in[1]}(수신)·{fam.out[1]}(송신) 설정을 필요한 만큼 추가합니다. 쓰지 않는 기능은 비워 두면 자원을 만들지 않습니다. 거래는 이 설정을
              통신 설정 ID로 골라 쓰며, 같은 Adapter의 수신 설정과 송신 설정을 한 거래에 함께 쓸 수도 있습니다.
            </p>
          </div>
        </header>
        {!channels.length && (
          <div className="rv-alert" role="status">
            통신 설정이 없습니다. 저장은 할 수 있지만 사용(활성화)하려면 사용 중인 설정이 1개 이상 있어야 합니다.
          </div>
        )}
        {group(true)}
        {group(false)}
      </section>
    );
  }
  private card(c: ChannelDraft) {
    const p = this.props.protocol,
      src = isInbound(c),
      users = this.props.usersOf(c.key),
      [epLabel, epHint] = endpointLabel(p, src),
      result = this.state.results[c.key],
      blocked = users.length ? `이 설정을 쓰는 거래가 있습니다: ${users.join(', ')}` : '';
    return (
      <article key={c.key} className={'adapter-channel ' + (src ? 'in' : 'out') + (c.enabled ? '' : ' off')} aria-label={`통신 설정 ${c.name}`}>
        <div className="adapter-channel-head">
          <span className={'adapter-channel-kind ' + (src ? 'in' : 'out')}>
            {functionLabel(c.fn)} · {src ? '수신' : '송신'}
          </span>
          <code className="adapter-channel-id" title="통신 설정 ID: 거래·로그·통계 목록에 이 ID로 표시됩니다. 한 번 정해지면 바뀌지 않습니다.">
            {channelIdFor(this.props.adapterId || 'Adapter ID', this.props.channels, c)}
          </code>
          <label className="adapter-channel-name">
            설정명
            <input aria-label="설정명" aria-required="true" maxLength={channelLimits.nameLength} value={c.name} onChange={e => this.patch(c.key, {name: e.target.value})} />
          </label>
          <label className="rv-inline-check" title={!c.enabled || !blocked ? undefined : blocked}>
            <input
              type="checkbox"
              aria-label="설정 사용"
              checked={c.enabled}
              disabled={c.enabled && !!blocked}
              onChange={e => this.patch(c.key, {enabled: e.target.checked})}
            />
            사용
          </label>
          <div className="rv-actions">
            {testable(c) && this.props.canTest !== false && (
              <button
                className="primary-ghost"
                title={'저장 전 입력값으로 대상 서버마다 주소 확인·연결·보안/인증·응답 지연을 확인합니다. 결과는 저장하지 않습니다.'}
                onClick={() => this.test(c)}
              >
                접속 테스트
              </button>
            )}
            <button disabled={!!blocked} title={blocked || undefined} onClick={() => this.remove(c.key)}>
              설정 삭제
            </button>
          </div>
        </div>
        <div className="rv-grid two">
          <label>
            {epLabel}
            {src && p === 'HTTP' ? (
              // HTTP Server는 포트를 새로 열지 않는다. 설치 때 정한 업무 Connector를 고르고 TLS 방식·인증서 요청 정책은 Connector를 따른다(BE-05).
              <select
                aria-label="연결 주소"
                aria-required="true"
                value={c.endpoint}
                title="업무 Connector는 설치 때 Tomcat server.xml에서 정합니다. 같은 Connector를 여러 수신 설정이 함께 쓰며 요청은 거래 경로로 나뉩니다."
                onChange={e => {
                  const k = connectorOf(e.target.value);
                  // TLS를 따로 둔 설정은 방식·인증서 요청 정책을 새 Connector에 맞춘다(인증서 자산 선택은 다시 확인).
                  this.patch(c.key, {endpoint: e.target.value, ...(c.tls && k ? {tls: {...c.tls, mode: k.mode, listener: k.listener, ...(k.mode === 'HTTP' ? {serverKey: '', trustCa: ''} : k.listener === 'NONE' ? {trustCa: ''} : {})}} : {})});
                }}
              >
                <option value="">{epHint}</option>
                {c.endpoint && !connectorOf(c.endpoint) && <option value={c.endpoint}>{c.endpoint} (등록되지 않은 Connector — 다시 고르세요)</option>}
                {businessConnectors.map(k => (
                  <option key={k.endpoint} value={k.endpoint}>
                    {k.endpoint} · {k.label}
                  </option>
                ))}
              </select>
            ) : (
              <input aria-label="연결 주소" aria-required="true" value={c.endpoint} placeholder={epHint} onChange={e => this.patch(c.key, {endpoint: e.target.value})} />
            )}
          </label>
          {!src && p === 'HTTP' && (
            <label>
              전체 제한 시간
              <input aria-label="전체 제한 시간" value={c.timeout || ''} placeholder="비우면 통신 정책 상속 (예: 5초)" onChange={e => this.patch(c.key, {timeout: e.target.value})} />
            </label>
          )}
        </div>
        {!src && (p === 'HTTP' || p === 'TCP') && (
          <p className="rv-caption">대상 서버를 여러 개 넣으면 분배·장애 제외 단위가 됩니다(최대 {channelLimits.serversPerChannel}개). 다른 서버군은 송신 설정을 따로 추가하세요.</p>
        )}
        <details
          className="rv-details"
          open={!this.state.closed.includes(c.key)}
          onToggle={e => {
            const opened = e.currentTarget.open;
            this.setState(s => ({closed: opened ? s.closed.filter(k => k !== c.key) : [...new Set([...s.closed, c.key])]}));
          }}
        >
          <summary>{p === 'HTTP' ? 'HTTP 연결·보안' : p === 'TCP' ? 'TCP 전문·연결' : isJobProtocol(p) ? (p === 'JDBC' ? 'DB 연결' : '파일 연결') : p === 'KAFKA' ? 'Kafka 연결' : 'RabbitMQ 연결'} 세부 설정</summary>
          {p === 'HTTP' && (
            <>
              <TlsPolicyFields source={src} value={c.tls} connector={src ? connectorOf(c.endpoint) : undefined} certificatesFor={this.props.certificatesFor} onChange={tls => this.patch(c.key, {tls})} />
              <HttpFields
                source={src}
                value={c.http}
                secrets={this.props.sendSecrets || []}
                extractions={this.props.extractions}
                onChange={patch => this.patch(c.key, {http: {...c.http, ...patch}})}
              />
            </>
          )}
          {p === 'TCP' && (
            <TcpFields
              source={src}
              value={c.tcp}
              certificates={this.props.certificates}
              extractions={this.props.extractions}
              onChange={patch => this.patch(c.key, {tcp: {...c.tcp, ...patch}})}
            />
          )}
          {isJobProtocol(p) && (
            <BatchAdapterFields
              protocol={p}
              jdbc={c.jdbc}
              file={c.file}
              credentials={this.props.credentials}
              drivers={this.props.drivers(c.jdbc.dbKind)}
              onJdbc={patch => this.patch(c.key, {jdbc: {...c.jdbc, ...patch}})}
              onFile={patch => this.patch(c.key, {file: {...c.file, ...patch}})}
            />
          )}
          {(p === 'KAFKA' || p === 'RABBITMQ') && (
            <MessagingFields
              protocol={p}
              source={src}
              value={c.messaging}
              credentials={this.props.brokerCredentials || []}
              certificates={this.props.certificatesFor?.('targetCa') || this.props.certificates}
              onChange={patch => this.patch(c.key, {messaging: {...c.messaging, ...patch}})}
            />
          )}
        </details>
        {result && (
          <div className={'connection-test ' + (result.ok ? 'ok' : 'fail')} role="status" aria-label="접속 테스트 결과">
            <b>접속 테스트 {result.ok ? '성공' : '실패'}</b> · {result.summary}
            {!!result.rows.length && (
              <table className="rv-table compact">
                <thead>
                  <tr>
                    {['대상', '주소 확인', '연결', '보안·인증', '응답 지연', '결과'].map(h => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map(r => (
                    <tr key={r[0]}>
                      {r.map((v, n) => (
                        <td key={n}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <small>업무 전문은 보내지 않았으며 결과는 저장하지 않습니다(실행 사실만 감사 이력에 남음).</small>
          </div>
        )}
      </article>
    );
  }
}
