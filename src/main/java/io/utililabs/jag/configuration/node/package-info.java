/**
 * 이 인스턴스의 등록, 기동 세대, 하트비트와 거래 ID 예약을 맡는다.
 * 같은 인스턴스 ID를 두 프로세스나 두 호스트가 쓰면 거래 ID가 겹치므로 등록 단계에서 막는다.
 */
package io.utililabs.jag.configuration.node;
