/**
 * 제품 용도 표시(JAG(GateWay), JAG(MCI) 등) 계약.
 *
 * 원천 우선순위
 * 1. 서버 실행 설정: application.yml `jag.instance.purpose` 또는 환경 변수 `JAG_INSTANCE_PURPOSE`.
 *    서버가 인증 전 공개 가능한 표시 정보로만 전달하며 UiPort.purpose로 주입된다.
 * 2. 빌드 설정: `VITE_JAG_PURPOSE` (서버 연결 전 단독 실행·검토 화면용).
 * 3. 기본값: `GateWay`.
 *
 * 표시 전용 값이며 권한·라우팅·프로토콜 판단에 사용하지 않는다. 외부 문자열이므로 허용 문자와
 * 길이를 제한하고, 위반 값은 기본값으로 대체해 화면에 임의 문자열이 노출되지 않게 한다.
 */
export const DEFAULT_PURPOSE = 'GateWay';
const SAFE_PURPOSE = /^[A-Za-z0-9가-힣][A-Za-z0-9가-힣 _.-]{0,19}$/;

/** 원천 값을 정규화한다. 빈 값·허용 외 문자·20자 초과는 기본값으로 대체한다. */
export function normalizePurpose(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim();
  return SAFE_PURPOSE.test(trimmed) ? trimmed : DEFAULT_PURPOSE;
}

/** 우선순위에 따라 실효 용도를 결정한다. */
export function resolvePurpose(runtime?: string | null): string {
  if (runtime && runtime.trim()) return normalizePurpose(runtime);
  return normalizePurpose(import.meta.env.VITE_JAG_PURPOSE as string | undefined);
}

/** 화면 표기 제품명. 예: JAG(GateWay), JAG(MCI). */
export function productName(purpose: string): string {
  return `JAG(${normalizePurpose(purpose)})`;
}
