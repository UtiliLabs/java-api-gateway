# 운영 가이드 — 설계 기반 초안

제품이 실제로 구축되면 아래 역할과 확인 흐름에 실 명령·오류코드·화면 캡처·로그 식별자를 추가한다. 승인된 운영 계약은 01·02·03 및 REQUIREMENTS의 D/P 단계가 권위이다.

| 증상 | 우선 확인 | 담당 패키지 | 처리 기준 |
|---|---|---|---|
| 전체 노드 설정 세대 불일치 | 인스턴스 관리, 설정 적용 이력 | configuration, operations | 현재 활성 세대와 후보를 구별; 실패 후보 때문에 정상 운영값을 제거하지 않는다. |
| 특정 업무 API 응답 지연 | 거래 로그, Adapter 상태, 호출량 제어 | gateway, adapter, traffic | 상관 식별자와 실제 오류, 한도/대기/timeout을 구별; 무조건 재송신 금지. |
| 인증 또는 토큰 거절 | 인증 이력, Client·Scope, 키 상태 | oauth, keymaterial, audit | 서버 인가·권위 설정·키 유효기간 확인; 보호 원문 공개 금지. |
| 승인 후 설정이 보이지 않음 | 승인 관리, 적용 이력, 활성 세대 | approval, configuration | 승인 완료와 실제 적용 ACK 분리. |
| 비동기 결과 불명 | 거래 로그 및 작업 상태 | asyncjob, transaction | 결과 불명과 미접수 구별, 원업무 자동 재실행 금지. |
| 로그 누락·조회 불가 | DB/파일 로그 설정과 적용값 | logconfig, transaction, audit | 기록 당시 저장 모드, 보호 저장·spool·필수 감사 분리. |
| 알림 미수신 | 알림 설정, 규칙·채널, 발송 결과 | notification | 중복 억제와 송신 결과 구별, 결과 불명 무조건 재발송 금지. |
| 메뉴/조작 보이지 않음 | 내 계정, 권한 그룹, 메뉴 설정 | admin | 메뉴 표시와 서버 인가 분리, 직접 API 접근을 우회하지 않는다. |

실제 운영 전 D12의 장애·다중 노드·DB 복구·성능·보안 증거 및 운영 절차 승인이 필요하다. 기동/정지/롤백·백업 명령은 아직 미검증으로 제공하지 않는다.

## 설치·업그레이드 운영 경계 (C218)

설치 단계의 check/init/status/upgrade/verify 계약은 [설정 및 배포 참조](../config/configuration.md#자동-초기-설정-및-설치-계약-c218-jag-ops-005)를 따른다. 운영 노드는 스키마를 읽기 전용 검증하고 migration하지 않는다. 설치 실패 또는 DB/키 버전 불일치는 status에서 원인을 확인하고 무조건 재실행/repair/clean하지 않는다. 기존 사용자 설정·계정·운영 세대 보존 및 승인 백업·복구를 우선한다. 시험 프로필은 격리 DB/접근망/키를 사용하며 운영 DB에서 추가/승격하지 않는다. 시험 관리자 비밀번호 변경을 재실행으로 되돌리지 않는다. 실제 명령·오류·로그는 D01/D12에서 확정한다. 메시징 미사용/실패 기동, 정확 지원 조합, 구·신 WAR/schema 호환 및 안전 롤백은 [MSG-11 배포 인수](../config/configuration.md#메시징-공식-클라이언트선택적-기동배포-호환-인수-msg-11--p01p02p11)를 적용한다.

## 설정 변경 및 캐시 운영

[통합 표준 §3](../reference/development-standards.md)을 적용한다. 변경 후보 저장과 실제 적용을 구별하고 설정 적용 이력에서 job ID, 인스턴스에서 desired/applied generation, 마지막 ACK 및 실패 원인을 확인한다. 무조건 재동기화/캐시 전체 삭제로 복구하지 않는다. DB 장애·노드 지연·보안 epoch 불일치 시 기존 HA/readiness/fence 계약에 따라 안전하게 차단한다. 캐시 메모리·hit/miss·eviction·DB SQL·GC·지연 지표를 함께 확인한다. 설정 적용 중 부하가 증가하면 준비 queue·active/candidate/retired heap·loader·DB pool/lock wait를 먼저 확인한다. 미확인 노드는 현재 권위와 ACK를 비교하여 격리/재조회하고, 거래의 참조가 남은 세대 자원이나 권위 기록을 임의 삭제하지 않는다. 정상 거래의 설정 조회 SQL 0회와 권위 작업 수를 별도 계측한다. 세부 수용 기준은 통합 표준 §3.2 S01~12, 실제 운영 지표와 명령은 구현 후 현행화한다.


**r108 용량 보호 및 다중 노드 보완:** [현행 설계 계약](../reference/adapter-capacity-contract.md)의 연결/처리 한도, 실효값, 군·노드 상태/동기화, 안전 차단·종료·복구와 운영 비용 기준을 관련 업무에 적용한다. 화면 보완은 정적 설계 시안이며 실제 검토 React 조작은 미연결.

**DB 부하와 동기화 진단 순서(C234):** [통합 표준 §3.3](../reference/development-standards.md#33-전체-실행-평면-db-최소화-및-기능별-동기화-계약-c234) 적용. (1) 인스턴스에서 노드/세대/실제 ACK와 관측 시각·coverage를 구분한다. (2) DB pool 대기 및 권위·기록/관리·준비 작업별 비용을 확인한다. (3) 과부하 중에는 불필요한 Excel/대량 조회·중복 재동기화를 피하고 기존 안전 차단/격리를 사용한다. (4) 설정 문제는 해당 후보/작업을 재검증하고 실제 노드 ACK로 종료한다. UI 새로고침은 cache 조회로, 원인 제거/권위 복구와 별개다. 실제 진단 필드 및 운영 명령은 승인 P10과 개발 후 현행화한다.


설치·등록 수가 바뀌면 인스턴스 관리의 자동 발견 목록과 예산 검증에서 등록/가동/장애 후 이론 상한을 확인한다. 계획 Drain 전 대상 제외 후 최소 정상 수·실효 용량·미확정 점유 검증, 실제 복귀 후 ACK를 확인한다. 상세: [용량 보호 §5.6](../reference/adapter-capacity-contract.md#56-인스턴스-자동-등록수용량-미리보기장애-운영-c235c237).

### 과부하·복구·파일 로그 (설계 목표)

노드 한 대 장애에도 나머지 적격 노드의 기존 한도와 UNKNOWN 보존을 유지한다. 공유 TGT·노드 편중·시각 이상·DNS·DB pool·디스크 위험은 인스턴스/Adapter 운영 상태와 알림에서 원인 후보를 확인한다. [OP01~16](../reference/adapter-capacity-contract.md#58-운영-보호-및-설정-추천의-추가-상세화-c240). 파일은 노드/Adapter/일자별 고정 경로, 기본 INFO, 레벨 상속과 DB 로그 독립; [FL01~05](../reference/operational-ui-contract.md#파일-로그-분리-및-운영-연계-c241).

**1차 메시징 범위(C255~256):** Apache Kafka·RabbitMQ는 선택적인 외부 업무 연계 대상이다. 사용하지 않을 때 broker 설치/접속/실행 스레드가 필요하지 않다. HTTP/HTTPS·Kafka·RabbitMQ 9개 조합을 지원하는 설계이며 실제 제품 검증은 개발 인수로 진행한다. TCP 업무 중계는 후속이다.

### DB HA 및 외부 broker 운영 경계 (기존 HA/MSG 계약)

PostgreSQL HA는 DBA/외부 인프라의 책임이다. JAG는 단일 writer와 권위 epoch를 확인하고 split-brain 또는 복제 지연에 의해 권위가 불명확한 경우 해당 신규 거래를 차단한다. failover/복원 전 기존 writer·노드의 실행 권한을 격리하고 DB·키·설정의 일관된 백업 기준점을 확인한다. 복원 후 이전 UNKNOWN·멱등·intent/결과·lease·설정 세대/권한을 검증한 뒤 최신 ACK와 readiness를 확인한다. 실제 복원 검증 및 RPO/RTO 수치는 DBA 운영 조건과 승인된 P05/P11/D12 인수에서 확정한다. 원격 대상 효과는 DB restore로 되돌아가지 않으므로 재송신/점유 초기화로 복구하지 않는다. 기존 [공통 실행기](../reference/core-engine-design.md)와 [DB 장애·HA-004 전환 결정표](../reference/development-standards.md)를 적용한다. DB 접속 성공만으로 신규 거래를 재개하지 않는다. 이전 writer 격리·복원 기준점·새 recovery epoch·기존 미확정 작업·노드별 최신 ACK 확인이 모두 필요하며, commit 응답 유실은 동일 요청 결과를 조회한다. DB 기록 부재만으로 원거래가 실행되지 않았다고 판단하지 않는다.

외부 Kafka/RabbitMQ의 retention/TTL/overflow/replication/queue 내구성은 broker 운영자가 관리한다. JAG에서 검증 가능한 설정과 미관측 상태를 구분한다. 장애 시 원천 미완료/대상 UNKNOWN 및 DLQ/DLT의 실제 확인 여부부터 조회하고, 결과 확인·원천 완료 복구·승인된 재처리를 구분한다. 브로커를 사용하지 않는 설치에는 별도 broker가 필요 없다.
