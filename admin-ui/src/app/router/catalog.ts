import type {SearchField} from '../../shared/ui/search/search-conditions';
/**
 * 관리자 화면 카탈로그(메뉴 표시 이름·경로·기본 목록 열·검색 항목).
 * 검색 항목의 primary(기본 노출, 최대 3개)는 02 표 424 "공통 조회 화면별 기본 조건"을 따르고,
 * 나머지는 02 화면별 "검색 가능 항목" 표에서 현재 목록 열로 확인 가능한 항목을 추가 조건으로 둔다.
 * 선택지는 고정 업무 코드만 지정하며, 데이터 의존 값(ID·담당자·응답 코드 등)은 조회 결과/서버 참조에서 산출한다.
 */
export interface Screen {
  id: string;
  title: string;
  group: string;
  section: string;
  columns: string[];
  editable: boolean;
  filters?: SearchField[];
}
export const screens: Screen[] = [
  {
    id: 'dashboard',
    title: '대시보드',
    group: '대시보드',
    section: '',
    // 'Adapter 서비스 상태' 표: 통신 설정 단위(역할 기준). [Adapter 기준]으로 바꾸면 같은 열에 Adapter별 요약을 보인다(04 U79).
    columns: ['통신 설정', 'Adapter 이름', '역할', '상태', '정상/전체', '오류 건수 (5분)', '상태 설명'],
    editable: false
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
    id: 'auth-policies',
    title: '인증 정책 관리',
    group: '거래 연계 관리',
    section: '인증·보안 관리',
    columns: ['정책 ID', '정책 이름', '유형', '주요 설정', '사용 여부', '적용 상태'],
    editable: false,
    filters: [
      {
        column: 0,
        label: '정책 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: '정책 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 2,
        label: '유형',
        kind: 'select',
        codeGroup: 'AUTH_POLICY_TYPE',
        primary: true
      },
      {
        column: 4,
        label: '사용 여부',
        kind: 'select',
        codeGroup: 'USE_YN'
      },
      {
        column: 5,
        label: '적용 상태',
        kind: 'select',
        codeGroup: 'APPLY_STATE'
      }
    ]
  },
  {
    id: 'keys-certificates',
    title: '키·인증서 관리',
    group: '거래 연계 관리',
    section: '인증·보안 관리',
    columns: ['키 ID', '인증서 이름', '용도', '알고리즘', '만료일', '상태'],
    editable: false,
    filters: [
      {
        column: 0,
        label: '키 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: '인증서 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 5,
        label: '상태',
        kind: 'select',
        codeGroup: 'KEY_STATE',
        primary: true
      },
      {
        column: 2,
        label: '용도',
        kind: 'select',
        codeGroup: 'KEY_USAGE'
      },
      {
        column: 3,
        label: '알고리즘',
        kind: 'select',
        codeGroup: 'KEY_ALGORITHM'
      },
      {
        column: 4,
        label: '만료일',
        kind: 'dateRange'
      }
    ]
  },
  {
    id: 'clients',
    title: 'Client 관리',
    group: '거래 연계 관리',
    section: '인증·보안 관리',
    columns: ['Client ID', 'Client 이름', '시스템', '채널', 'IP', '사용 여부'],
    editable: false,
    filters: [
      {
        column: 0,
        label: 'Client ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: 'Client 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 2,
        label: '시스템',
        kind: 'select',
        codeGroup: 'SYSTEM_CODE'
      },
      {
        column: 3,
        label: '채널',
        kind: 'select',
        codeGroup: 'CHANNEL'
      },
      {
        column: 4,
        label: 'IP',
        kind: 'text'
      },
      {
        column: 5,
        label: '사용 여부',
        kind: 'select',
        codeGroup: 'USE_YN',
        primary: true
      }
    ]
  },
  {
    id: 'scopes',
    title: 'Scope 관리',
    group: '거래 연계 관리',
    section: '인증·보안 관리',
    columns: ['Scope ID', 'Scope 이름', '인증 서버', '사용 거래 수', '사용 여부', '적용 상태'],
    editable: false,
    filters: [
      {
        column: 0,
        label: 'Scope ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: 'Scope 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 4,
        label: '사용 여부',
        kind: 'select',
        codeGroup: 'USE_YN',
        primary: true
      },
      {
        column: 2,
        label: '인증 서버',
        kind: 'reference'
      },
      {
        column: 3,
        label: '사용 거래 수',
        kind: 'numberRange'
      },
      {
        column: 5,
        label: '적용 상태',
        kind: 'select',
        codeGroup: 'APPLY_STATE'
      }
    ]
  },
  {
    id: 'tokens',
    title: '토큰 관리',
    group: '거래 연계 관리',
    section: '인증·보안 관리',
    columns: ['토큰 ID', 'Client ID', '유형', '발급시간', '만료시간', '상태'],
    editable: false,
    filters: [
      {
        column: 1,
        label: 'Client ID',
        kind: 'reference',
        primary: true
      },
      {
        column: 0,
        label: '토큰 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 5,
        label: '상태',
        kind: 'select',
        codeGroup: 'TOKEN_STATE',
        primary: true
      },
      {
        column: 2,
        label: '유형',
        kind: 'select',
        codeGroup: 'TOKEN_TYPE'
      },
      {
        column: 3,
        label: '발급시간',
        kind: 'datetimeRange'
      },
      {
        column: 4,
        label: '만료시간',
        kind: 'datetimeRange'
      }
    ]
  },
  {
    id: 'auth-history',
    title: '인증 이력',
    group: '거래 연계 관리',
    section: '인증·보안 관리',
    columns: ['이력 ID', '발생일시', 'Client ID', '행위', '호출 IP', '결과'],
    editable: false
  },
  {
    id: 'transaction-logs',
    title: '거래 로그 조회',
    group: '거래 로그',
    section: '',
    columns: ['거래 ID', '거래 코드', '거래일자', '요청시간', '응답시간', '처리시간', '최종 코드 / 상태'],
    editable: false
  },
  {
    // 거래 통계(04 U55): 서버 집계 테이블(api_usage_*)만 조회한다. `jag.stats.enabled=false`면 메뉴를 숨긴다.
    // 목록 열은 권한 표·도움말·엑셀 내려받기 열의 기준이며, 화면은 전용 통계 페이지가 그린다.
    id: 'statistics',
    title: '거래 통계',
    group: '거래 통계',
    section: '',
    columns: ['구분', '거래 건수', '성공', '실패', '실패율', '평균 응답(ms)', 'P95(ms)', '최대(ms)'],
    editable: false
  },
  {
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
  },
  {
    id: 'service-controls',
    title: '서비스 통제 관리',
    group: '시스템 관리',
    section: '운영 관리',
    columns: ['통제 ID', '대상', '유형', '시작일시', '종료일시', '상태'],
    editable: false,
    filters: [
      {
        column: 1,
        label: '대상',
        kind: 'text',
        projection: 'idPrefix',
        primary: true
      },
      {
        column: 2,
        label: '유형',
        kind: 'select',
        codeGroup: 'CONTROL_TYPE',
        primary: true
      },
      {
        column: 5,
        label: '상태',
        kind: 'select',
        codeGroup: 'CONTROL_STATE',
        primary: true
      },
      {
        column: 0,
        label: '통제 ID',
        kind: 'text'
      },
      {
        column: 3,
        label: '시작일시',
        kind: 'datetimeRange'
      },
      {
        column: 4,
        label: '종료일시',
        kind: 'datetimeRange'
      }
    ]
  },
  {
    id: 'log-settings',
    title: '로그 설정 관리',
    group: '시스템 관리',
    section: '운영 관리',
    columns: ['정책 ID', '범위', '상세 로그 저장', '보존', '정리 시간', '적용 상태'],
    editable: false,
    filters: [
      {
        column: 1,
        label: '범위',
        kind: 'select',
        codeGroup: 'LOG_SCOPE',
        primary: true
      },
      {
        column: 0,
        label: '정책 ID',
        kind: 'text'
      },
      {
        column: 2,
        label: '상세 로그 저장',
        kind: 'select',
        codeGroup: 'LOG_STORE'
      },
      {
        column: 5,
        label: '적용 상태',
        kind: 'select',
        codeGroup: 'APPLY_STATE'
      }
    ]
  },
  {
    id: 'notifications',
    title: '알림 설정 관리',
    group: '시스템 관리',
    section: '운영 관리',
    columns: ['규칙 ID', '규칙 이름', '이벤트', '수신 그룹', '사용 여부', '적용 상태'],
    editable: false,
    filters: [
      {
        column: 0,
        label: '규칙 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: '규칙 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 4,
        label: '사용 여부',
        kind: 'select',
        codeGroup: 'USE_YN',
        primary: true
      },
      {
        column: 2,
        label: '이벤트',
        kind: 'select',
        codeGroup: 'ALERT_EVENT'
      },
      {
        column: 3,
        label: '수신 그룹',
        kind: 'reference'
      },
      {
        column: 5,
        label: '적용 상태',
        kind: 'select',
        codeGroup: 'APPLY_STATE'
      }
    ]
  },
  {
    id: 'value-extraction',
    title: '값 추출 관리',
    group: '거래 연계 관리',
    section: '거래 정책 관리',
    columns: ['항목 ID', '항목 이름', '방향', '추출 위치 수', '사용 여부'],
    editable: false,
    filters: [
      {
        column: 0,
        label: '항목 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: '항목 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 2,
        label: '방향',
        kind: 'select',
        codeGroup: 'VALUE_DIRECTION',
        primary: true
      },
      {
        column: 4,
        label: '사용 여부',
        kind: 'select',
        codeGroup: 'USE_YN'
      },
      {
        column: 3,
        label: '추출 위치 수',
        kind: 'numberRange'
      }
    ]
  },
  {
    id: 'value-validation',
    title: '값 검증 관리',
    group: '거래 연계 관리',
    section: '거래 정책 관리',
    columns: ['규칙 ID', '규칙 이름', '방향', '검증 상태', '사용 여부'],
    editable: false,
    filters: [
      {
        column: 0,
        label: '규칙 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: '규칙 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 2,
        label: '방향',
        kind: 'select',
        codeGroup: 'VALUE_DIRECTION',
        primary: true
      },
      {
        column: 3,
        label: '검증 상태',
        kind: 'select',
        codeGroup: 'VALIDATION_STATE'
      },
      {
        column: 4,
        label: '사용 여부',
        kind: 'select',
        codeGroup: 'USE_YN'
      }
    ]
  },
  {
    id: 'value-assignment',
    title: '값 설정 관리',
    group: '거래 연계 관리',
    section: '거래 정책 관리',
    columns: ['정책 ID', '정책 이름', '방향', '대상 위치', '규칙 수', '사용 여부', '적용 상태'],
    editable: false,
    filters: [
      {
        column: 0,
        label: '정책 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: '정책 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 2,
        label: '방향',
        kind: 'select',
        codeGroup: 'VALUE_DIRECTION',
        primary: true
      },
      {
        column: 3,
        label: '대상 위치',
        kind: 'select',
        codeGroup: 'ASSIGN_TARGET'
      },
      {
        column: 4,
        label: '규칙 수',
        kind: 'numberRange'
      },
      {
        column: 5,
        label: '사용 여부',
        kind: 'select',
        codeGroup: 'USE_YN'
      },
      {
        column: 6,
        label: '적용 상태',
        kind: 'select',
        codeGroup: 'APPLY_STATE'
      }
    ]
  },
  {
    id: 'response-mapping',
    title: '응답 코드 관리',
    group: '거래 연계 관리',
    section: '거래 정책 관리',
    columns: ['정책 ID', '정책 이름', '원본 코드', '최종 코드', '메시지', '사용 여부'],
    editable: false,
    filters: [
      {
        column: 0,
        label: '정책 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: '정책 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 3,
        label: '최종 코드',
        kind: 'reference',
        match: 'prefix',
        primary: true
      },
      {
        column: 2,
        label: '원본 코드',
        kind: 'reference',
        match: 'prefix'
      },
      {
        column: 5,
        label: '사용 여부',
        kind: 'select',
        codeGroup: 'USE_YN'
      }
    ]
  },
  {
    id: 'traffic-control',
    title: '호출량·부하 관리',
    group: '거래 연계 관리',
    section: '거래 정책 관리',
    columns: ['정책 ID', '정책 이름', '적용 범위', 'TPS 한도', '초과 처리', '사용 여부'],
    editable: false,
    filters: [
      {
        column: 0,
        label: '정책 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: '정책 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 2,
        label: '적용 범위',
        kind: 'reference',
        primary: true
      },
      {
        column: 3,
        label: 'TPS 한도',
        kind: 'numberRange'
      },
      {
        column: 4,
        label: '초과 처리',
        kind: 'select',
        codeGroup: 'OVERFLOW_ACTION'
      },
      {
        column: 5,
        label: '사용 여부',
        kind: 'select',
        codeGroup: 'USE_YN'
      }
    ]
  },
  {
    id: 'communication-policies',
    title: '통신·비동기 관리',
    group: '거래 연계 관리',
    section: '거래 정책 관리',
    columns: ['정책 ID', '정책 이름', '유형', '주요 설정', '사용 여부', '적용 상태'],
    editable: false,
    filters: [
      {
        column: 0,
        label: '정책 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: '정책 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 2,
        label: '유형',
        kind: 'select',
        codeGroup: 'COMM_POLICY_TYPE',
        primary: true
      },
      {
        column: 4,
        label: '사용 여부',
        kind: 'select',
        codeGroup: 'USE_YN'
      },
      {
        column: 5,
        label: '적용 상태',
        kind: 'select',
        codeGroup: 'APPLY_STATE'
      }
    ]
  },
  {
    id: 'admin-accounts',
    title: '관리자 계정 관리',
    group: '시스템 관리',
    section: '권한 관리',
    columns: ['로그인 ID', '직원명', '권한 그룹', '계정 상태', '최근 로그인'],
    editable: false,
    filters: [
      {
        column: 0,
        label: '로그인 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: '직원명',
        kind: 'text',
        primary: true
      },
      {
        column: 3,
        label: '계정 상태',
        kind: 'select',
        codeGroup: 'ACCOUNT',
        primary: true
      },
      {
        column: 2,
        label: '권한 그룹',
        kind: 'reference'
      }
    ]
  },
  {
    id: 'role-groups',
    title: '권한 그룹 관리',
    group: '시스템 관리',
    section: '권한 관리',
    columns: ['그룹 ID', '그룹 이름', '계정 수', '사용 여부', '적용 상태'],
    editable: false,
    filters: [
      {
        column: 0,
        label: '그룹 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: '그룹 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 3,
        label: '사용 여부',
        kind: 'select',
        codeGroup: 'USE_YN',
        primary: true
      },
      {
        column: 2,
        label: '계정 수',
        kind: 'numberRange'
      },
      {
        column: 4,
        label: '적용 상태',
        kind: 'select',
        codeGroup: 'APPLY_STATE'
      }
    ]
  },
  {
    id: 'admin-audit',
    title: '관리자 작업 이력',
    group: '시스템 관리',
    section: '권한 관리',
    columns: ['감사 ID', '발생일시', '행위자', '행위', '대상 ID', '결과'],
    editable: false
  },
  {
    id: 'menu-management',
    title: '메뉴 관리',
    group: '시스템 관리',
    section: '권한 관리',
    columns: ['메뉴 ID', '메뉴 이름', '유형', '상위 메뉴', '단계', '표시 여부', '사용 대상'],
    editable: false
  },
  {
    id: 'approvals',
    title: '승인 관리',
    group: '시스템 관리',
    section: '승인·적용 관리',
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
  },
  {
    id: 'deployment-history',
    title: '설정 적용 이력',
    group: '시스템 관리',
    section: '승인·적용 관리',
    columns: ['적용 ID', '설정 버전', '요청자', '적용일시', '인스턴스 적용 현황', '상태'],
    editable: false
  },
  {
    // 승인 관리의 [설정 변경 승인] 탭(04 U85): 메뉴별 설정 변경 후보 중 승인 대기를 한곳에서 처리한다.
    id: 'change-approvals',
    title: '설정 변경 승인',
    group: '시스템 관리',
    section: '승인·적용 관리',
    columns: [],
    editable: false
  },
  {
    id: 'sync-management',
    title: '설정 적용 관리',
    group: '시스템 관리',
    section: '승인·적용 관리',
    columns: [],
    editable: false
  },
  {
    id: 'config-transfer',
    title: '설정 이관 관리',
    group: '시스템 관리',
    section: '승인·적용 관리',
    columns: ['패키지 ID', '원본 환경', '대상 환경', '생성일시', '검증 상태'],
    editable: false,
    filters: [
      {
        column: 0,
        label: '패키지 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 2,
        label: '대상 환경',
        kind: 'select',
        codeGroup: 'ENV',
        primary: true
      },
      {
        column: 4,
        label: '검증 상태',
        kind: 'select',
        codeGroup: 'TRANSFER_STATE',
        primary: true
      },
      {
        column: 1,
        label: '원본 환경',
        kind: 'select',
        codeGroup: 'ENV'
      },
      {
        column: 3,
        label: '생성일시',
        kind: 'datetimeRange'
      }
    ]
  },
  {
    id: 'log-settings-file',
    title: '파일 로그',
    group: '시스템 관리',
    section: '운영 관리',
    columns: ['대상 ID', '대상 구분', '설정 레벨', '적용 레벨', '출처', '적용 상태'],
    editable: false,
    filters: [
      {
        column: 1,
        label: '대상 구분',
        kind: 'select',
        codeGroup: 'LOG_TARGET_KIND',
        primary: true
      },
      {
        column: 0,
        label: '대상 ID',
        kind: 'text'
      },
      {
        column: 3,
        label: '적용 레벨',
        kind: 'select',
        codeGroup: 'LOG_LEVEL'
      },
      {
        column: 4,
        label: '출처',
        kind: 'select',
        codeGroup: 'LOG_SOURCE'
      },
      {
        column: 5,
        label: '적용 상태',
        kind: 'select',
        codeGroup: 'APPLY_STATE'
      }
    ]
  },
  {
    id: 'common-codes',
    title: '공통 코드 관리',
    group: '시스템 관리',
    section: '공통 설정 관리',
    columns: ['식별 코드', '그룹', '이름', '표시 내용', '사용 여부', '적용 상태', '참조 수'],
    editable: false
  },
  {
    id: 'common-messages',
    title: '공통 메시지 관리',
    group: '시스템 관리',
    section: '공통 설정 관리',
    columns: ['식별 코드', '그룹', '이름', '표시 내용', '사용 여부', '적용 상태', '참조 수'],
    editable: false
  },
  // 04 U69·U76: 파일·DB·TCP Polling 처리 단계 거래. [거래 등록 관리]의 하위 화면이며 탐색 메뉴에 따로 보이지 않는다.
  // SQL 단계·선점·결과 반영은 쓰는 것만 설정한다.
  {
    id: 'jobs',
    title: '거래 등록 관리',
    group: '거래 연계 관리',
    section: '거래 관리',
    columns: ['거래 코드', '거래 이름', '처리 단계 유형', 'SRC', 'TGT', '실행 계기', '사용 여부', '적용 상태'],
    editable: false,
    filters: [
      {column: 0, label: '거래 코드', kind: 'text', primary: true},
      {column: 1, label: '거래 이름', kind: 'text', primary: true},
      {column: 2, label: '처리 단계 유형', kind: 'select', codeGroup: 'JOB_TYPE', primary: true},
      {column: 3, label: 'SRC', kind: 'text'},
      {column: 4, label: 'TGT', kind: 'text'},
      {column: 5, label: '실행 계기', kind: 'select', codeGroup: 'TRIGGER_TYPE'},
      {column: 6, label: '사용 여부', kind: 'select', codeGroup: 'USE_YN'},
      {column: 7, label: '적용 상태', kind: 'select', codeGroup: 'APPLY_STATE'}
    ]
  },
  // 04 U69: 공통 스케줄러 하나가 처리 단계 거래·거래를 실행 요청한다(실제 실행·중복 방지는 공통 실행 엔진).
  {
    id: 'schedules',
    title: '스케줄 관리',
    group: '거래 연계 관리',
    section: '거래 실행 관리',
    columns: ['스케줄 ID', '스케줄 이름', '대상', '실행 조건', '캘린더', '다음 실행', '사용 여부', '적용 상태'],
    editable: false,
    filters: [
      {column: 0, label: '스케줄 ID', kind: 'text', primary: true},
      {column: 1, label: '스케줄 이름', kind: 'text', primary: true},
      {column: 2, label: '대상', kind: 'text', primary: true},
      {column: 3, label: '실행 조건', kind: 'text'},
      {column: 4, label: '캘린더', kind: 'text'},
      {column: 5, label: '다음 실행', kind: 'datetimeRange'},
      {column: 6, label: '사용 여부', kind: 'select', codeGroup: 'USE_YN'},
      {column: 7, label: '적용 상태', kind: 'select', codeGroup: 'APPLY_STATE'}
    ]
  },
  // 04 U102: 관리자 전용 기준 정보. 연도를 만들거나 올리면 바로 쓰인다(초안·확정·승인 없음). 공통 코드·메시지와 같은 공통 설정 관리에 둔다.
  {
    id: 'calendars',
    title: '캘린더 관리',
    group: '시스템 관리',
    section: '공통 설정 관리',
    columns: ['캘린더 ID', '캘린더 이름', '용도', '등록 연도', '사용 스케줄', '사용 여부', '적용 상태'],
    editable: false,
    filters: [
      {column: 0, label: '캘린더 ID', kind: 'text', primary: true},
      {column: 1, label: '캘린더 이름', kind: 'text', primary: true},
      {column: 2, label: '용도', kind: 'select', codeGroup: 'CALENDAR_PURPOSE', primary: true},
      {column: 3, label: '등록 연도', kind: 'text'},
      {column: 4, label: '사용 스케줄', kind: 'numberRange'},
      {column: 5, label: '사용 여부', kind: 'select', codeGroup: 'USE_YN'},
      {column: 6, label: '적용 상태', kind: 'select', codeGroup: 'APPLY_STATE'}
    ]
  },
  // 04 U69: 스케줄·수동·On-Demand·Polling·선행 거래·재처리 실행 건의 단일 이력(job_run). 조회 기간 상한은 거래 로그와 같은 24시간.
  {
    id: 'executions',
    title: '실행 현황 조회',
    group: '거래 연계 관리',
    section: '거래 실행 관리',
    columns: ['실행 ID', '거래 코드', '거래 이름', '실행 계기', '업무일자', '시작일시', '처리시간', '처리 건수', '실패·미확인 건수', '실행 상태', '실행 인스턴스'],
    editable: false,
    filters: [
      {column: 2, label: '거래 이름', kind: 'text', primary: true},
      {column: 9, label: '실행 상태', kind: 'select', codeGroup: 'RUN_STATE', primary: true},
      // 실행 현황은 이력형 목록이라 거래 로그와 같은 24시간 상한을 쓴다(04 U56, 의견서 UI-18).
      {column: 5, label: '시작일시', kind: 'datetimeRange', primary: true, maxSpanHours: 24},
      {column: 0, label: '실행 ID', kind: 'text', match: 'prefix'},
      {column: 1, label: '거래 코드', kind: 'text'},
      {column: 3, label: '실행 계기', kind: 'select', codeGroup: 'TRIGGER_TYPE'},
      {column: 4, label: '업무일자', kind: 'dateRange'},
      {column: 6, label: '처리시간', kind: 'text'},
      {column: 7, label: '처리 건수', kind: 'numberRange'},
      {column: 8, label: '실패·미확인 건수', kind: 'numberRange'},
      {column: 10, label: '실행 인스턴스', kind: 'text'}
    ]
  }
];
/**
 * 탐색 메뉴. 수신(SRC)·송신(TGT) Adapter는 운영자가 바로 찾도록 각각 메뉴로 노출한다.
 * 파일 로그는 로그 설정 관리 화면의 탭(DB 로그/파일 로그)으로만 진입한다.
 */
/**
 * 메뉴 표시 순서(04 U33). 원칙: ① 매일 보는 화면을 위에(대시보드 → 거래 로그 조회), ② 설정 그룹은 실제 등록 순서
 * (Adapter → 거래 → 거래 정책 → 인증·보안), ③ 거래 정책은 거래 처리 순서(수신 제어 → 값 추출 → 검증 → 설정 → 송신 통신 → 응답 변환),
 * ④ 인증·보안은 참조 순서(키 → 인증 정책 → Scope → Client → 토큰 → 이력), ⑤ 시스템 관리는 사용 빈도(운영 → 승인·적용 → 권한 → 공통 설정),
 * ⑥ 같은 그룹 안에서 이력·조회 화면은 맨 뒤, ⑦ 거래 실행 관리(04 U69·U76)는 거래 관리 다음(스케줄 → 실행 현황 조회 → 캘린더). 처리 단계 거래도 [거래 등록 관리] 한 목록에서 등록한다. 메뉴 이름은 등록·설정 화면 'OO 관리', 기록 화면 'OO 이력/내역', 조회 화면 'OO 조회'로 끝낸다.
 */
/**
 * 메뉴 사용 대상(04 U102). 단일 원천이며 권한 그룹 시작값·승인 판정·메뉴 관리 표시가 이 표를 쓴다.
 * - 업무 메뉴(`userMenus`): 일반 개발자·사용자가 쓰는 메뉴. 거래 등록·거래 값 설정·조회·실행 현황.
 * - 관리 메뉴(나머지): 관리자·운영자가 쓰는 메뉴. 일반 사용자 그룹에는 시작값으로 주지 않아 메뉴 자체가 보이지 않는다.
 * 실제 접근은 [권한 그룹 관리]의 권한 키로 정한다(이 표는 시작값과 승인 규칙의 기준이다).
 */
export const userMenus: ReadonlySet<string> = new Set([
  'dashboard', 'transaction-logs', 'statistics', 'apis', 'api-requests', 'value-extraction', 'value-validation', 'value-assignment', 'response-mapping', 'executions'
]);
/**
 * 승인 대상 메뉴(04 U102): 일반 개발자가 올리는 거래와 거래에 딸린 값 설정. 이 메뉴에서 그 메뉴의 '승인' 권한이 없는 사람이 저장하면
 * 반드시 승인을 신청하고, 승인 권한이 있는 사람(관리자·운영자)은 [저장 후 즉시 승인]으로 바로 승인한다.
 * 그 밖의 관리 메뉴는 승인이 없고 저장하면 바로 반영된다. 처리 단계 거래(jobs)는 거래 등록 관리와 같은 규칙이다.
 */
const approvalMenus: ReadonlySet<string> = new Set(['apis', 'jobs', 'value-extraction', 'value-validation', 'value-assignment', 'response-mapping']);
export const approvalTarget = (route: string): boolean => approvalMenus.has(route.split(':')[0]);
/** 메뉴 사용 대상 이름(메뉴 관리·권한 그룹 화면 표시용). 탭 하위 화면은 상위 메뉴를 따른다. */
export const menuAudience = (id: string): '업무 메뉴' | '관리 메뉴' => (userMenus.has(tabParent[id] ?? id) ? '업무 메뉴' : '관리 메뉴');
const menuOrder = [
  'dashboard',
  'transaction-logs',
  'statistics',
  'adapters',
  'apis',
  'api-requests',
  'schedules',
  'executions',
  'traffic-control',
  'value-extraction',
  'value-validation',
  'value-assignment',
  'communication-policies',
  'response-mapping',
  'keys-certificates',
  'auth-policies',
  'scopes',
  'clients',
  'tokens',
  'auth-history',
  'instances',
  'service-controls',
  'notifications',
  'log-settings',
  'approvals',
  'sync-management',
    'config-transfer',
  'admin-accounts',
  'role-groups',
  'menu-management',
  'admin-audit',
  'common-codes',
  'common-messages',
  'calendars'
];
/**
 * 한 메뉴 화면 안의 탭 묶음(04 U76). 탭 하위 화면(`tabParent`)은 탐색 메뉴·메뉴 관리·권한 표에 따로 나오지 않고
 * 상위 메뉴의 위치·권한을 쓴다. 탭은 켜진 기능 모듈의 화면만 보인다.
 */
export const screenTabs: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  'log-settings': [['log-settings', 'DB 로그'], ['log-settings-file', '파일 로그']],
  'log-settings-file': [['log-settings', 'DB 로그'], ['log-settings-file', '파일 로그']],
  // 04 U85: 승인 관리 [거래 신청 승인 | 설정 변경 승인], 설정 적용 관리 [적용 대기 | 적용 이력].
  approvals: [['approvals', '거래 신청 승인'], ['change-approvals', '설정 변경 승인']],
  'change-approvals': [['approvals', '거래 신청 승인'], ['change-approvals', '설정 변경 승인']],
  'sync-management': [['sync-management', '적용 대기'], ['deployment-history', '적용 이력']],
  'deployment-history': [['sync-management', '적용 대기'], ['deployment-history', '적용 이력']]
};
/**
 * 하위 화면 → 탐색 메뉴에 보이는 상위 메뉴. 파일 로그는 탭, 처리 단계 거래(`jobs`)는 탭 없이 [거래 등록 관리] 한 목록에 함께 보이고
 * 상세·입력만 이 화면을 쓴다(04 U76: 모든 거래는 거래 등록 관리 한 곳에서 등록).
 */
export const tabParent: Readonly<Record<string, string>> = {
  'log-settings-file': 'log-settings',
  jobs: 'apis',
  'change-approvals': 'approvals',
  'deployment-history': 'sync-management'
};
/** 자기 목록을 가진 탭 화면(링크로 바로 열 수 있음). 처리 단계 거래(jobs)처럼 상위 목록에 합쳐진 화면은 제외. */
export const standaloneTabs: ReadonlySet<string> = new Set(['log-settings-file', 'change-approvals', 'deployment-history']);
/** 상위 메뉴와 별도로 권한(조회 등)을 갖는 탭 화면(04 U85: 적용 권한과 이력 조회 권한은 독립). */
export const ownPermissionTabs: ReadonlySet<string> = new Set(['deployment-history']);
/** 메뉴 하나에 속한 화면들(상위 + 탭). 탐색 메뉴는 이 중 하나라도 볼 수 있으면 보이고, 볼 수 있는 첫 탭으로 연다. */
export const tabFamily = (id: string): readonly string[] => (screenTabs[id] ? screenTabs[id].map(([x]) => x) : [id]);
/** 탐색 메뉴에서 이 화면을 대표하는 메뉴 ID. */
export const navOwner = (id: string) => tabParent[id] ?? id;
/**
 * 메뉴 검색 관련어(04 U88 B). 운영자가 떠올리는 다른 말·예전 이름으로도 메뉴를 찾게 한다(예: '동기화' → 설정 적용 관리,
 * '버튼 권한' → 권한 그룹 관리). 화면 이름을 바꾸면 예전 이름을 여기에 남긴다. 표시 이름의 원천은 아니며 검색에만 쓴다.
 * 탭 화면(적용 이력·설정 변경 승인·파일 로그)도 키로 둘 수 있고, 검색 결과에서 그 탭을 바로 연다.
 */
export const menuAliases: Readonly<Record<string, readonly string[]>> = {
  dashboard: ['홈', '모니터링', '현황'],
  'transaction-logs': ['로그', '전문', '추적', 'UID', '오류 조회', '실패 거래'],
  statistics: ['통계', '건수', 'TPS', '처리량'],
  adapters: ['어댑터', '통신 설정', '연결', 'Endpoint', '엔드포인트', '접속 테스트', '재접속', '재구동', 'SRC', 'TGT', '포트'],
  apis: ['API', '거래', '라우팅', '실시간 거래', '배치 거래', '처리 단계', 'Job', '잡'],
  'api-requests': ['신청', '사용 신청'],
  schedules: ['배치 실행', 'cron', '크론', '예약 실행'],
  executions: ['배치 결과', '실행 결과', '배치 재처리'],
  calendars: ['휴일', '근무일'],
  'traffic-control': ['호출량', 'Rate Limit', '부하', '쿼터', '동시 처리'],
  'value-extraction': ['추출'],
  'value-validation': ['검증'],
  'value-assignment': ['헤더 설정', '매핑'],
  'communication-policies': ['타임아웃', '재시도', '비동기', 'Health', 'Circuit'],
  'response-mapping': ['오류 코드', '코드 변환'],
  'keys-certificates': ['키', '인증서', 'TLS', 'mTLS', '만료'],
  'auth-policies': ['인증', 'OAuth', 'JWT', 'IdP'],
  scopes: ['권한 범위'],
  clients: ['클라이언트', '호출자', 'Client ID', '시크릿'],
  tokens: ['토큰 폐기'],
  'auth-history': ['인증 실패', '인증 로그'],
  instances: ['서버', '노드', '재적재', 'Drain', '진단', '로그 파일', '설정 일치', '동기화 상태'],
  'service-controls': ['차단', '점검', '긴급 차단', '서비스 중지'],
  notifications: ['알림', '수신자', '메일', '경보'],
  'log-settings': ['로그 레벨', '마스킹', '로그 보관'],
  'log-settings-file': ['파일 로그'],
  approvals: ['승인', '반려', '결재'],
  'change-approvals': ['설정 승인', '변경 승인'],
  'sync-management': ['동기화', '배포', '반영', '적용', '전체 적용', '순차 적용'],
  'deployment-history': ['배포 이력', '동기화 이력', '롤백', '되돌리기', '재적용', '적용 실패'],
  'config-transfer': ['이관', '내보내기', '가져오기', '마이그레이션'],
  'admin-accounts': ['계정', '사용자', '비밀번호', 'MFA', '잠금'],
  'role-groups': ['권한', '버튼 권한', '메뉴 권한', '역할', 'Role'],
  'menu-management': ['메뉴 순서', '메뉴 숨김'],
  'admin-audit': ['감사', '작업 이력', '변경 이력'],
  'common-codes': ['코드', '선택 값'],
  'common-messages': ['메시지', '문구']
};
/** 하위 화면을 등록 입력으로 바로 여는 경로 표시(예: 거래 등록 관리 → 처리 단계 거래 신규 등록). */
export const OPEN_CREATE = '__create__';
/** 새 등록 화면을 기본값과 함께 연다(04 U89: 거래 등록에서 고른 SRC를 처리 단계 입력으로 넘긴다). */
export const openCreateWith = (preset: Readonly<Record<string, string>>) => OPEN_CREATE + '?' + new URLSearchParams(preset).toString();
/** openId가 새 등록 요청인가. 기본값이 있으면 함께 돌려준다. */
export const createRequest = (openId?: string): {preset?: Record<string, string>} | undefined =>
  openId === OPEN_CREATE ? {} : openId?.startsWith(OPEN_CREATE + '?') ? {preset: Object.fromEntries(new URLSearchParams(openId.slice(OPEN_CREATE.length + 1)))} : undefined;
export const menu = menuOrder.map(id => screens.find(s => s.id === id)!).filter(Boolean);
export const screen = (id: string) => screens.find(s => s.id === id) ?? screens[0];
