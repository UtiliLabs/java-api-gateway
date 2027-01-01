/**
 * 로그인 배경 그림(장식, 읽기 도구에서 숨김): 왼쪽 여러 SRC에서 들어온 선이 화면 가운데(로그인 카드 = 게이트웨이)로 모였다가
 * 오른쪽 TGT로 흩어진다. 화면 비율이 달라도 가운데가 카드 뒤에 오도록 slice로 채우고, 가장자리는 CSS 마스크로 흐린다.
 */
const sources = [70, 160, 250, 340, 430, 520, 610, 700, 800];
const targets = [120, 230, 340, 450, 560, 670, 780];
const inbound = (y: number) => `M-40 ${y} C 360 ${y}, 520 450, 800 450`;
const outbound = (y: number) => `M800 450 C 1080 450, 1240 ${y}, 1640 ${y}`;
/** SRC에서 게이트웨이를 지나 TGT까지 이어진 한 길(색이 바뀌지 않고 통과함을 보인다). */
const through = (from: number, to: number) => inbound(from) + outbound(to).replace('M800 450', '');
/** [SRC 줄, TGT 줄, 통과 시간(초)]. 여섯 흐름이 서로 다른 길·속도로 지나간다. */
const routes: readonly (readonly [number, number, number])[] = [
  [0, 4, 8.5],
  [2, 1, 7.2],
  [3, 6, 9.1],
  [5, 0, 7.8],
  [6, 3, 8.8],
  [8, 2, 7.5]
];
/** 네 갈래 반짝임(원점 중심, 반지름 11). */
const STAR = 'M0 -11 C 1.3 -3, 3 -1.3, 11 0 C 3 1.3, 1.3 3, 0 11 C -1.3 3, -3 1.3, -11 0 C -3 -1.3, -1.3 -3, 0 -11 Z';
export function FlowArt() {
  return (
    <svg className="login-flow" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <g className="flow-lines">
        {sources.map(y => (
          <path key={'i' + y} d={inbound(y)} />
        ))}
        {targets.map(y => (
          <path key={'o' + y} d={outbound(y)} />
        ))}
      </g>
      {/* 흐름마다 색 하나: 들어온 길과 나가는 길이 같은 색으로 은은히 이어지고, 같은 색 원과 별이 그 길을 따라 지나간다
          (무엇이 어디로 가는지 눈으로 따라감). 시작 시각을 음수로 엇갈려 처음부터 흐르는 중으로 보인다(움직임 줄이기면 길만 남음). */}
      <g className="flow-packets">
        {routes.map(([from, to, dur], i) => {
          const d = through(sources[from], targets[to]);
          const begin = (i * 1.37) % dur;
          const move = (shift: number) => <animateMotion path={d} dur={`${dur}s`} begin={`-${begin + shift}s`} repeatCount="indefinite" />;
          return (
            <g key={from} className={`flow-c${i + 1}`}>
              <path className="lane" d={d} />
              <g className="mark">
                <circle className="halo" r="13" />
                <circle className="dot" r="5.5" />
                {move(0)}
              </g>
              <g className="mark">
                <path className="star" d={STAR} />
                {move(dur / 2)}
              </g>
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/** 제품 심볼: 여러 SRC 세 갈래가 관문 하나를 지나 한 길로 대상(점)에 닿는다. 글자 로고 대신 카드 머리에 작게 둔다. */
export function GateMark() {
  return (
    <span className="login-mark" aria-hidden="true">
      <svg viewBox="0 0 44 44" focusable="false">
        <path d="M8 12.5 C 15 12.5, 15.5 22, 21 22 M8 22 H21 M8 31.5 C 15 31.5, 15.5 22, 21 22" />
        <path d="M26 22 H33" />
        <rect x="20.5" y="14" width="5.5" height="16" rx="2.75" />
        <circle cx="35.5" cy="22" r="2.6" />
      </svg>
    </span>
  );
}
