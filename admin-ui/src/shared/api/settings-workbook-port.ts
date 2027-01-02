/**
 * 설정 전체 엑셀(02 UI-48 · 04 U83) 포트. 목록 [엑셀 다운로드](보이는 열·조회용, 올릴 수 없음)와 구분되는
 * '상세 설정 전체' 양식의 내려받기 → 올리기 → 서버 검증 → 변경 미리보기 → 변경 후보 저장 흐름을 정의한다.
 *
 * 책임 경계
 * - 서버: 양식 생성(META·GUIDE·DATA·1:N 상세 시트), XLSX 해석, 수식·매크로·외부 링크·크기 차단, 화면 등록과 같은 필드 검증,
 *   권한·revision 확인, 원자 저장(전건 저장 또는 전건 미저장), 응답 유실 시 같은 요청 결과 조회. 비밀·민감 원문은 양식에 넣지 않는다.
 * - 화면: 파일 선택, 검증 결과(시트·행·열·원인·해결 방법) 표시, 변경 전후·영향 미리보기, 저장 확인, 결과 상태 안내만 한다.
 *   화면은 파일을 해석하거나 검증·저장 판단을 하지 않는다(백엔드 기능 중복 금지).
 * - 저장은 '변경 후보'다. 승인·동기화 절차는 단건 등록과 같다(엑셀이라서 건너뛰지 않음).
 */
export type WorkbookKind = 'NEW' | 'EDIT';

/** 양식 시트 구성(내려받기 전 안내). 서버가 화면과 같은 필드 정의로 만든다. */
export interface WorkbookSheetInfo {
  readonly name: string;
  readonly title: string;
  /** 무엇을 담는지(예: '통신 설정 1개 = 1행'). */
  readonly purpose: string;
  /** 행을 찾는 키(예: 'Adapter ID + 통신 설정 ID'). */
  readonly key: string;
  /** 안내에 실제 생성되는 행 키·변경 지시·버전 열도 포함한다. */
  readonly columns: number;
  readonly newColumns?: number;
}
export interface WorkbookLayout {
  readonly route: string;
  readonly title: string;
  readonly formVersion: string;
  readonly sheets: readonly WorkbookSheetInfo[];
  /** 양식에 넣지 않는 정보(비밀·실행 상태 등)와 그 이유. */
  readonly excluded: readonly string[];
  /**
   * 설정 전체의 대상이 목록 검색 결과가 아니라 고정 범위일 때 그 이름(예: 로그 설정의 'DB 로그 예외 전체').
   * 없으면 목록 검색 결과 ID가 대상이다.
   */
  readonly editScope?: string;
}
/** 검증 오류 한 건. 행 번호는 엑셀에서 보이는 행 번호다. */
export interface WorkbookIssue {
  readonly sheet: string;
  readonly row: number;
  readonly column: string;
  readonly cause: string;
  readonly fix: string;
}
/** 바뀐 값 하나. 자식 행이면 rowKey가 그 행의 안정 키다. */
export interface WorkbookFieldChange {
  readonly sheet: string;
  readonly rowKey: string;
  readonly column: string;
  readonly before: string;
  readonly after: string;
}
export interface WorkbookChange {
  readonly action: 'CREATE' | 'UPDATE' | 'UNCHANGED';
  readonly id: string;
  readonly name: string;
  readonly fields: readonly WorkbookFieldChange[];
  /** 자식 시트별 추가·수정·삭제 행 수. */
  readonly children: readonly {readonly sheet: string; readonly add: number; readonly update: number; readonly remove: number}[];
  /** 영향(예: '이 통신 설정을 쓰는 거래 TRX-ORD-0001 외 23건'). */
  readonly impact: readonly string[];
}
export interface WorkbookValidation {
  readonly approval?: boolean;
  readonly canApprove?: boolean;
  readonly validationId: string;
  readonly fileName: string;
  readonly kind: WorkbookKind;
  readonly environment: string;
  readonly issues: readonly WorkbookIssue[];
  readonly changes: readonly WorkbookChange[];
  readonly summary: {readonly create: number; readonly update: number; readonly unchanged: number; readonly errorRows: number};
}
export type WorkbookResult =
  | {readonly state: 'SAVED'; readonly approval?: string; readonly deployment?: string; readonly candidateIds: readonly string[]; readonly message: string}
  | {readonly state: 'NO_CHANGE'}
  | {readonly state: 'REJECTED'; readonly reason: 'VALIDATION' | 'CONFLICT' | 'FORBIDDEN' | 'SAVE'; readonly error: string}
  | {readonly state: 'UNKNOWN'};

export interface SettingsWorkbookPort {
  /** false면 버튼을 비활성화하고 사유를 보인다. */
  readonly available: boolean;
  /** 이 메뉴가 설정 전체 양식을 지원하는가(02 표 12의 17종). */
  supports(route: string): boolean;
  /** 수정 양식(설정 전체)을 제공하지 않는 이유(예: 등록 후 수정하지 않는 서비스 통제). 빈 문자열이면 제공한다. */
  editUnavailable(route: string): string;
  layout(route: string): Promise<WorkbookLayout>;
  /**
   * 설정 전체(EDIT: ids의 현재 설정·revision·1:N 전체) 또는 빈 신규 양식(NEW)을 내려받는다.
   * ids는 목록 검색 결과 전체의 식별자다(현재 페이지가 아님). 서버가 권한 범위로 다시 조회한다.
   */
  download(route: string, environment: string, kind: WorkbookKind, ids: readonly string[], query?: import('./list-query').ListQuery): Promise<{fileName: string; count: number}>;
  /** 파일을 올려 검증한다. 유형(NEW/EDIT)·메뉴·환경·양식 버전은 파일 META에서 읽고 서버가 확인한다. 저장하지 않는다. */
  validate(route: string, environment: string, file: File): Promise<WorkbookValidation>;
  /** 오류가 있으면 시트·행·열과 원인·조치 방법을 담은 ERRORS 파일을 내려받는다. */
  downloadIssues(route: string, validationId: string, file?: File | null): Promise<void>;
  /**
   * 같은 검증 ID의 전건을 변경 후보로 원자 저장한다. requestId는 응답 유실 시 결과 조회 키다.
   * reason은 파일 공통 변경 사유(1~500자)로, 모든 후보와 감사 이력에 남는다. 서버가 길이를 다시 검증한다.
   */
  save(route: string, environment: string, validationId: string, requestId: string, reason: string, file?: File | null, immediate?: boolean): Promise<WorkbookResult>;
  /** 응답을 받지 못한 저장 요청의 결과만 조회한다(다시 저장하지 않음). */
  result(route: string, environment: string, requestId: string): Promise<WorkbookResult>;
}

const off = async (): Promise<never> => {
  throw Error('엑셀 서버에 연결되지 않아 사용할 수 없습니다.');
};
export const unavailableSettingsWorkbook: SettingsWorkbookPort = {
  available: false,
  supports: () => false,
  editUnavailable: () => '',
  layout: off,
  download: off,
  validate: off,
  downloadIssues: off,
  save: off,
  result: off
};
