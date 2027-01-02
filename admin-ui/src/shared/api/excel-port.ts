/**
 * 목록 엑셀 내려받기 포트(02 UI-48 · 부록 A '내려받기' 행위 · REQUIREMENTS §5 직접 내려받기).
 * 서버가 현재 검색 조건과 권한 범위로 행을 다시 조회해 파일을 만든다. 화면이 보낸 행 값을 그대로 파일로 쓰지 않으며,
 * 화면은 검색 조건과 열 이름, 필요한 사유만 넘긴다. 비밀·보호 원문은 파일에 넣지 않는다.
 * 올리기(업로드)는 메뉴별 양식 검증 흐름(설정 엑셀 검토)에서만 받으며 시스템 생성 기록 메뉴는 서버가 거부한다.
 */
export interface ExcelExportResult {
  readonly fileName: string;
  readonly count: number;
}
export interface ExcelPort {
  /** false면 버튼을 비활성화하고 사유를 보여 준다. */
  readonly available: boolean;
  /** 일반 목록용 내보내기 API가 연결된 메뉴인지 확인한다. */
  supports?(screen: string): boolean;
  /**
   * @param columns 목록이 보이는 열 그대로의 파일 열(감사·저장 시각 열 포함). 서버는 이 열 이름으로 같은 표시 규칙을 적용한다.
   * @param ids 검색 결과 전체의 식별자(현재 페이지가 아니라 조회 결과 전체). 파일 행 집합 = 목록 행 집합.
   * @param projected 검토 대역 전용: 화면이 본 표시 행. 실제 서버는 필수 기간을 포함한 검색 조건으로 다시 조회한다.
   */
  exportList(
    screen: string,
    columns: readonly string[],
    ids: readonly string[],
    reason: string,
    projected?: readonly (readonly string[])[],
    query?: import('./list-query').ListQuery,
    signal?: AbortSignal
  ): Promise<ExcelExportResult>;
}
export const unavailableExcel: ExcelPort = {
  available: false,
  async exportList() {
    throw new Error('엑셀 내려받기 API가 아직 연결되지 않았습니다.');
  }
};
/** 비활성 사유(버튼 title·안내 문구 공통). */
export const excelUnavailableReason = '엑셀 서버에 연결되지 않아 사용할 수 없습니다.';
