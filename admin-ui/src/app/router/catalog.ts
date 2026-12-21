import type {ColumnFilter} from '../../shared/ui/tables/RecordsTable';
export interface Screen { id:string; title:string; group:string; section:string; columns:string[]; editable:boolean; listColumns?:string[]; listColumnMap?:readonly number[]; filters?:ColumnFilter[] }
export const screens:Screen[] = [
  {
    "id": "dashboard",
    "title": "대시보드",
    "group": "대시보드",
    "section": "",
    "columns": [
      "Adapter ID",
      "Adapter 이름",
      "구분",
      "상태",
      "정상/전체",
      "오류 건수 (5분)",
      "상태 설명"
    ],
    "editable": false
  },
  {
    "id": "adapters",
    "title": "Adapter 목록",
    "group": "API 연계 관리",
    "section": "Adapter 관리",
    "columns": [
      "SRC ID",
      "Adapter 이름",
      "Bind",
      "노드"
    ],
    "editable": true
  },
  {
    "id": "apis",
    "title": "API 목록",
    "group": "API 연계 관리",
    "section": "API 관리",
    "columns": [
      "API ID",
      "이름",
      "Method / 수신 URI",
      "TGT / 송신 URI",
      "SRC",
      "실효 제한"
    ],
    "editable": true,
    "filters": [
      {
        "column": 0,
        "label": "API ID",
        "kind": "text"
      },
      {
        "column": 1,
        "label": "이름",
        "kind": "text"
      },
      {
        "column": 4,
        "label": "SRC",
        "kind": "text",
        "projection": "idList"
      },
      {
        "column": 3,
        "label": "TGT Adapter ID",
        "kind": "text",
        "match": "exact",
        "projection": "routeTarget"
      }
    ]
  },
  {
    "id": "api-requests",
    "title": "API 신청 내역",
    "group": "API 연계 관리",
    "section": "API 관리",
    "columns": [
      "신청 ID",
      "API ID",
      "API 이름",
      "유형",
      "신청자",
      "신청일시",
      "승인 상태"
    ],
    "editable": false,
    "filters": [
      {
        "column": 1,
        "label": "API ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 2,
        "label": "API 이름",
        "kind": "text"
      },
      {
        "column": 6,
        "label": "승인 상태",
        "kind": "select",
        "options": [
          "승인 대기",
          "승인 완료",
          "반려"
        ]
      }
    ]
  },
  {
    "id": "auth-policies",
    "title": "인증 정책 관리",
    "group": "API 연계 관리",
    "section": "OAuth 관리",
    "columns": [
      "정책 ID",
      "정책 이름",
      "유형",
      "주요 설정",
      "사용",
      "적용"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "정책 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 1,
        "label": "정책 이름",
        "kind": "text"
      },
      {
        "column": 2,
        "label": "정책 유형",
        "kind": "select",
        "options": [
          "인증 서버",
          "토큰 정책"
        ]
      }
    ]
  },
  {
    "id": "keys-certificates",
    "title": "키·인증서 관리",
    "group": "API 연계 관리",
    "section": "OAuth 관리",
    "columns": [
      "키 ID",
      "인증서 이름",
      "용도",
      "알고리즘",
      "만료일",
      "상태"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "키 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 1,
        "label": "이름",
        "kind": "text"
      },
      {
        "column": 5,
        "label": "유효 상태",
        "kind": "select",
        "options": [
          "유효",
          "만료 임박",
          "만료"
        ]
      }
    ]
  },
  {
    "id": "clients",
    "title": "Client 관리",
    "group": "API 연계 관리",
    "section": "OAuth 관리",
    "columns": [
      "Client ID",
      "이름",
      "시스템",
      "채널",
      "IP"
    ],
    "editable": false
  },
  {
    "id": "scopes",
    "title": "Scope 관리",
    "group": "API 연계 관리",
    "section": "OAuth 관리",
    "columns": [
      "Scope ID",
      "Scope 이름",
      "인증 서버",
      "사용 API 수",
      "사용",
      "적용"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "Scope ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 1,
        "label": "Scope 이름",
        "kind": "text"
      },
      {
        "column": 4,
        "label": "사용 여부",
        "kind": "select",
        "options": [
          "사용",
          "미사용"
        ]
      }
    ]
  },
  {
    "id": "tokens",
    "title": "토큰 관리",
    "group": "API 연계 관리",
    "section": "OAuth 관리",
    "columns": [
      "토큰 ID",
      "Client ID",
      "유형",
      "발급시간",
      "만료시간",
      "상태"
    ],
    "editable": false,
    "filters": [
      {
        "column": 1,
        "label": "Client ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 0,
        "label": "토큰 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 5,
        "label": "토큰 상태",
        "kind": "select",
        "options": [
          "유효",
          "만료",
          "폐기"
        ]
      }
    ]
  },
  {
    "id": "auth-history",
    "title": "인증 이력",
    "group": "API 연계 관리",
    "section": "OAuth 관리",
    "columns": [
      "이력 ID",
      "발생일시",
      "Client ID",
      "행위",
      "호출 IP",
      "결과"
    ],
    "editable": false
  },
  {
    "id": "transaction-logs",
    "title": "거래 로그 조회",
    "group": "거래 로그",
    "section": "",
    "columns": [
      "거래 ID",
      "API ID",
      "거래일자",
      "요청시간",
      "응답시간",
      "소요시간",
      "최종 코드 / 상태"
    ],
    "editable": false
  },
  {
    "id": "instances",
    "title": "인스턴스 관리",
    "group": "시스템 관리",
    "section": "운영 관리",
    "columns": [
      "인스턴스 ID",
      "서버 주소",
      "운영 상태",
      "설정 버전",
      "동기화",
      "실효 레벨"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "인스턴스 ID",
        "kind": "select",
        "options": [
          "JAG-01",
          "JAG-02"
        ]
      },
      {
        "column": 1,
        "label": "서버 주소",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 2,
        "label": "운영 상태",
        "kind": "select",
        "options": [
          "정상",
          "주의",
          "장애"
        ]
      },
      {
        "column": 4,
        "label": "동기화",
        "kind": "select",
        "options": [
          "적용 완료"
        ]
      }
    ]
  },
  {
    "id": "service-controls",
    "title": "서비스 통제 관리",
    "group": "시스템 관리",
    "section": "운영 관리",
    "columns": [
      "통제 ID",
      "대상",
      "유형",
      "시작일시",
      "종료일시",
      "상태"
    ],
    "editable": false,
    "filters": [
      {
        "column": 1,
        "label": "대상 ID",
        "kind": "text",
        "match": "exact",
        "projection": "idPrefix"
      },
      {
        "column": 2,
        "label": "통제 유형",
        "kind": "select",
        "options": [
          "일시 제한",
          "점검 제한"
        ]
      },
      {
        "column": 5,
        "label": "통제 상태",
        "kind": "select",
        "options": [
          "종료",
          "예약"
        ]
      }
    ]
  },
  {
    "id": "log-settings",
    "title": "로그 설정",
    "group": "시스템 관리",
    "section": "운영 관리",
    "columns": [
      "정책 ID",
      "범위",
      "저장 방식",
      "보존",
      "정리 시간",
      "적용 상태"
    ],
    "editable": false,
    "filters": [
      {
        "column": 1,
        "label": "대상",
        "kind": "select",
        "options": [
          "환경 공통"
        ]
      }
    ]
  },
  {
    "id": "notifications",
    "title": "알림 설정 관리",
    "group": "시스템 관리",
    "section": "운영 관리",
    "columns": [
      "규칙 ID",
      "규칙 이름",
      "이벤트",
      "수신 그룹",
      "사용",
      "적용 상태"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "규칙 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 1,
        "label": "규칙 이름",
        "kind": "text"
      },
      {
        "column": 4,
        "label": "사용 여부",
        "kind": "select",
        "options": [
          "사용",
          "미사용"
        ]
      }
    ]
  },
  {
    "id": "value-extraction",
    "title": "요청·응답 값 추출",
    "group": "시스템 관리",
    "section": "공통 정책 관리",
    "columns": [
      "항목 ID",
      "항목 이름",
      "방향",
      "추출 위치 수",
      "사용 여부"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "항목 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 1,
        "label": "항목 이름",
        "kind": "text"
      },
      {
        "column": 2,
        "label": "방향",
        "kind": "select",
        "options": [
          "요청",
          "응답"
        ]
      }
    ]
  },
  {
    "id": "value-validation",
    "title": "요청·응답 값 검증",
    "group": "시스템 관리",
    "section": "공통 정책 관리",
    "columns": [
      "규칙 ID",
      "규칙 이름",
      "방향",
      "검증 상태",
      "사용 여부"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "규칙 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 1,
        "label": "규칙 이름",
        "kind": "text"
      },
      {
        "column": 2,
        "label": "방향",
        "kind": "select",
        "options": [
          "요청",
          "응답"
        ]
      }
    ]
  },
  {
    "id": "value-assignment",
    "title": "요청·응답 값 설정",
    "group": "시스템 관리",
    "section": "공통 정책 관리",
    "columns": [
      "정책 ID",
      "정책 이름",
      "방향",
      "대상 위치",
      "규칙 수",
      "사용",
      "적용 상태"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "정책 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 1,
        "label": "정책 이름",
        "kind": "text"
      },
      {
        "column": 2,
        "label": "방향",
        "kind": "select",
        "options": [
          "요청",
          "응답"
        ]
      }
    ]
  },
  {
    "id": "response-mapping",
    "title": "응답 코드·메시지",
    "group": "시스템 관리",
    "section": "공통 정책 관리",
    "columns": [
      "정책 ID",
      "정책 이름",
      "원본 코드",
      "최종 코드",
      "메시지",
      "사용"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "정책 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 1,
        "label": "정책 이름",
        "kind": "text"
      },
      {
        "column": 3,
        "label": "최종 코드",
        "kind": "select",
        "options": [
          "200",
          "504",
          "403"
        ]
      }
    ]
  },
  {
    "id": "traffic-control",
    "title": "호출량·부하 제어",
    "group": "시스템 관리",
    "section": "공통 정책 관리",
    "columns": [
      "정책 ID",
      "정책 이름",
      "적용 범위",
      "TPS 한도",
      "초과 처리",
      "사용"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "정책 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 1,
        "label": "정책 이름",
        "kind": "text"
      },
      {
        "column": 2,
        "label": "적용 범위",
        "kind": "select",
        "options": [
          "시스템",
          "ORD-001",
          "ERP-001",
          "PAY-001",
          "INV-001",
          "CRM-001",
          "SHP-001",
          "PRD-001",
          "BIL-001",
          "NTF-001",
          "DOC-001"
        ]
      }
    ]
  },
  {
    "id": "communication-policies",
    "title": "통신·비동기 정책",
    "group": "시스템 관리",
    "section": "공통 정책 관리",
    "columns": [
      "정책 ID",
      "정책 이름",
      "유형",
      "주요 설정",
      "사용",
      "적용"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "정책 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 1,
        "label": "정책 이름",
        "kind": "text"
      },
      {
        "column": 2,
        "label": "유형",
        "kind": "select",
        "options": [
          "타임아웃",
          "Health",
          "비동기"
        ]
      }
    ]
  },
  {
    "id": "admin-accounts",
    "title": "관리자 계정 관리",
    "group": "시스템 관리",
    "section": "관리자·권한 관리",
    "columns": [
      "로그인 ID",
      "직원명(가상 표본)",
      "권한 그룹",
      "계정 상태",
      "최근 로그인(KST)"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "로그인 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 1,
        "label": "사용자명",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 3,
        "label": "계정 상태",
        "kind": "select",
        "options": [
          "사용",
          "중지",
          "잠금"
        ]
      }
    ]
  },
  {
    "id": "role-groups",
    "title": "권한 그룹 관리",
    "group": "시스템 관리",
    "section": "관리자·권한 관리",
    "columns": [
      "그룹 ID",
      "그룹 이름",
      "계정 수",
      "사용 여부",
      "적용 상태"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "그룹 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 1,
        "label": "그룹 이름",
        "kind": "text"
      },
      {
        "column": 3,
        "label": "사용 여부",
        "kind": "select",
        "options": [
          "사용",
          "미사용"
        ]
      }
    ]
  },
  {
    "id": "admin-audit",
    "title": "관리자 작업 이력",
    "group": "시스템 관리",
    "section": "관리자·권한 관리",
    "columns": [
      "감사 ID",
      "발생일시",
      "행위자",
      "행위",
      "대상 ID",
      "결과"
    ],
    "editable": false
  },
  {
    "id": "menu-management",
    "title": "메뉴 관리",
    "group": "시스템 관리",
    "section": "관리자·권한 관리",
    "columns": [
      "메뉴 ID",
      "메뉴 이름",
      "유형",
      "상위 그룹",
      "순서",
      "표시 여부"
    ],
    "editable": false
  },
  {
    "id": "approvals",
    "title": "승인 관리",
    "group": "시스템 관리",
    "section": "변경 관리",
    "columns": [
      "신청 ID",
      "API ID",
      "API 이름",
      "유형",
      "신청자",
      "신청일시",
      "승인 상태"
    ],
    "editable": false,
    "filters": [
      {
        "column": 1,
        "label": "API ID",
        "kind": "text"
      },
      {
        "column": 4,
        "label": "신청자",
        "kind": "select",
        "options": [
          "dev01",
          "dev02",
          "dev03"
        ]
      },
      {
        "column": 6,
        "label": "승인 상태",
        "kind": "select",
        "options": [
          "승인 완료",
          "승인 대기",
          "반려"
        ]
      }
    ]
  },
  {
    "id": "deployment-history",
    "title": "설정 적용 이력",
    "group": "시스템 관리",
    "section": "변경 관리",
    "columns": [
      "적용 ID",
      "설정 버전",
      "요청자",
      "적용일시",
      "인스턴스 적용 현황",
      "상태"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "적용 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 3,
        "label": "요청자",
        "kind": "text"
      },
      {
        "column": 10,
        "label": "현재 적용 상태",
        "kind": "select"
      }
    ]
  },
  {"id":"sync-management","title":"설정 동기화 관리","group":"시스템 관리","section":"변경 관리","columns":[],"editable":false},
  {
    "id": "config-transfer",
    "title": "설정 이관",
    "group": "시스템 관리",
    "section": "변경 관리",
    "columns": [
      "패키지 ID",
      "원본 환경",
      "대상 환경",
      "생성일시",
      "검증 상태"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "패키지 ID",
        "kind": "text",
        "match": "exact"
      },
      {
        "column": 2,
        "label": "대상 환경",
        "kind": "select",
        "options": [
          "PROD",
          "TEST"
        ]
      },
      {
        "column": 4,
        "label": "검증 상태",
        "kind": "select",
        "options": [
          "검증 실패",
          "검증 대기"
        ]
      }
    ]
  },
  {
    "id": "adapters-tgt",
    "title": "TGT Adapter",
    "group": "API 연계 관리",
    "section": "Adapter 관리",
    "columns": [
      "TGT ID",
      "Adapter 이름",
      "등록 서버 1",
      "등록 서버 2",
      "타임아웃"
    ],
    "listColumns": [
      "TGT ID",
      "Adapter 이름",
      "타임아웃"
    ],
    "listColumnMap": [0, 1, 4],
    "editable": true
  },
  {
    "id": "log-settings-file",
    "title": "파일 로그",
    "group": "시스템 관리",
    "section": "운영 관리",
    "columns": [
      "대상 ID",
      "대상 구분",
      "설정 레벨",
      "실효 레벨",
      "출처",
      "적용 상태"
    ],
    "editable": false,
    "filters": [
      {
        "column": 0,
        "label": "대상 ID",
        "kind": "text"
      },
      {
        "column": 1,
        "label": "대상 구분",
        "kind": "select",
        "options": [
          "환경 공통",
          "인스턴스",
          "Adapter"
        ]
      },
      {
        "column": 3,
        "label": "실효 레벨",
        "kind": "select",
        "options": [
          "TRACE",
          "DEBUG",
          "INFO",
          "WARN",
          "ERROR",
          "OFF"
        ]
      }
    ]
  },
  {
    "id": "common-codes",
    "title": "공통 코드 관리",
    "group": "시스템 관리",
    "section": "공통 설정 관리",
    "columns": [
      "식별 코드",
      "그룹",
      "이름",
      "표시 내용",
      "사용 여부",
      "적용 상태",
      "참조 수"
    ],
    "editable": false
  },
  {
    "id": "common-messages",
    "title": "공통 메시지 관리",
    "group": "시스템 관리",
    "section": "공통 설정 관리",
    "columns": [
      "식별 코드",
      "그룹",
      "이름",
      "표시 내용",
      "사용 여부",
      "적용 상태",
      "참조 수"
    ],
    "editable": false
  }
];
export const menu = screens.filter(s=>s.id!=='adapters-tgt'&&s.id!=='log-settings-file');
export const screen = (id:string) => screens.find(s=>s.id===id) ?? screens[0];
