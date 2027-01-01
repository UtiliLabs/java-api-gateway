import type {Screen} from '../../../../shared/config/screen-contract';

/** 거래 등록 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const apisScreen: Screen = {
  id: 'apis',
  title: '거래 등록 관리',
  group: '거래 연계 관리',
  section: '거래 관리',
  // 목록만으로 '어디서 받아 어디로 보내는지'가 보이게 SRC → SRC Endpoint → TGT → TGT Endpoint 순서로 기본 표시한다(04 U80).
  // Endpoint는 프로토콜 공통 표기(SRC: HTTP Method+URI · TCP 전문 코드 · 토픽 · 큐 / TGT: 상대 경로 · 대상 서버 · 토픽 · Exchange).
  columns: ['거래 코드', '거래 이름', 'SRC', 'SRC Endpoint', 'TGT', 'TGT Endpoint', '응답 제한 시간'],
  editable: true,
  filters: [
    {
      column: 0,
      label: '거래 코드',
      kind: 'text',
      primary: true
    },
    {
      column: 1,
      label: '거래 이름',
      kind: 'text',
      primary: true
    },
    {
      column: 2,
      label: 'SRC',
      kind: 'reference',
      projection: 'idList',
      primary: true
    },
    {
      column: 4,
      label: 'TGT',
      kind: 'reference'
    },
    {
      column: 3,
      label: 'SRC Endpoint',
      kind: 'text'
    },
    {
      column: 5,
      label: 'TGT Endpoint',
      kind: 'text'
    }
  ]
};
