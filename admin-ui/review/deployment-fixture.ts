import type {
  DeploymentEvidence,
  DeploymentKind,
  DeploymentState,
  NodeDeployment
} from '../src/features/deployment-history/model/deployment-display';
import type {Row} from '../src/shared/api/ui-port';
import {fixtures} from './fixtures';
/**
 * 설정 적용 이력 검토 데이터(Mock). 실제 인스턴스 적용 결과가 아니다.
 * 전체 적용 완료·부분 적용·적용 실패·진행 중·예약·롤백 완료·상태 미확인을 모두 보여 주도록 구성한다(04 U85).
 */
/** 인스턴스별 결과를 직접 기록한 적용(검토 중 생긴 적용·순차 적용 표본). 없으면 목록 상태로 만든다. */
export interface MetaNode {
  id: string;
  state: DeploymentState;
  reason?: string;
  order?: number;
  durationMs?: number;
}
export interface DeploymentMeta {
  kind?: DeploymentKind;
  /** 적용 방식(04 U86). 없으면 전체 동시 적용. */
  mode?: 'ALL' | 'ROLLING';
  /** 적용 직전 운영 버전. */
  fromVersion?: string;
  /** 인스턴스별 결과(대상 인스턴스 = 이 목록). 재적용은 원래 적용에서 실패·미확인인 인스턴스만 대상으로 한다. */
  nodes?: readonly MetaNode[];
  scheduledAt?: string;
  cancelled?: boolean;
  retryOf?: string;
  rollbackTo?: string;
  changes?: string;
}
/** 적용 ID별 부가 정보. 검토 대역의 재적용·예약 취소 조치가 여기에 기록한다. */
export const deploymentMeta = new Map<string, DeploymentMeta>([
  ['DEP-028', {scheduledAt: '2026-12-14T02:00:00+09:00', changes: '거래 TRX-PAY-0001 타임아웃 5초 → 8초 · 야간 점검 시간 예약 적용'}],
  ['DEP-026', {kind: 'ROLLBACK', rollbackTo: '24', changes: '롤백: 버전 25의 ADH-0012 대상 서버 변경을 되돌림(버전 24 내용으로 새 적용)'}],
  [
    'DEP-027',
    {
      // 순차 적용 표본(04 U86): JAG-01 적용·확인 후 JAG-02에서 실패 → 그 뒤 인스턴스는 적용하지 않고 이전 버전 유지.
      mode: 'ROLLING',
      fromVersion: '26',
      changes: '응답 코드 RSP-ORD-001 매핑 2건 변경 · ADH-0012 연결 제한 50 → 80',
      nodes: [
        {id: 'JAG-01', state: 'APPLIED', order: 1, durationMs: 1840},
        {id: 'JAG-02', state: 'FAILED', order: 2, durationMs: 960, reason: '설정 적재 실패: 메모리 상한 초과로 새 스냅샷 거부(이전 버전 26 유지) · 순차 적용 중단'},
        {id: 'JAG-03', state: 'UNKNOWN', order: 3, reason: '순차 적용 중단 · 전환 보류'}
      ]
    }
  ]
]);
const changes = [
  '주문 거래(TRX-ORD-0001) 타임아웃 3초 → 5초',
  'ADH-0001 · 내부 업무 수신 허용 대역 변경',
  'ADH-0012 · 운영 서버군 대상 서버 2대 → 3대',
  '호출량 제어 QA-RATE 동시 처리 20 → 30건',
  'Client CLI-ORD-01 사용 거래 2건 추가',
  '응답 코드 E-1001 메시지 문구 변경',
  '로그 설정 관리: 거래 본문 저장 기간 30일 → 14일',
  '알림 채널 운영팀 메일 수신자 추가',
  '요청 값 추출 규칙 ORDER_NO 경로 변경',
  '통신 정책 재시도 2회 → 1회'
];
/** 원래 적용에서 적용되지 않은 인스턴스(실패·미확인·대기). 실패 인스턴스만 재적용의 대상이다(의견서 UI-10). */
export function unappliedNodes(r: Row, history:readonly Row[]) {
  const delegated=new Set(history.flatMap(row=>{
    const meta=deploymentMeta.get(row[0]);
    return meta?.retryOf===r[0] ? meta.nodes?.map(n=>n.id)??[] : [];
  }));
  return deploymentExamples([r])[0].results.filter(n=>n.state!=='APPLIED' && !delegated.has(n.id)).map(n=>n.id);
}
/** 같은 버전의 부분 재시도 성공만으로 미처리 서버까지 정상으로 간주하지 않는다. */
export function incompleteRelease(row:Row,history:readonly Row[]) {
  return history.some(r=>r[1]===row[1] && ['부분 적용','적용 실패','상태 미확인'].includes(r[5])
    && unappliedNodes(r,history).length>0);
}
/** 목록 행 상태로 인스턴스 결과를 만든다: 부분 적용·미확인은 JAG-02만, 적용 실패는 둘 다, 예약은 둘 다 대기. */
function nodeState(r: Row, node: number): {state: DeploymentState; reason?: string} {
  const v = Number(r[1]);
  if (r[5] === '예약' || r[5] === '예약 취소') return {state: 'PENDING', reason: r[5] === '예약' ? '예약 시각에 적용' : '예약 취소 · 적용하지 않음'};
  if (r[5] === '적용 실패') return {state: 'FAILED', reason: '설정 검증 실패: 참조한 통신 설정 TMO-PAY-002 없음'};
  if (node !== 2) return {state: 'APPLIED'};
  if (r[5] === '부분 적용')
    return {state: 'FAILED', reason: v === 27 ? '설정 적재 실패: 메모리 상한 초과로 새 스냅샷 거부(이전 버전 26 유지)' : '설정 검증 실패: TGT 인증서 만료(CRT-PAY-002)'};
  if (r[5] === '적용 진행 중') return {state: 'PENDING', reason: '인스턴스 Drain·점검 중 · 복귀 시 자동 적재'};
  if (r[5] === '상태 미확인') return {state: 'UNKNOWN', reason: '인스턴스 응답 없음(10초 초과) · 재확인 필요'};
  return {state: 'APPLIED'};
}
/**
 * 목록 행([적용 ID, 설정 버전, 요청자, 'MM-dd HH:mm:ss', 적용 현황, 상태])과 같은 키로 대상별 결과를 만든다.
 * rows를 주면 검토 중 생긴 재적용 행도 포함한다.
 */
export function deploymentExamples(rows: readonly Row[] = fixtures['deployment-history']): readonly DeploymentEvidence[] {
  return rows.map(r => {
    const v = Number(r[1]);
    const [md, time] = r[3].split(' ');
    const base = Date.parse(`${md.length===5?'2026-'+md:md}T${time}+09:00`);
    const iso = (offsetSec: number) => {
      const d = new Date(base + offsetSec * 1000 + 9 * 3600 * 1000);
      return d.toISOString().slice(0, 19) + '+09:00';
    };
    const meta = deploymentMeta.get(r[0]) || {};
    const targets = meta.nodes ? meta.nodes.map(n => ({id: n.id, boot: '1'})) : [
      {id: 'JAG-01', boot: '1'},
      {id: 'JAG-02', boot: '1'}
    ];
    const results: NodeDeployment[] = targets.map((t, i) => {
      const recorded = meta.nodes?.[i];
      const s = recorded || nodeState(r, i + 1);
      return {
        order: recorded?.order ?? (meta.mode==='ROLLING'?i+1:undefined),
        durationMs: recorded?.durationMs,
        id: t.id,
        boot: t.boot,
        targetVersion: String(v),
        actualVersion: s.state === 'APPLIED' ? String(v) : s.state === 'FAILED' ? String(v - 1) : undefined,
        appliedAt: s.state === 'APPLIED' ? iso(i + 1) : undefined,
        state: s.state,
        verified: s.state !== 'UNKNOWN',
        reason: s.reason
      };
    });
    return {
      id: r[0],
      kind: meta.kind,
      scheduledAt: meta.scheduledAt,
      cancelled: meta.cancelled,
      retryOf: meta.retryOf,
      rollbackTo: meta.rollbackTo,
      mode: meta.mode,
      fromVersion: meta.fromVersion,
      environment: '개발',
      version: r[1],
      changes: meta.changes || changes[v % changes.length],
      requestedBy: r[2],
      requestedAt: iso(0),
      targets,
      results,
      sample: true
    };
  });
}
