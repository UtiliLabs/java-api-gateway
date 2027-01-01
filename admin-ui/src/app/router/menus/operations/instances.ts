import type {Screen} from '../../../../shared/config/screen-contract';

/** 인스턴스 관리의 열·검색 조건·편집 가능 여부를 정의한다. */
export const instancesScreen: Screen = {
  id: 'instances',
  title: '인스턴스 관리',
  group: '시스템 관리',
  section: '운영 관리',
  // 실행 역할(U29): 게이트웨이·관리 겸용 / 게이트웨이 전용 / 관리 전용. 관리 전용은 업무 거래·설정 적재 대상이 아니다.
  // 운영 모드(개발·테스트·운영)는 배포 설정으로 고정되고 화면에서 바꾸지 않는다. 운영 모드는 가상 응답 강제 차단(가상 응답 계약).
  columns: ['인스턴스 ID', '서버 주소', '운영 상태', '설정 버전', '설정 일치', '로그 레벨', '실행 역할', '운영 모드', '가상 응답'],
  editable: false,
  filters: [
    {
      column: 0,
      label: '인스턴스 ID',
      kind: 'reference',
      primary: true
    },
    {
      column: 4,
      label: '설정 일치',
      kind: 'select',
      codeGroup: 'NODE_MATCH',
      primary: true
    },
    {
      column: 2,
      label: '운영 상태',
      kind: 'select',
      codeGroup: 'NODE_STATE'
    },
    {
      column: 1,
      label: '서버 주소',
      kind: 'text'
    },
    {
      column: 3,
      label: '설정 버전',
      kind: 'text'
    },
    {
      column: 5,
      label: '로그 레벨',
      kind: 'select',
      codeGroup: 'LOG_LEVEL'
    },
    {
      column: 6,
      label: '실행 역할',
      kind: 'select',
      codeGroup: 'NODE_ROLE'
    },
    {
      column: 7,
      label: '운영 모드',
      kind: 'select',
      codeGroup: 'ENV'
    },
    {
      column: 8,
      label: '가상 응답',
      kind: 'select',
      codeGroup: 'NODE_VIRTUAL'
    }
  ]
};
