package io.utililabs.jag.shared;

/**
 * 입력 한 칸의 거절 사유다. 화면은 path로 오류 위치를 찾고 여러 행을 다루는 요청은 row로 행을 구분한다.
 * 입력 원문과 비밀을 message에 넣지 않는다.
 *
 * @param path 요청 문서 안의 칸 이름(예: {@code email}, {@code channels[0].port})
 * @param row 여러 건을 한 번에 저장할 때의 행 키. 단건 요청은 null
 * @param message 사용자에게 보여 줄 안내
 */
public record FieldFailure(String path, String row, String message) {}
