/**
 * 목록 엑셀 내려받기 포트(02 UI-48 · 부록 A '내려받기' 행위 · REQUIREMENTS §5 직접 내려받기).
 * 서버가 현재 검색 조건과 권한 범위로 행을 다시 조회해 파일을 만든다. 화면이 보낸 행 값을 그대로 파일로 쓰지 않으며,
 * 화면은 조회 결과의 식별자와 사유만 넘긴다. 비밀·보호 원문은 파일에 넣지 않는다.
 * 올리기(업로드)는 메뉴별 양식 검증 흐름(설정 엑셀 검토)에서만 받으며 시스템 생성 기록 메뉴는 서버가 거부한다.
 */
export interface ExcelExportResult {
  readonly fileName: string;
  readonly count: number;
}
export interface ExcelPort {
  /** false면 버튼을 비활성화하고 사유를 보여 준다. */
  readonly available: boolean;
  exportList(screen: string, columns: readonly string[], ids: readonly string[], reason: string): Promise<ExcelExportResult>;
}
export const unavailableExcel: ExcelPort = {
  available: false,
  async exportList() {
    throw new Error('엑셀 내려받기 API가 아직 연결되지 않았습니다.');
  }
};
/** 비활성 사유(버튼 title·안내 문구 공통). */
export const excelUnavailableReason = '엑셀 서버에 연결되지 않아 사용할 수 없습니다.';
