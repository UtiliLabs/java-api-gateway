/**
 * 저장된 변경을 운영 버전으로 바꾸고 인스턴스마다 실제로 적용됐는지 확인한다.
 * 모든 대상이 준비에 성공한 뒤에만 운영 버전을 바꾸며, 저장·적용·확인을 서로 다른 상태로 남긴다.
 */
package io.utililabs.jag.configuration.deployment;
