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
  readonly table?: {readonly columns: readonly string[]; readonly rows: readonly (readonly string[])[]};
  /** 원문 블록(Header·Body 등). 서버가 마스킹·크기 제한을 적용한 텍스트만 받는다. */
  readonly blocks?: readonly {readonly label: string; readonly content: string; readonly caption?: string}[];
  /** 섹션 강조 색(흐름 구분): in=수신, out=송신, result=결과, alert=원인 분석·조치 안내. */
  readonly accent?: 'in' | 'out' | 'result' | 'alert';
  /** 섹션 하단 안내(제약·주의). */
  readonly note?: string;
  readonly noteTone?: 'warning' | 'muted';
}
export interface DetailLink {
  readonly label: string;
  /** 이동할 메뉴 route id. 이동 후 권한은 해당 메뉴에서 다시 확인된다. */
  readonly route: string;
}
export interface DetailView {
  readonly title: string;
  readonly subtitle?: string;
  readonly badges?: readonly DetailBadge[];
  /** 상단 핵심 수치(최대 4개). */
  readonly metrics?: readonly (readonly [string, string])[];
  readonly sections: readonly DetailSection[];
  readonly links?: readonly DetailLink[];
}
