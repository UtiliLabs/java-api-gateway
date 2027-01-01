import type {Screen} from '../../../../shared/config/screen-contract';

/** 거래 신청 내역의 열·검색 조건·편집 가능 여부를 정의한다. */
export const apiRequestsScreen: Screen = {
  id: 'api-requests',
  title: '거래 신청 내역',
  group: '거래 연계 관리',
  section: '거래 관리',
  // 신청 판단에 필요한 호출 정보(SRC Endpoint, 들어오는 SRC → 보내는 TGT)를 목록에서 바로 확인한다.
  columns: ['신청 ID', '거래 코드', '거래 이름', 'SRC Endpoint', 'SRC → TGT', '유형', '신청자', '신청일시', '승인 상태'],
  editable: false,
  filters: [
    {
      column: 0,
      label: '신청 ID',
      kind: 'text',
      primary: true
    },
    {
      column: 1,
      label: '거래 코드',
      kind: 'text',
      primary: true
    },
    {
      column: 8,
      label: '승인 상태',
      kind: 'select',
      codeGroup: 'APPROVAL_STATE',
      primary: true
    },
    {
      column: 6,
      label: '신청자',
      kind: 'reference'
    },
    {
      column: 2,
      label: '거래 이름',
      kind: 'text'
    },
    {
      column: 4,
      label: 'SRC → TGT',
      kind: 'text'
    },
    {
      column: 5,
      label: '유형',
      kind: 'select',
      codeGroup: 'REQUEST_TYPE'
    },
    {
      column: 7,
      label: '신청일시',
      kind: 'datetimeRange'
    }
  ]
};
