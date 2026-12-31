/**
 * 검토(Mock) 전용: 통신 설정 접속 테스트·운영 명령 대역(04 U79).
 *
 * 실제 제품 계약(서버가 수행):
 * - 접속 테스트는 **저장 전 입력값**(또는 저장된 활성 설정)으로 관리 노드가 대상 서버마다 DNS → 연결 → TLS/인증 → 응답 지연을 확인한다.
 *   업무 전문은 보내지 않으며 결과는 저장하지 않는다(감사 이력에는 실행 사실·대상·결과 요약만, 비밀 원문 없음).
 *   목적지는 등록·허용된 주소만, 동시 1건·사용자당 분당 6회·서버당 5초 제한으로 실행한다. 승인 신청 전에 설정 오류를 찾는 용도다.
 * - 재접속(송신 연결 풀·세션)·재구동(TCP 리스너·구독 소비자)은 '운영 명령' 반영 경로다: 설정을 바꾸지 않고 대상 인스턴스의
 *   해당 통신 설정 자원만 새 연결로 교체한다. 진행 중 거래는 마감 시간까지 끝내고(신규만 새 자원), 다른 설정·다른 Adapter는 건드리지 않는다.
 * 이 파일은 표본 상태로 결과 모양만 보여 준다. 실제 네트워크 호출을 하지 않는다.
 */
import type {AdapterProtocol} from './messaging-model';
import {channelOperation, type ChannelCommand} from '../src/shared/config/adapter-channels';
import {channelServers, isInbound, validateChannel, type AdapterChannel} from './design-model';
import {adapterSample} from './adapter-catalog';

/** 대상 서버 한 대의 접속 테스트 결과 행 [대상, 주소 확인, 연결, 보안·인증, 응답 지연, 결과]. */
export type TestRow = readonly [string, string, string, string, string, string];
export interface ConnectionTestResult {
  readonly ok: boolean;
  readonly summary: string;
  readonly rows: readonly TestRow[];
}
/** 접속 테스트를 할 수 있는 통신 설정: 게이트웨이가 밖으로 연결하는 설정(Server 제외). */
export const testable = (c: Pick<AdapterChannel, 'fn'>) => c.fn !== 'SERVER';
/** 운영 명령 종류: 프로토콜·기능의 실제 연결 자원에 맞춘 공통 표(04 U81). 연결 자원이 없으면 null(버튼 없음). */
export const channelCommand = (p: AdapterProtocol | undefined, c: Pick<AdapterChannel, 'fn'>) => channelOperation(p, c.fn);
export const commandLabel = (cmd: ChannelCommand) => (cmd === 'RESTART' ? '재구동' : '재접속');
/** 명령이 없는 설정의 안내(마우스를 올리면 보임). */
export const noCommandReason = (p: AdapterProtocol | undefined, c: Pick<AdapterChannel, 'fn'>) =>
  p === 'LOCAL_FILE'
    ? '로컬 디렉터리는 네트워크 연결이 없어 재접속·재구동이 없습니다. 권한·경로는 접속 테스트로 확인합니다.'
    : c.fn === 'SERVER'
      ? 'HTTP 수신은 모든 HTTP Server 설정이 업무 Connector 하나를 함께 써서 설정별 재구동이 없습니다. 변경은 설정 반영으로 교체됩니다.'
      : '';
/** 연결 대상 목록: 송신 계열은 대상 서버들, 구독·파일·DB는 연결 주소(브로커 목록은 각각). */
const targets = (p: AdapterProtocol, c: AdapterChannel) =>
  p === 'LOCAL_FILE' ? [c.endpoint.trim()] : p === 'JDBC' ? [c.endpoint.trim()] : channelServers(c.endpoint);
const secured = (p: AdapterProtocol, c: AdapterChannel) =>
  p === 'HTTP'
    ? /^https:/i.test(c.endpoint)
      ? c.tls?.mode === 'MTLS'
        ? 'mTLS 확인'
        : 'TLS 인증서 확인'
      : '평문(TLS 없음)'
    : p === 'TCP'
      ? c.tcp?.tls === 'NONE'
        ? '평문(TLS 없음)'
        : 'TLS 인증서 확인'
      : p === 'JDBC'
        ? `DB 로그인(${c.jdbc?.credentialRef || '계정 미선택'})`
        : p === 'SFTP'
          ? `호스트 키·계정(${c.file?.credentialRef || '미선택'})`
          : p === 'LOCAL_FILE'
            ? '디렉터리 권한'
            : `Broker 인증(${c.messaging?.credentialRef || '자격 미선택'})`;
/**
 * 접속 테스트(표본). 입력 검증 오류가 있으면 연결을 시도하지 않고 그 오류를 돌려준다(잘못된 값으로 밖에 연결하지 않음).
 * 표본 상태에서 '장애'인 서버는 연결 단계 실패, '.invalid' 주소는 주소 확인 실패로 보인다.
 */
export function connectionTest(adapterId: string, p: AdapterProtocol, c: AdapterChannel): ConnectionTestResult {
  if (!testable(c)) return {ok: false, summary: 'Server 설정은 접속 테스트 대상이 아닙니다. 수신 상태는 상세의 운영 상태로 확인합니다.', rows: []};
  const invalid = validateChannel(p, c);
  if (invalid) return {ok: false, summary: '입력값 확인 실패로 연결을 시도하지 않았습니다: ' + invalid, rows: []};
  const sample = adapterSample(adapterId)?.channels.find(x => x.key === c.key);
  const rows: TestRow[] = targets(p, c).map((ep, n) => {
    const host = ep.replace(/^[a-z]+:\/\//i, '').replace(/^jdbc:[a-z:]+(\/\/|@)?/i, '');
    if (/\.invalid\b|\.example\b/i.test(host) && !sample) return [ep, '실패 · 이름을 찾을 수 없음', '—', '—', '—', '실패'];
    const down = sample?.servers?.find(s => s[0] === ep)?.[1] === '장애';
    if (down) return [ep, '성공', '실패 · 연결 시간 초과(3,000ms)', '—', '—', '실패'];
    return [ep, p === 'LOCAL_FILE' ? '해당 없음' : '성공', '성공', secured(p, c) + ' 성공', `${18 + n * 7}ms`, '성공'];
  });
  const failed = rows.filter(r => r[5] !== '성공').length;
  return {
    ok: failed === 0,
    summary: failed
      ? `대상 ${rows.length}개 중 ${failed}개 실패 · 실패한 대상의 주소·방화벽·인증서를 확인한 뒤 다시 테스트하세요.`
      : `대상 ${rows.length}개 모두 접속 성공 · ${isInbound(c) ? '' : '승인 신청 전 '}설정 오류가 없습니다.`,
    rows
  };
}
