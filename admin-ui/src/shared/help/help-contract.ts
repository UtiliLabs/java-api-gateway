/**
 * 화면별 도움말 단일 원천(04 U49). 운영 콘솔 상단 [도움말] 패널이 운영자 안내를 맡는다(별도 운영자 매뉴얼 문서는 두지 않는다).
 * 화면 이름·버튼 이름은 02 표시 이름과 같게 쓰고 화면별 별칭을 만들지 않는다. 비밀·내부 주소를 쓰지 않는다.
 *
 * 항목
 * - purpose: 이 화면이 무엇을 하는 곳인지(한두 문장)
 * - features: 주요 버튼·기능과 하는 일
 * - steps: 처음 설정하거나 자주 하는 작업의 순서
 * - before: 이 화면을 쓰기 전에 먼저 해 둘 설정(어느 메뉴에서 무엇을)
 * - after: 여기서 바꾼 뒤 이어서 할 일(어느 메뉴에서 무엇을)
 * - tips: 자주 묻는 점·주의할 점
 */
export interface HelpLink {
  /** 이동할 화면 ID(catalog). */
  readonly route: string;
  /** 그 화면에서 할 일. */
  readonly what: string;
}
export interface ScreenHelp {
  readonly purpose: string;
  readonly features: readonly (readonly [string, string])[];
  readonly steps?: readonly string[];
  readonly before?: readonly HelpLink[];
  readonly after?: readonly HelpLink[];
  readonly tips?: readonly string[];
  /** 등록·수정 화면 입력 항목 설명(명세 기반 화면은 record-specs에서 자동 생성하므로 비워 둔다). */
  readonly form?: readonly (readonly [string, string])[];
  /** 이럴 때 → 이렇게(상황별 사용법). 화면 본문에 두지 않고 [도움말]에서만 보여 준다. */
  readonly cases?: readonly (readonly [string, string])[];
  /** 상세 화면에서 보는 정보와 조치(명세 기반 조치는 자동 생성되며 여기에는 화면 고유 설명만). */
  readonly detail?: readonly (readonly [string, string])[];
}

/** 설정 동기화 대상 메뉴의 공통 반영 안내. */
export const syncAfter: HelpLink = {route: 'sync-management', what: '승인된 변경을 한 건·여러 건·메뉴·전체 단위로 인스턴스에 반영(재시작 없음)'};
export const historyAfter: HelpLink = {route: 'deployment-history', what: '언제·어느 버전으로 인스턴스마다 적용됐는지 확인'};
export const tradeTip = '등록·수정·사용 중지·삭제는 DB에 먼저 저장되고, 승인 후 [적용]해야 실행 중인 인스턴스에 반영됩니다. 승인 권한이 있으면 [저장 후 즉시 승인]으로 한 번에 승인합니다.';
/** 관리 메뉴(04 U102): 승인·적용 단계가 없다. */
export const lifecycleTip = '등록·수정·사용 중지·삭제는 DB에 저장한 뒤 모든 인스턴스에 바로 반영합니다. 승인 단계는 없고, 결과는 [설정 적용 관리 › 적용 이력]에 남습니다.';
export const deleteTip = '삭제는 사용 중지 → 적용 완료 → 참조·처리 중 거래 없음일 때만 가능합니다. 기록은 보존됩니다.';
