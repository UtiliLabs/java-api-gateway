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
    columns: ['Adapter ID', 'Adapter 이름', '구분', '상태', '정상/전체', '오류 건수 (5분)', '상태 설명'],
    editable: false
  },
  {
    id: 'adapters',
    title: 'SRC Adapter 관리',
    group: 'API 연계 관리',
    section: 'Adapter 관리',
    // 목록은 식별·수신 위치만. Bind 주소 전체와 실행 인스턴스는 상세에서 확인한다(인스턴스 수 증감에 무관).
    columns: ['SRC ID', 'Adapter 이름', '수신 위치'],
    editable: true,
    filters: [
      {
        column: 0,
        label: 'SRC ID',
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
        column: 2,
        label: '수신 위치',
        kind: 'text'
      }
    ]
  },
  {
    id: 'apis',
    title: 'API 등록 관리',
    group: 'API 연계 관리',
    section: 'API 관리',
    columns: ['API ID', 'API 이름', 'Method / 수신 URI', 'TGT / 송신 URI', 'SRC', '응답 제한 시간'],
    editable: true,
    filters: [
      {
        column: 0,
        label: 'API ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: 'API 이름',
        kind: 'text',
        primary: true
      },
      {
        column: 4,
        label: 'SRC',
        kind: 'reference',
        projection: 'idList',
        primary: true
      },
      {
        column: 3,
        label: 'TGT',
        kind: 'reference',
        projection: 'routeTarget'
      },
      {
        column: 2,
        label: '수신 URI',
        kind: 'text'
      }
    ]
  },
  {
    id: 'api-requests',
    title: 'API 신청 내역',
    group: 'API 연계 관리',
    section: 'API 관리',
    // 신청 판단에 필요한 호출 정보(수신 URI, 들어오는 SRC → 보내는 TGT)를 목록에서 바로 확인한다.
    columns: ['신청 ID', 'API ID', 'API 이름', 'Method / 수신 URI', '연계 경로', '유형', '신청자', '신청일시', '승인 상태'],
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
        label: 'API ID',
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
        label: 'API 이름',
        kind: 'text'
      },
      {
        column: 4,
        label: '연계 경로',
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
    group: 'API 연계 관리',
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
    group: 'API 연계 관리',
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
    group: 'API 연계 관리',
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
    group: 'API 연계 관리',
    section: '인증·보안 관리',
    columns: ['Scope ID', 'Scope 이름', '인증 서버', '사용 API 수', '사용 여부', '적용 상태'],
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
        label: '사용 API 수',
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
    group: 'API 연계 관리',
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
    group: 'API 연계 관리',
    section: '인증·보안 관리',
    columns: ['이력 ID', '발생일시', 'Client ID', '행위', '호출 IP', '결과'],
    editable: false
  },
  {
    id: 'transaction-logs',
    title: '거래 로그 조회',
    group: '거래 로그',
    section: '',
    columns: ['거래 ID', 'API ID', '거래일자', '요청시간', '응답시간', '소요시간', '최종 코드 / 상태'],
    editable: false
  },
  {
    // API 사용 통계(04 U55): 서버 집계 테이블(api_usage_*)만 조회한다. `jag.stats.enabled=false`면 메뉴를 숨긴다.
    // 목록 열은 권한 표·도움말·엑셀 내려받기 열의 기준이며, 화면은 전용 통계 페이지가 그린다.
    id: 'statistics',
    title: 'API 사용 통계',
    group: 'API 사용 통계',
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
    columns: ['정책 ID', '범위', '저장 방식', '보존', '정리 시간', '적용 상태'],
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
        label: '저장 방식',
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
        label: '설정 ID',
        kind: 'text',
        primary: true
      },
      {
        column: 1,
        label: '이름',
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
    group: 'API 연계 관리',
    section: 'API 정책 관리',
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
    group: 'API 연계 관리',
    section: 'API 정책 관리',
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
    group: 'API 연계 관리',
    section: 'API 정책 관리',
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
    group: 'API 연계 관리',
    section: 'API 정책 관리',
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
    group: 'API 연계 관리',
    section: 'API 정책 관리',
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
    group: 'API 연계 관리',
    section: 'API 정책 관리',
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
    columns: ['메뉴 ID', '메뉴 이름', '유형', '상위 메뉴', '단계', '표시 여부'],
    editable: false
  },
  {
    id: 'approvals',
    title: '승인 관리',
    group: '시스템 관리',
    section: '승인·적용 관리',
    // 신청 판단에 필요한 호출 정보(수신 URI, 들어오는 SRC → 보내는 TGT)를 목록에서 바로 확인한다.
    columns: ['신청 ID', 'API ID', 'API 이름', 'Method / 수신 URI', '연계 경로', '유형', '신청자', '신청일시', '승인 상태'],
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
        label: 'API ID',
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
        label: 'API 이름',
        kind: 'text'
      },
      {
        column: 4,
        label: '연계 경로',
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
    id: 'approval-policies',
    title: '승인 정책 관리',
    group: '시스템 관리',
    section: '승인·적용 관리',
    columns: ['메뉴', '개발', '검증', '운영'],
    editable: false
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
    id: 'sync-management',
    title: '설정 동기화 관리',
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
    id: 'adapters-tgt',
    title: 'TGT Adapter 관리',
    group: 'API 연계 관리',
    section: 'Adapter 관리',
    columns: ['TGT ID', 'Adapter 이름', '등록 서버', '타임아웃'],
    editable: true,
    filters: [
      {
        column: 0,
        label: 'TGT ID',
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
        column: 3,
        label: '타임아웃',
        kind: 'text'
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
  }
];
/**
 * 탐색 메뉴. 수신(SRC)·송신(TGT) Adapter는 운영자가 바로 찾도록 각각 메뉴로 노출한다.
 * 파일 로그는 로그 설정 관리 화면의 탭(DB 로그/파일 로그)으로만 진입한다.
 */
/**
 * 메뉴 표시 순서(04 U33). 원칙: ① 매일 보는 화면을 위에(대시보드 → 거래 로그 조회), ② 설정 그룹은 실제 등록 순서
 * (Adapter → API → API 정책 → 인증·보안), ③ API 정책은 거래 처리 순서(수신 제어 → 값 추출 → 검증 → 설정 → 송신 통신 → 응답 변환),
 * ④ 인증·보안은 참조 순서(키 → 인증 정책 → Scope → Client → 토큰 → 이력), ⑤ 시스템 관리는 사용 빈도(운영 → 승인·적용 → 권한 → 공통 설정),
 * ⑥ 같은 그룹 안에서 이력·조회 화면은 맨 뒤. 메뉴 이름은 등록·설정 화면 'OO 관리', 기록 화면 'OO 이력/내역', 조회 화면 'OO 조회'로 끝낸다.
 */
const menuOrder = [
  'dashboard',
  'transaction-logs',
  'statistics',
  'adapters',
  'adapters-tgt',
  'apis',
  'api-requests',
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
  'deployment-history',
  'config-transfer',
  'approval-policies',
  'admin-accounts',
  'role-groups',
  'menu-management',
  'admin-audit',
  'common-codes',
  'common-messages'
];
export const menu = menuOrder.map(id => screens.find(s => s.id === id)!).filter(Boolean);
export const screen = (id: string) => screens.find(s => s.id === id) ?? screens[0];
