/** 행위 코드. 버튼은 모두 이 중 하나에 속한다. */
export type PermAction =
  | 'view'
  | 'edit'
  | 'assign'
  | 'test-real'
  | 'unblock'
  | 'delete-draft'
  | 'recovery'
  | 'grant'
  | 'scope'
  | 'status'
  | 'delete'
  | 'request'
  | 'approve'
  | 'sync'
  | 'resync'
  | 'operate'
  | 'execute'
  | 'export'
  | 'import'
  | 'sensitive';

/** 행위 이름과 어떤 버튼이 속하는지(권한 그룹 화면 열 머리·도움말·매뉴얼에 그대로 쓴다). */
export const permActions: readonly {readonly id: PermAction; readonly label: string; readonly buttons: string}[] = [
  {id: 'view', label: '조회', buttons: '메뉴 보기 · 목록 · 상세 · 점검·미리보기'},
  {id: 'edit', label: '등록·수정', buttons: '＋ 신규 등록 · 수정 · 복사 등록 · 신청 취소·재신청'},
  {id: 'assign', label: '값 설정 연결', buttons: '거래 요청·응답의 값 설정 연결·교체·해제 (해당 정책 조회 필요)'},
  {id: 'test-real', label: '실호출 시험', buttons: '운영 선택이 허용된 경우에만 실제 업무 서버 호출'},
  {id: 'unblock', label: '차단 해제', buttons: '긴급 차단한 Client의 새 접속 허용 · 폐기 토큰 유지'},
  {id: 'delete-draft', label: '초안 삭제', buttons: '본인의 미신청·미사용 초안 삭제'},
  {id: 'recovery', label: '복구 조회', buttons: '상세 기록을 끈 거래의 제한 운영 상태 조회'},
  {id: 'grant', label: '권한 부여', buttons: '메뉴·버튼 권한 부여 및 회수 · 사용자 권한 그룹 배정'},
  {id: 'scope', label: '범위 변경', buttons: '권한이 적용되는 대상 범위 편집'},
  {id: 'status', label: '사용 중지', buttons: '사용 중지 · 사용 재개 · 차단'},
  {id: 'delete', label: '삭제', buttons: '삭제 · 폐기'},
  {id: 'request', label: '승인 신청', buttons: '검증 · 승인 신청'},
  {id: 'approve', label: '승인', buttons: '승인 · 반려 — 해당 메뉴의 승인 권한으로 처리'},
  {id: 'resync', label: '재적재', buttons: '선택한 인스턴스의 현재 운영 설정 다시 읽기'},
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
