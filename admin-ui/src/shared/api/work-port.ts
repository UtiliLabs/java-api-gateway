/**
 * 상단 알림(종) — 로그인한 관리자가 지금 처리해야 할 일(04 U61).
 *
 * 서버가 요청자 세션과 권한 그룹으로 매번 계산해 돌려준다. 화면은 받은 항목을 보여 주고 해당 상세로 이동만 한다.
 * - 승인 대기: 내가 승인할 수 있는 신청(`api-requests:approve` 권한, 본인 신청은 시스템 관리자 자격일 때만).
 * - 반려됨: 내가 신청했다가 반려된 건(사유 확인 후 수정·재신청).
 * - 적용 확인: 설정 적용 중 일부 인스턴스가 실패했거나 결과가 미확인인 회차(설정 동기화 권한자).
 * 이동한 화면이 다시 권한을 판정하므로 알림 목록은 인가가 아니다. 목록은 조회 전용이며 처리(승인·재적용)는
 * 각 화면의 기존 조치와 서버 2차 검증을 그대로 거친다.
 */
export type WorkKind = 'approve' | 'rejected' | 'apply';

export interface WorkItem {
  /** 항목 고유 키(종류:대상 ID). */
  readonly id: string;
  readonly kind: WorkKind;
  /** 무엇을 해야 하는지 한 줄(예: '주문 조회 · 변경 신청'). */
  readonly title: string;
  /** 판단에 필요한 보조 정보(신청자·대상 ID·실패 사유 요약). */
  readonly detail: string;
  /** 발생 시각 표시값(KST, 'MM-dd HH:mm'). */
  readonly at: string;
  /** 이동할 메뉴 ID. */
  readonly screen: string;
  /** 이동한 메뉴에서 바로 열 상세의 키(목록 첫 열). */
  readonly recordId: string;
}

export interface WorkInbox {
  /** 종류별 최신 순, 서버가 종류마다 최대 20건으로 자른다. */
  readonly items: readonly WorkItem[];
  /** 잘리기 전 전체 건수(배지 숫자). */
  readonly total: number;
  /** 종류별 잘리기 전 건수(묶음 제목 숫자). */
  readonly counts: Readonly<Record<WorkKind, number>>;
  /** 서버 계산 시각(KST 'HH:mm:ss'). */
  readonly checkedAt: string;
}

export interface WorkPort {
  /** 요청자 기준 처리할 일. 세션이 없거나 권한이 없으면 해당 종류를 비운다(오류 아님). */
  list(): Promise<WorkInbox>;
}

/** 종류별 표시 이름·이동 버튼 이름(02 표시 이름과 같게 유지). */
export const workKinds: Readonly<Record<WorkKind, {label: string; action: string}>> = {
  approve: {label: '승인 대기', action: '검토하기'},
  rejected: {label: '반려됨', action: '사유 확인'},
  apply: {label: '적용 확인', action: '결과 확인'}
};

/** 다시 읽는 간격. 가벼운 건수 조회이며 탭이 보이지 않을 때는 건너뛴다. */
export const WORK_POLL_MS = 60_000;
