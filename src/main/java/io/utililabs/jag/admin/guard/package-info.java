/**
 * 관리 요청의 실행 경계. 세션·권한 재판정, 트랜잭션, 동시 실행 상한, 중복 요청 판정과 거절 감사를 한 번에 적용한다.
 * 업무 규칙과 HTTP 응답 형식은 다루지 않는다.
 */
package io.utililabs.jag.admin.guard;
