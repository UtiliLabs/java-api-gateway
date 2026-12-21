import type {
  DeploymentEvidence,
  DeploymentState,
  NodeDeployment
} from '../src/features/deployment-history/model/deployment-display';
import {fixtures} from './fixtures';
/**
 * 설정 적용 이력 검토 데이터(Mock). 실제 인스턴스 적용 결과가 아니다.
 * 전체 적용 완료·일부 적용 실패·적용 진행 중·상태 미확인 4가지 업무 상태를 모두 보여 주도록 구성한다.
 */
const changes = [
  '주문 API(API-ORD-0001) 타임아웃 3초 → 5초',
  'SRC Adapter SAH-EXT-001 수신 포트 변경',
  '결제 TGT Adapter 등록 서버 2대 → 3대',
  '호출량 제어 QA-RATE 동시 처리 20 → 30건',
  'Client CLI-ORD-01 사용 API 2건 추가',
  '응답 코드 E-1001 메시지 문구 변경',
  '로그 설정 관리: 거래 본문 저장 기간 30일 → 14일',
  '알림 채널 운영팀 메일 수신자 추가',
  '요청 값 추출 규칙 ORDER_NO 경로 변경',
  '통신 정책 재시도 2회 → 1회'
];
/** 회차별 상태: 25 완료, 24 일부 실패, 23 진행 중, 22 미확인, 나머지 완료. */
function nodeState(version: number, node: number): {state: DeploymentState; reason?: string} {
  if (node === 2 && version === 24) return {state: 'FAILED', reason: '설정 검증 실패: TGT 인증서 만료(CRT-PAY-002)'};
  if (node === 2 && version === 23) return {state: 'PENDING'};
  if (node === 2 && version === 22) return {state: 'UNKNOWN', reason: '인스턴스 응답 없음(10초 초과) · 재확인 필요'};
  return {state: 'APPLIED'};
}
export function deploymentExamples(): readonly DeploymentEvidence[] {
  // 목록 행([적용 ID, 설정 버전, 요청자, 'MM-dd HH:mm:ss', ...])과 같은 키로 대상별 결과를 만든다.
  return fixtures['deployment-history'].map(r => {
    const v = Number(r[1]);
    const [md, time] = r[3].split(' ');
    const base = Date.parse(`2026-${md}T${time}+09:00`);
    const iso = (offsetSec: number) => {
      const d = new Date(base + offsetSec * 1000 + 9 * 3600 * 1000);
      return d.toISOString().slice(0, 19) + '+09:00';
    };
    const targets = [
      {id: 'JAG-01', boot: '1'},
      {id: 'JAG-02', boot: '1'}
    ];
    const results: NodeDeployment[] = targets.map((t, i) => {
      const s = nodeState(v, i + 1);
      return {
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
      environment: '개발',
      version: r[1],
      changes: changes[v % changes.length],
      requestedBy: r[2],
      requestedAt: iso(0),
      targets,
      results,
      sample: true
    };
  });
}
