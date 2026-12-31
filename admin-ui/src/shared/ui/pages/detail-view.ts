/**
 * 업무 상세 화면 읽기 모델(모든 메뉴 공통). 목록 열을 반복하지 않고 업무 판단에 필요한 정보를 섹션으로 묶는다.
 * 화면 전용 모델이며 외부 DTO·권한을 확정하지 않는다. 값은 서버가 권한·마스킹을 적용한 뒤 제공한다
 * (비밀·토큰·개인키 원문은 포함하지 않는다).
 */
export type DetailTone = 'good' | 'warning' | 'danger' | 'neutral';
export interface DetailBadge {
  readonly label: string;
  readonly tone?: DetailTone;
}
export interface DetailSection {
  readonly title: string;
  /** 섹션 우측 보조 설명(건수·기준 시각 등). */
  readonly caption?: string;
  readonly fields?: readonly (readonly [string, string])[];
  /**
   * 표. open을 주면 그 열의 값이 링크가 되어 해당 메뉴의 항목 상세를 연다(예: 스케줄 상세의 회차 → 실행 건 상세).
   * 이동 후 권한은 도착 메뉴가 다시 판정한다.
   */
  readonly table?: {
    readonly columns: readonly string[];
    readonly rows: readonly (readonly string[])[];
    readonly open?: {readonly route: string; readonly column: number};
  };
  /** 원문 블록(Header·Body 등). 서버가 마스킹·크기 제한을 적용한 텍스트만 받는다. */
  readonly blocks?: readonly {readonly label: string; readonly content: string; readonly caption?: string}[];
  /** 섹션 강조 색(흐름 구분): in=수신, out=송신, result=결과, alert=원인 분석·조치 안내. */
  readonly accent?: 'in' | 'out' | 'result' | 'alert';
  /**
   * 처리 흐름(단계 사슬). 처리 단계 거래 실행 건의 단계(선행 SQL → 조회 → 송신 → SRC 반영 …)처럼 순서가 의미 있는 상태를
   * 한 줄로 보인다(04 U69). 상태 이름은 표준 상태(성공·실패·진행 중·대기·건너뜀 등)를 쓴다.
   */
  readonly flow?: readonly {readonly label: string; readonly state: string; readonly caption?: string}[];
  /**
   * 달력(월 단위 격자, 여러 달은 가로로 나란히). 영업일 캘린더의 날짜 구분을 보인다(04 U69). days 키는 'YYYY-MM-DD',
   * 값은 날짜 구분 이름(공통 코드 DAY_KIND: 영업일·휴일·주말). 없는 날은 계산 기본값(평일 영업일·토일 주말)이다.
   * notes는 휴일 이름 등, manual은 운영자가 직접 바꾼 날짜(자동 갱신 대상 아님), caption은 달 상태(확정·초안)다.
   */
  readonly months?: readonly {
    readonly month: string;
    readonly caption?: string;
    readonly days: Readonly<Record<string, string>>;
    readonly notes?: Readonly<Record<string, string>>;
    readonly manual?: readonly string[];
  }[];
  /** 섹션 하단 안내(제약·주의). */
  readonly note?: string;
  readonly noteTone?: 'warning' | 'muted';
}
export interface DetailLink {
  readonly label: string;
  /** 이동할 메뉴 route id. 이동 후 권한은 해당 메뉴에서 다시 확인된다. */
  readonly route: string;
  /** 이동한 목록에서 바로 열 항목 ID(예: 거래 상세 → 이 거래·Adapter 상세). 없거나 권한 밖이면 목록에 안내한다. */
  readonly openId?: string;
  /** 이동한 조회 화면에 미리 채울 검색 조건(예: 거래 상세 → 이 거래의 거래 로그). 조건 이름은 목록 열 이름과 같다. */
  readonly conditions?: readonly {readonly label: string; readonly value: string}[];
}
/** 화면 이동 함수. 메뉴만, 또는 메뉴 + 검색 조건 + 바로 열 항목으로 이동한다(앱 셸의 route와 같은 서명). */
export type RouteTo = (
  id: string,
  keepOperation?: boolean,
  conditions?: readonly {readonly label: string; readonly value: string}[],
  openId?: string
) => void;
export interface DetailView {
  readonly title: string;
  readonly subtitle?: string;
  readonly badges?: readonly DetailBadge[];
  /** 상단 핵심 수치(최대 4개). */
  readonly metrics?: readonly (readonly [string, string])[];
  readonly sections: readonly DetailSection[];
  readonly links?: readonly DetailLink[];
}
