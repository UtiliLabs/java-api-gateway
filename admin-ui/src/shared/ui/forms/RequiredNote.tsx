/**
 * 필수 입력 표시 규칙(모든 등록·수정·조치 양식 공통, 04 §16.8 U34).
 * - 필수 입력 칸은 입력 요소에 aria-required="true"를 준다. 그러면 공통 CSS가 이름 앞에 빨간 * 를 붙이고,
 *   화면 낭독기는 "필수"로 읽는다. 화면별로 * 문자를 직접 쓰지 않는다(이중 표시·누락 방지).
 * - 양식 맨 위에는 이 안내 한 줄을 둔다.
 * 필수 여부의 최종 검증은 저장 시 모델·서버가 다시 한다(표시만으로 검증을 대신하지 않음).
 */
export function RequiredNote({text}: {text?: string}) {
  return (
    <p className="required-note">
      <span className="required" aria-hidden="true">
        *
      </span>{' '}
      표시는 필수 입력 항목입니다.{text ? ' ' + text : ''}
    </p>
  );
}
