/**
 * 화면 브랜드 색(기업 CI) 계약(04 U51).
 *
 * 운영자는 색 두 개만 정한다.
 * - primary: 버튼·링크·선택 표시 등 강조 색(기동 설정 `jag.ui.theme.primary` / 환경 변수 `JAG_UI_THEME_PRIMARY`)
 * - nav: 좌측 메뉴·로그인 화면 배경 색(기동 설정 `jag.ui.theme.nav` / 환경 변수 `JAG_UI_THEME_NAV`)
 * 나머지 옅은 배경·테두리·마우스 올림 색은 theme.css가 color-mix로 계산하므로 따로 정하지 않는다.
 *
 * 원천 우선순위: 서버 실행 설정(UiPort.theme, 인증 전 공개 가능한 표시 정보) → 빌드 설정(VITE_JAG_THEME_PRIMARY·NAV) → 기본값.
 * 표시 전용 값이며 권한·동작 판단에 쓰지 않는다. 외부 문자열이므로 #RRGGBB 형식만 받고, 위반 값은 기본값으로 대체한다.
 * 흰 글자가 읽히도록(명도 대비 4.5:1 이상) 너무 밝은 색은 자동으로 어둡게 보정한다.
 */
export interface UiTheme {
  readonly primary: string;
  readonly nav: string;
}
export const DEFAULT_THEME: UiTheme = {primary: '#2f5fe3', nav: '#0c1a33'};
const HEX = /^#[0-9a-fA-F]{6}$/;

const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
/** WCAG 상대 휘도. */
const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map(c => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** 흰색과의 명도 대비. */
export const contrastWithWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05);
const toHex = (c: number[]) => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

/**
 * 흰 글자 대비가 기준 이상이 되도록 검은색을 조금씩 섞어 어둡게 한다(이미 충분하면 그대로).
 * @param min 필요한 최소 대비(버튼 글자 4.5, 메뉴 배경 7)
 */
export function readableOnWhiteText(hex: string, min: number): string {
  let c = channels(hex);
  for (let i = 0; i < 40 && contrastWithWhite(toHex(c)) < min; i++) c = c.map(v => v * 0.94);
  return toHex(c);
}

/** 한 값을 정규화한다. 형식이 틀리면 기본값을 쓴다. */
const pick = (value: string | null | undefined, fallback: string) => {
  const v = (value ?? '').trim();
  return HEX.test(v) ? v.toLowerCase() : fallback;
};

/** 우선순위에 따라 실효 브랜드 색을 정하고 가독성을 보정한다. */
export function resolveTheme(runtime?: Partial<UiTheme> | null): UiTheme {
  const env = import.meta.env as Record<string, string | undefined>;
  const primary = pick(runtime?.primary || env.VITE_JAG_THEME_PRIMARY, DEFAULT_THEME.primary);
  const nav = pick(runtime?.nav || env.VITE_JAG_THEME_NAV, DEFAULT_THEME.nav);
  // 버튼 흰 글자는 4.5:1, 좌측 메뉴는 흐린 흰 글자도 있어 7:1 이상으로 맞춘다.
  return {primary: readableOnWhiteText(primary, 4.5), nav: readableOnWhiteText(nav, 7)};
}

/** 문서 루트에 브랜드 변수를 적용한다. theme.css의 파생 색이 함께 바뀐다. */
export function applyTheme(theme: UiTheme): UiTheme {
  const root = document.documentElement.style;
  root.setProperty('--brand', theme.primary);
  root.setProperty('--brand-nav', theme.nav);
  return theme;
}

/** Ant Design 컴포넌트 색을 같은 브랜드 색으로 맞춘다(CSS 변수와 antd 토큰이 어긋나지 않게 한 곳에서 만든다). */
export const antdTheme = (theme: UiTheme) => ({
  token: {colorPrimary: theme.primary, colorText: '#17243a', borderRadius: 7, controlHeight: 36, fontFamily: 'var(--font-sans)'}
});
