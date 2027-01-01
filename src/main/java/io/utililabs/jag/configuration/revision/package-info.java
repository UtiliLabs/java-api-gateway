/**
 * 설정 객체·불변 버전·참조와 적용 구성(release)의 저장을 맡는다. 호출자의 트랜잭션에서만 쓴다.
 * 내용의 의미 검증은 소유 모듈이, 운영 버전 전환은 {@code deployment}가 맡는다.
 */
package io.utililabs.jag.configuration.revision;
