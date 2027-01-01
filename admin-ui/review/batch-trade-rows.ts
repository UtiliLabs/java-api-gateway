import type {ConfigurationListRow} from '../src/features/configuration-management/model/configuration-list';
import {managedAudit} from './audit-fixture';
import {jobOf} from './execution-fixture';

const option = (j: ReturnType<typeof jobOf>, name: string) => j?.fileOptions?.find(o => o[0] === name)?.[1] || '';
const table = (j: ReturnType<typeof jobOf>, stage: string, re: RegExp) => re.exec(j?.stages.find(x => x.stage === stage)?.sql || '')?.[1] || '';
/**
 * 처리 단계 거래의 SRC·TGT Endpoint(04 U80): 무엇을 읽어 어디에 쓰는지. 파일은 수집 대상·파일 이름, DB는 조회·적재 테이블,
 * TCP Polling은 요청 전문 코드, 송신은 TGT 기본 경로다. 알 수 없으면 '—'.
 */
export function jobEndpoints(id: string): [string, string] {
  const j = jobOf(id);
  const collect = option(j, '수집 대상'),
    polling = /전문 코드 (\w+)/.exec(option(j, 'Polling 요청 전문'))?.[1],
    from = table(j, 'QUERY', /\bFROM\s+(\w+)/i),
    file = option(j, '파일 이름'),
    into = table(j, 'APPLY', /\bINTO\s+(\w+)/i);
  const src = collect ? `경로 ${collect}` : polling ? `전문 ${polling}` : from ? `DB ${from}` : '—';
  const tgt = file ? `파일 ${file}` : into ? `DB ${into}` : j?.type.endsWith('송신') ? '기본 경로' : '—';
  return [src, tgt];
}

/**
 * 처리 단계 거래 행([거래 코드, 거래 이름, 거래 유형, SRC, TGT, 실행 방식, 사용 여부, 적용 상태])을
 * [거래 등록 관리] 공통 목록 행으로 바꾼다(04 U76, 검토 대역). 요청·메시지 거래와 같은 열(SRC·SRC Endpoint·TGT·TGT Endpoint·프로토콜)로 보여
 * 배치도 어디서 읽어 어디로 보내는지 한눈에 보이게 한다. 키는 `jobs|ID`이며 누르면 처리 단계 거래 상세가 열린다.
 */
export function batchTradeRows(rows: readonly (readonly string[])[], channels: readonly (readonly string[])[] = []): ConfigurationListRow[] {
  // 프로토콜 열: 요청을 받는 거래와 같이 'SRC 연결 방식 → TGT 연결 방식'(통신 설정의 프로토콜).
  const wire = (ref: string) => channels.find(c => c[0] === ref)?.[6] || '미확인';
  return rows.map(r => ({
    // 적용된 처리 단계 거래도 요청·메시지 거래와 같은 등록·수정 메타데이터를 보인다.
    audit: managedAudit('jobs', r[0]),
    key: 'jobs|' + r[0],
    id: r[0],
    name: r[1],
    // 요청·메시지 거래와 같은 [SRC, SRC Endpoint, TGT, TGT Endpoint, 응답 제한 시간] 열. 배치는 실행 시간 상한을 쓰므로 응답 제한은 '—'.
    activeFields: ((e: [string, string]) => [r[3] || '—', e[0], r[4] || '—', e[1], '—'])(jobEndpoints(r[0])),
    candidateFields: undefined,
    protocol: `${wire(r[3])} → ${wire(r[4])}`,
    tradeKind: '처리 단계',
    revision: 1,
    enabled: r[6] === '사용',
    candidateStatus: r[7] && r[7] !== '적용 완료' ? r[7] : '',
    // 적용 상태가 있으면(적용 대기 등) 아직 운영에 올린 적이 없는 것이라 '미적용'으로 둔다('적용 미확인' 경고는 인스턴스 응답을 모를 때만).
    syncStatus: r[7] === '적용 완료' ? '적용 완료' : r[7] ? '미적용' : '미확인',
    referenceSearch: [r[3] || '', r[4] || ''],
    virtualStatus: '해당 없음'
  }));
}
