import {Screen} from '../../../app/router/catalog';
/** 알림 수신 대상은 별도 메뉴가 아닌 동일 업무 내부의 읽기 모델이다. */
export const recipientScreen:Screen = {
  "id": "notification-recipients",
  "title": "알림 설정 관리",
  "group": "시스템 관리",
  "section": "운영 관리",
  "columns": [
    "그룹 ID",
    "그룹 이름",
    "담당자/팀",
    "전달 채널",
    "사용",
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
      "column": 4,
      "label": "사용 여부",
      "kind": "select",
      "options": [
        "사용",
        "미사용"
      ]
    }
  ]
};
