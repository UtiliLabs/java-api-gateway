import type {CodeGroupId} from '../../codes/code-book';

/**
 * 업무 상세 화면 읽기 모델(모든 메뉴 공통). 상세 화면은 '제목(이름 · ID) + 섹션 목록' 두 가지로만 이루어진다.
 * 요약 띠·부제·배지·연관 조회 줄처럼 화면마다 달라지는 요소를 두지 않는다(상태·건수도 '기본 정보'의 항목이다).
 * 화면 전용 모델이며 외부 DTO·권한을 확정하지 않는다. 값은 서버가 권한·마스킹을 적용한 뒤 제공한다
 * (비밀·토큰·개인키 원문은 포함하지 않는다).
 */
export type DetailTone = 'good' | 'warning' | 'danger' | 'neutral';
/** 상태 값(색 칩). 색만으로 뜻을 나누지 않도록 상태 이름을 항상 글자로 보인다. */
export interface DetailStatus {
  readonly status: string;
  /** 생략하면 상태 이름으로 정한다(stateTone). */
  readonly tone?: DetailTone;
  /** 값이 속한 공통 코드 그룹. 있으면 운영자가 바꾼 표시 이름으로 보인다. */
  readonly group?: CodeGroupId;
  /** 상태가 아닌 코드 값(행위 등). 색 칩 없이 글자로만 보인다. */
  readonly plain?: boolean;
}
/**
 * 다른 화면을 여는 값(예: '사용 거래 12건' → 그 조건의 거래 목록, 거래 ID → 거래 로그).
 * 등록 ID(ADH-·TRX-·CLI- 등)로 시작하는 문자열은 공통 규칙이 알아서 링크로 바꾸므로 이 형을 쓰지 않는다.
 */
export interface DetailRef {
  readonly text: string;
  /** 이동할 메뉴 route id. 조회 권한이 없으면 글자로만 보이고, 이동한 화면이 권한을 다시 확인한다. */
  readonly route: string;
  /** 이동한 메뉴에서 바로 열 항목 ID. 없거나 권한 밖이면 이동한 화면이 이유를 보인다. */
  readonly openId?: string;
  /** 이동한 조회 화면에 미리 채울 검색 조건. 조건 이름은 목록 열 이름과 같다. */
  readonly conditions?: readonly {readonly label: string; readonly value: string}[];
}
/** 항목 값: 글자, 상태(하나 또는 여럿), 다른 화면을 여는 값. */
export type DetailValue = string | DetailStatus | readonly DetailStatus[] | DetailRef;
export type DetailField = readonly [label: string, value: DetailValue];

/** 전문 한 구간. group은 요청·응답 묶음, route는 방향(예: Client → JAG), start는 요청 줄 또는 상태 줄이다. */
export interface DetailMessage {
  readonly group: '요청' | '응답';
  readonly title: string;
  readonly route: string;
  readonly start: string;
  readonly size: string;
  /** 구간에 붙는 짧은 사실(예: 응답 변환 RSP-ORD-001 · 201 → 200). */
  readonly note?: string;
  readonly header: string;
  readonly body: string;
}

/**
 * 상세 섹션 하나. 내용은 항목 표(fields)·목록 표(table)·원문(blocks)·처리 흐름(flow)·달력(months) 중 필요한 것만 쓴다.
 *
 * 모든 메뉴의 상세 기준:
 * - 순서: 기본 정보(ID·이름·상태 먼저) → 그 메뉴 고유 내용 → 업무 조치 → 등록 및 수정 정보(맨 아래, 04 U95). 변경이 진행 중일 때만 맨 위에 '변경 중인 내용'이 온다.
 * - 그 메뉴에서 관리하는 정보와 조치만 둔다. 승인·적용 이력·실행 현황·거래 로그처럼 다른 메뉴가 맡은 내용은 ID 링크로만 잇고 옮겨 싣지 않는다.
 * - 사용 방법·규칙 설명은 화면 도움말에 둔다. 상세에는 값만 보인다.
 */
export interface DetailSection {
  readonly title: string;
  /** 제목 옆 짧은 보조 설명(건수·기준 시각 등). 사용 방법 설명은 화면 도움말에 둔다. */
  readonly caption?: string;
  readonly fields?: readonly DetailField[];
  /**
   * 목록 표. 등록 ID로 시작하는 칸은 자동으로 링크가 된다. ID 형식이 아닌 값(로그인 ID 등)은 open으로 링크 열을 지정한다.
   * 조건을 함께 넘기는 칸('12건' → 그 조건의 목록)은 DetailRef로 준다. 이동 후 권한은 도착 메뉴가 다시 판정한다.
   */
  readonly table?: {
    readonly columns: readonly string[];
    readonly rows: readonly (readonly DetailValue[])[];
    readonly open?: {readonly route: string; readonly column: number};
    /** 서버가 아는 전체 건수. 상세는 최대 100건만 받는다(04 U95). */
    readonly total?: number;
    /** 전체를 보는 그 메뉴 목록(조건 포함). 행이 100건을 넘거나 total이 더 크면 표 아래 링크로 보인다. */
    readonly all?: DetailRef;
  };
  /** 원문 블록(Header·Body 등). 서버가 마스킹·크기 제한을 적용한 텍스트만 받는다. */
  readonly blocks?: readonly {readonly label: string; readonly content: string; readonly caption?: string}[];
  /**
   * 전문 구간(수신 요청 → 송신 요청 → 원본 응답 → 최종 응답). 요청·응답 두 묶음으로 나누고, 구간마다 제목 줄(방향·시작 줄·크기)
   * 아래에 Header와 Body를 나란히 같은 높이로 보인다. 서버가 마스킹·크기 제한을 적용한 텍스트만 받는다.
   * header에는 시작 줄을 빼고 헤더 줄만 넣는다(복사할 때는 시작 줄을 앞에 붙여 원문 그대로 복사한다).
   */
  readonly messages?: readonly DetailMessage[];
  /** 원인 분석·조치 안내처럼 먼저 읽어야 하는 섹션(제목 글자색으로만 구분한다). */
  readonly alert?: boolean;
  /**
   * 처리 흐름(단계 사슬). 처리 단계 거래 실행 건의 단계(선행 SQL → 조회 → 송신 → SRC 반영 …)처럼 순서가 의미 있는 상태를
   * 한 줄로 보인다(04 U69). 상태 이름은 표준 상태(성공·실패·진행 중·대기·건너뜀 등)를 쓴다.
   */
  readonly flow?: readonly {readonly label: string; readonly state: string; readonly caption?: string}[];
  /**
   * 달력(월 단위 격자, 여러 달은 가로로 나란히). 캘린더의 날짜 구분을 보인다(04 U69). days 키는 'YYYY-MM-DD',
   * 값은 날짜 구분 이름(공통 코드 DAY_KIND: 근무일·휴일·주말). 없는 날은 계산 기본값(평일 근무일·토일 주말)이다.
   * notes는 휴일 이름 등, manual은 운영자가 직접 바꾼 날짜(자동 갱신 대상 아님), caption은 달 상태(확정·초안)다.
   */
  readonly months?: readonly {
    readonly month: string;
    readonly caption?: string;
    readonly days: Readonly<Record<string, string>>;
    readonly notes?: Readonly<Record<string, string>>;
    readonly manual?: readonly string[];
  }[];
  /**
   * 연간 보기(04 U95): 값이 있으면 달력을 연도 단위로 묶어 연도 선택 버튼과 그 해 12개월을 한 번에 보인다. 값은 처음 보일 연도다.
   * 없으면 받은 달을 그대로 나란히 보인다.
   */
  readonly monthsYear?: number;
  /** 연간 보기 도구 줄에서 여는 같은 화면의 조치 ID(연도 생성·엑셀 내려받기·엑셀 올리기, 날짜 누르기=날짜 지정). 권한이 없으면 그 버튼과 날짜 누르기가 나타나지 않는다. */
  readonly monthsActions?: {readonly generate?: string; readonly day?: string; readonly download?: string; readonly upload?: string};
  /**
   * 이 섹션 내용에 딸린 조치 ID(04 U99). 제목 줄 오른쪽 버튼으로 보이고, 같은 조치는 업무 조치 표에 두지 않는다(ActionSpec.content).
   * 예: 전문 로그 → [민감 Header·Body 조회], 다음 실행 → [다음 실행 미리보기]. 권한이 없으면 버튼이 없다.
   */
  readonly actions?: readonly string[];
  /** 섹션 하단 안내(제약·주의). 한 문장으로 쓴다. */
  readonly note?: string;
  readonly noteTone?: 'warning' | 'muted';
}
/** 화면 이동 함수. 메뉴만, 또는 메뉴 + 검색 조건 + 바로 열 항목으로 이동한다(앱 셸의 route와 같은 서명). */
export type RouteTo = (
  id: string,
  conditions?: readonly {readonly label: string; readonly value: string}[],
  openId?: string
) => void;
export interface DetailView {
  /** 화면 머리말 제목 '이름 · ID'. */
  readonly title: string;
  readonly sections: readonly DetailSection[];
}

/** 항목 값을 글자로(변경 비교·검색용). 상태가 여럿이면 가운뎃점으로 잇는다. */
export function valueText(v: DetailValue): string {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map((x: DetailStatus) => x.status).join(' · ');
  return 'status' in v ? v.status : (v as DetailRef).text;
}
