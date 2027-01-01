import type {Screen} from '../../../../shared/config/screen-contract';

/** Adapter 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const adaptersScreen: Screen = {
  id: 'adapters',
  title: 'Adapter 관리',
  group: '거래 연계 관리',
  // 04 U79: SRC·TGT 구분 없는 통합 Adapter 한 목록. 거래 연계 관리 바로 아래 메뉴(하위 묶음·탭 없음).
  section: '',
  // 목록은 식별·통신 설정 요약·운영 상태만. 설정별 연결 위치·대상 서버·인스턴스별 상태는 상세에서 본다.
  // '통신 설정 ID'는 통신 설정 ID만 보이고(여러 개면 '외 n개') 설정명은 마우스를 올리면 보인다(04 U80·U83).
  // 연결 주소·대상 서버는 목록에 두지 않고 상세에서 본다. 같은 이름의 검색 조건은 통신 설정 ID·설정명·연결 주소로 찾는다.
  columns: ['Adapter ID', 'Adapter 이름', '통신 설정', '운영 상태', '통신 설정 ID'],
  editable: true,
  filters: [
    {
      column: 0,
      label: 'Adapter ID',
      kind: 'text',
      primary: true
    },
    {
      column: 1,
      label: 'Adapter 이름',
      kind: 'text',
      primary: true
    },
    {
      // 지원 기능 검색: 'Server 2 · Client 1'에서 기능 이름만 비교한다.
      column: 2,
      label: '통신 설정',
      kind: 'select',
      codeGroup: 'CHANNEL_FUNCTION',
      projection: 'countList',
      primary: true
    },
    {
      column: 3,
      label: '운영 상태',
      kind: 'select',
      codeGroup: 'ADAPTER_HEALTH'
    },
    {
      column: 4,
      label: '통신 설정 ID',
      kind: 'text'
    }
  ]
};
