import type {SearchField} from '../ui/search/search-conditions';
/**
 * 관리자 화면 카탈로그(메뉴 표시 이름·경로·기본 목록 열·검색 항목).
 * 검색 항목의 primary(기본 노출, 최대 3개)는 02 표 424 "공통 조회 화면별 기본 조건"을 따르고,
 * 나머지는 02 화면별 "검색 가능 항목" 표에서 현재 목록 열로 확인 가능한 항목을 추가 조건으로 둔다.
 * 선택지는 고정 업무 코드만 지정하며, 데이터 의존 값(ID·담당자·응답 코드 등)은 서버가 제공하는 정식 참조 목록에서 가져온다.
 */
/** 목록·검색·수정 여부를 한 화면 단위로 선언한다. 라우터와 화면 정의의 순환 참조를 막는다. */
export interface Screen {
  id: string;
  title: string;
  group: string;
  section: string;
  columns: string[];
  editable: boolean;
  filters?: SearchField[];
}
