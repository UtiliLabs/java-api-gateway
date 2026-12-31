import * as React from 'react';

/** 변경 처리 단계(04 U85). */
export type ChangeStep = 'save' | 'approve' | 'apply' | 'result';
/** 단계별 대기 건수(서버 권위 집계). 모르는 단계는 비운다. */
export interface ChangeFlowCounts {
  /** 저장만 되고 승인 신청 전인 변경 후보. */
  save?: number;
  /** 승인 대기(거래 신청 + 설정 변경). */
  approve?: number;
  /** 승인되어 적용을 기다리는 변경. */
  apply?: number;
  /** 최근 적용 중 실패·부분 적용·미확인. */
  failed?: number;
}
const steps: readonly {id: ChangeStep; label: string; route?: string; count: keyof ChangeFlowCounts; hint: string}[] = [
  {id: 'save', label: '변경 후보 저장', count: 'save', hint: '각 설정 메뉴에서 저장합니다. 저장만으로는 운영에 반영되지 않습니다.'},
  {id: 'approve', label: '승인', route: 'approvals', count: 'approve', hint: '승인 관리에서 승인·반려합니다. 승인 생략 메뉴는 이 단계를 건너뜁니다.'},
  {id: 'apply', label: '설정 적용', route: 'sync-management', count: 'apply', hint: '설정 적용 관리 [적용 대기]에서 인스턴스에 적용합니다(재시작 없음).'},
  {id: 'result', label: '적용 결과', route: 'deployment-history', count: 'failed', hint: '[적용 이력]에서 인스턴스별 결과를 보고 실패한 인스턴스만 재적용합니다.'}
];

/**
 * 변경 처리 흐름 띠(승인·적용 관리 화면 상단 공통). 현재 단계를 강조하고, 권한이 있는 단계는 눌러 이동한다.
 * 저장 즉시 반영되는 업무(파일 로그 레벨·서비스 통제·계정·권한)는 이 흐름을 거치지 않음을 한 줄로 알린다.
 */
export function ChangeFlow(props: {
  current: ChangeStep;
  counts?: ChangeFlowCounts | null;
  /** 이동 가능 여부(권한). 없으면 이동 버튼 대신 이름만 보인다. */
  canGo?: (route: string) => boolean;
  go?: (route: string) => void;
}) {
  return (
    <nav className="change-flow" aria-label="변경 처리 흐름">
      <ol>
        {steps.map((s, i) => {
          const n = props.counts?.[s.count];
          const body = (
            <>
              <span className="step-no" aria-hidden="true">{i + 1}</span>
              {s.label}
              {n !== undefined && n > 0 && (
                <b className={'step-count' + (s.id === 'result' ? ' danger' : '')} aria-label={s.id === 'result' ? `실패 ${n}건` : `${n}건 대기`}>
                  {s.id === 'result' ? `실패 ${n}` : n}
                </b>
              )}
            </>
          );
          const active = s.id === props.current;
          const movable = !active && s.route && props.go && (props.canGo?.(s.route) ?? true);
          return (
            <li key={s.id} className={active ? 'current' : ''} aria-current={active ? 'step' : undefined} title={s.hint}>
              {movable ? (
                <button type="button" onClick={() => props.go!(s.route!)}>
                  {body}
                </button>
              ) : (
                <span>{body}</span>
              )}
            </li>
          );
        })}
      </ol>
      <small className="muted">파일 로그 레벨·서비스 통제·계정·권한은 저장 즉시 반영되어 이 흐름을 거치지 않습니다.</small>
    </nav>
  );
}
