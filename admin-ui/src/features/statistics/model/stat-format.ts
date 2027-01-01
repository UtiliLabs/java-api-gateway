

/** 통계 건수 표시 형식이다. */
export const n = (v: number) => v.toLocaleString('ko-KR');
/** 통계 응답 시간 단위를 값에 맞게 표시한다. */
export const ms = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(2)}초` : `${v}ms`);
