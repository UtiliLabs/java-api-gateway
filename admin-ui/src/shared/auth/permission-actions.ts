/** 행위 코드. 버튼은 모두 이 중 하나에 속한다. */
export type PermAction =
  | 'view'
  | 'edit'
  | 'status'
  | 'delete'
  | 'request'
  | 'approve'
  | 'sync'
  | 'operate'
  | 'execute'
  | 'export'
  | 'import'
  | 'sensitive';

/** 행위 이름과 어떤 버튼이 속하는지(권한 그룹 화면 열 머리·도움말·매뉴얼에 그대로 쓴다). */
export const permActions: readonly {readonly id: PermAction; readonly label: string; readonly buttons: string}[] = [
  {id: 'view', label: '조회', buttons: '메뉴 보기 · 목록 · 상세 · 점검·미리보기'},
  {id: 'edit', label: '등록·수정', buttons: '＋ 신규 등록 · 수정 · 복사 등록 · 신청 취소·재신청'},
  {id: 'status', label: '사용 중지', buttons: '사용 중지 · 사용 재개 · 차단'},
  {id: 'delete', label: '삭제', buttons: '삭제 · 폐기'},
  {id: 'request', label: '승인 신청', buttons: '검증 · 승인 신청'},
  {id: 'approve', label: '승인', buttons: '승인 · 반려 — 본인 신청은 시스템 관리자만 승인'},
  {id: 'sync', label: '적용', buttons: '적용 · 재적용 · 롤백'},
  {id: 'operate', label: '운영 조치', buttons: 'Drain·복귀 · 재처리 · 재접속·재구동(통신 설정) · 시험 발송 · 키 교체 · 토큰 폐기 · 잠금 해제 등'},
  // 04 U69: 처리 단계 거래를 실제로 실행·중지·재처리하는 권한은 설정 변경·운영 조치와 분리한다(배치 운영자만 부여).
  {id: 'execute', label: '실행·재처리', buttons: '수동 실행 · 시험 실행 · 지금 실행 · 중지 · 취소 · 재처리(실행 건)'},
  {id: 'export', label: '엑셀 다운로드', buttons: '엑셀 다운로드'},
  {id: 'import', label: '엑셀 업로드', buttons: '엑셀 업로드'},
  {id: 'sensitive', label: '민감 정보', buttons: '원문 Header·Body · 개인정보 보기(사유 입력)'}
];
export const permLabel = (a: PermAction) => permActions.find(x => x.id === a)?.label ?? a;

/** 권한 그룹 화면에는 조립된 메뉴와 행위만 전달한다. 역할별 부여 여부는 서버에 요청한다. */
export interface PermissionMenu {
  readonly id: string;
  readonly group: string;
  readonly section: string;
  readonly title: string;
  readonly actions: readonly PermAction[];
}
