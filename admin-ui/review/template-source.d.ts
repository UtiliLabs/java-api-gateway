/** 검토 전용 Vite 원문 가져오기. 운영 의존성 그래프에는 포함하지 않는다. */
declare module '*.sql?raw' {
  const source: string;
  export default source;
}
