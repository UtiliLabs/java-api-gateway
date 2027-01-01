

/** 관측 시각을 대시보드 모든 영역에 같은 시간대로 표시한다. */
export const time = (s: string) =>
  new Date(s).toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Seoul'
  });
