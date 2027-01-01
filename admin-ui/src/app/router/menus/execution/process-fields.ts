import type {Row} from '../../../../shared/api/ui-port';
import {FieldSpec, Lists, Values} from '../../../../shared/ui/forms/record-spec';
import {reservedBinds, sqlIssue, sqlStageKinds, sqlStageLabel, type SqlStageCode} from '../../../../shared/config/job-sql';
import {codeNames, type CodeBook} from '../../../../shared/codes/code-book';

/* ── 거래 실행 관리(04 U69) ─────────────────────────────────── */

/**
 * 처리 방식(공통 코드 JOB_TYPE 표시 이름)별 SRC·TGT 구분. 처리 방식은 고르는 값이 아니라 SRC·TGT 종류에서 정해진다(04 U89):
 * 파일·DB를 읽어 오는 SRC, TCP Polling SRC를 고르면 그에 맞는 처리 단계만 보인다(선택적 구성).
 */
export const dbSrc = (v: Values) => (v.type || '').startsWith('DB →');
export const fileSrc = (v: Values) => (v.type || '').startsWith('파일 →');
export const dbTgt = (v: Values) => v.type === 'DB → DB' || v.type === '파일 → DB';
export const fileTgt = (v: Values) => v.type === 'DB → 파일' || v.type === '파일 → 파일';
export const polling = (v: Values) => v.type === 'TCP Polling';
export const on = (v: Values, k: string) => v[k] === 'Y';
/** 파일 계열 통신 설정의 프로토콜 표시 이름(FTP는 지원하지 않는다, 04 U72). */
export const fileKinds = ['SFTP', '로컬 디렉터리'];
/** 통신 설정 행의 [방향, 프로토콜] → 처리 단계에서의 역할(04 U89). */
export const sideKind = (row: Row | undefined, side: 'src' | 'tgt'): '' | 'DB' | '파일' | 'Polling' | '송신' => {
  if (!row) return '';
  const [dir, protocol] = [row[5], row[6]];
  if (side === 'src') return dir === '수신' && protocol === 'JDBC' ? 'DB' : dir === '수신' && fileKinds.includes(protocol) ? '파일' : dir === '송신' && protocol === 'TCP' ? 'Polling' : '';
  return dir !== '송신' ? '' : protocol === 'JDBC' ? 'DB' : fileKinds.includes(protocol) ? '파일' : '송신';
};
export const channelRow = (l: Lists, ref: string) => (l['adapter-channels'] || []).find(r => r[0] === ref);
/**
 * 처리 단계가 있는 SRC(파일·DB를 읽어 옴, TCP Polling) 후보(04 U89). 거래 등록 화면의 SRC 선택에 요청·메시지를 받는 SRC와 함께 보인다.
 * TCP Polling은 게이트웨이가 상대 서버에 먼저 접속하므로 TCP Client(송신 계열) 설정을 SRC로 쓴다(04 U79 예외).
 */
export const processSources = (l: Lists, codes?: CodeBook): readonly string[] => {
  // 켜진 기능 모듈의 처리 단계 유형(공통 코드 JOB_TYPE, 모듈별로 걸러짐)으로 만들 수 있는 SRC 종류만 남긴다(04 U71).
  const types = codes ? codeNames(codes, 'JOB_TYPE') : undefined;
  const can = (k: string) => !types || types.some(t => (k === 'Polling' ? t === 'TCP Polling' : t.startsWith(k + ' → ')));
  return (l['adapter-channels'] || []).filter(r => {
    const k = sideKind(r, 'src');
    return !!k && can(k);
  }).map(r => r[0]);
};
/** 처리 단계 SRC에 맞는 TGT 후보: DB SRC → DB·파일·송신, 파일 SRC → DB·파일, Polling → DB·HTTP. */
export const processTargets = (l: Lists, src: string, codes?: CodeBook): readonly string[] => {
  const types = codes ? codeNames(codes, 'JOB_TYPE') : undefined;
  const k = sideKind(channelRow(l, src), 'src');
  const allow = (row: Row) => {
    const t = sideKind(row, 'tgt');
    return k === 'DB' ? !!t : k === '파일' ? t === 'DB' || t === '파일' : k === 'Polling' ? t === 'DB' || (t === '송신' && row[6] === 'HTTP/HTTPS') : false;
  };
  // 꺼진 모듈의 조합(예: JDBC가 꺼지면 → DB)은 고를 수 없다.
  return (l['adapter-channels'] || []).filter(r => r[0] !== src && allow(r) && (!types || types.includes(processType(l, src, r[0])))).map(r => r[0]);
};
/** SRC·TGT 종류에서 처리 방식(공통 코드 JOB_TYPE 표시 이름)을 정한다. 처리 단계 SRC가 아니면 빈 값(04 U89). */
export const processType = (l: Lists, src: string, tgt: string): string => {
  const a = sideKind(channelRow(l, src), 'src'),
    b = sideKind(channelRow(l, tgt), 'tgt');
  if (a === 'Polling') return 'TCP Polling';
  if (!a || !b || (a === '파일' && b === '송신')) return '';
  return `${a} → ${b}`;
};
/**
 * 스케줄 대상 거래의 SRC 종류(04 U89). 처리 단계 거래면 'PROCESS', 요청·메시지를 받는 거래면 수신 프로토콜.
 * 거래 목록의 SRC Endpoint 표시값(`POST /v1/x`·`전문 0101`·`토픽 x`·`큐 x`)으로 판정한다. 서버는 적용된 거래 정의로 다시 판정한다.
 */
export const targetSource = (l: Lists, id: string): '' | 'PROCESS' | 'HTTP' | 'TCP' | 'KAFKA' | 'RABBITMQ' => {
  if (!id) return '';
  if ((l.jobs || []).some(r => r[0] === id)) return 'PROCESS';
  const r = (l.apis || []).find(x => x[0] === id);
  if (!r) return '';
  const k = r[2] || '';
  return /^전문\s/.test(k) ? 'TCP' : /^토픽\s/.test(k) ? 'KAFKA' : /^큐\s/.test(k) ? 'RABBITMQ' : 'HTTP';
};
/**
 * 스케줄·수동 내부 실행이 불가능한 사유(04 U89). 빈 문자열이면 내부 실행할 수 있다.
 * 외부 기관 전용 수신 거래는 상대 기관 Client 신원(인증서·서명)이 거래 처리 조건(권한·한도·라우팅)이라 내부 실행 주체로 대신할 수 없다.
 * 서버는 실행 직전 적용된 거래 정의(수신 설정·Client 신원 의존·TCP 세션 문맥 사용)로 같은 판정을 다시 한다.
 */
export const internalRunBlock = (l: Lists, id: string): string => {
  const r = (l.apis || []).find(x => x[0] === id);
  if (!r) return '';
  const inbound = (r[4] || '').split(' / ').filter(Boolean);
  if (inbound.length && inbound.every(x => /기관 수신/.test(x)))
    return `${id}은(는) 외부 기관 전용 수신 거래입니다(${inbound.join(', ')}). 상대 기관 Client 신원(인증서·서명)이 처리 조건이라 스케줄이 내부 실행할 수 없습니다. 내부 업무 수신 경로를 함께 등록하거나 상대 기관에 정해진 시각 호출을 요청하세요.`;
  return '';
};
/** 요청 값에 비밀을 그대로 적지 않게 한다: 인증·비밀번호·토큰 같은 이름은 {secret:SEC-…} 참조로만 받는다(04 U89). */
export function secretLiteral(text: string): boolean {
  // 각 민감 키의 값만 따로 검사한다. 다른 항목의 정상 참조가 같은 줄의 평문을 가리지 않게 한다.
  const safe = text.replace(/(?:authorization|password|passwd|secret|token|api[-_]?key|cookie)["']?\s*[:=]\s*["']?(?:Bearer\s+)?\{secret:[A-Z]{3}-[A-Z0-9]{2,4}-\d{3}\}["']?(?=\s*(?:[,}&\n]|$))/gi, '');
  return /(authorization|password|passwd|secret|token|api[-_]?key|cookie)/i.test(safe.replace(/\{secret:[A-Z]{3}-[A-Z0-9]{2,4}-\d{3}\}/g, ''));
}
export const requestSources = ['HTTP', 'TCP', 'KAFKA', 'RABBITMQ'];
export const sqlField = (key: string, stage: SqlStageCode, when: (v: Values) => boolean, required = true, hint?: string): FieldSpec => ({
  key,
  label: sqlStageLabel[stage],
  kind: 'textarea',
  required,
  maxLength: 8000,
  wide: true,
  section: '처리 단계',
  when,
  hint: hint || `${sqlStageKinds[stage].join('·')} 한 문장. 값은 :이름 바인딩으로만 넣습니다(예약: ${reservedBinds.slice(0, 4).map(x => ':' + x).join(' ')} …).`,
  check: v => sqlIssue(stage, v[key] || '') || ''
});
export const toggle = (key: string, label: string, when: (v: Values) => boolean, hint?: string): FieldSpec => ({key, label, kind: 'check', section: '처리 단계', when, hint});
export const runStates = (r: Row) => r[9];
