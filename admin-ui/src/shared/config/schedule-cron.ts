/** Spring CronExpression 이름 값(요일·월)을 숫자로 바꾼다. 요일 0·7 = 일요일. */
const cronNames: Record<string, number> = {SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6, JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12};
const cronNum = (x: string) => (x.toUpperCase() in cronNames ? cronNames[x.toUpperCase()] : Number(x));
/** 6필드 Cron(초 분 시 일 월 요일, Spring CronExpression) 한 필드 판정. `*`·`?`, 목록, 범위, 이름(MON·JAN), `*\/n` 지원. */
export function cronField(f: string, v: number, weekday = false, minimum = 0): boolean {
  return f.split(',').some(part => {
    const [range, step] = part.split('/');
    const s = step ? Number(step) : 1;
    let lo: number, hi: number;
    if (range === '*' || range === '?') [lo, hi] = [minimum, 59];
    else if (range.includes('-')) [lo, hi] = range.split('-').map(cronNum) as [number, number];
    else [lo, hi] = [cronNum(range), step ? 59 : cronNum(range)];
    const hit = (x: number) => x >= lo && x <= hi && (x - lo) % s === 0;
    return hit(v) || (weekday && v === 0 && hit(7));
  });
}
/**
 * Cron 식 검사(의견서 UI-06): 엔진과 같은 Spring CronExpression 6필드(초 분 시 일 월 요일)만 허용하고 최소 간격 10초를 지킨다.
 * 5필드(분 시 일 월 요일)를 입력하면 초 0으로 보정한 식을 안내한다(몰래 바꾸지 않음). 서버가 같은 규칙으로 다시 검증한다.
 */
const cronToken = /^(\*|\?|[0-9A-Za-z]+(-[0-9A-Za-z]+)?)(\/\d+)?(,(\*|[0-9A-Za-z]+(-[0-9A-Za-z]+)?)(\/\d+)?)*$/;
export function cronProblem(cron = ''): string {
  const p = cron.trim().split(/\s+/).filter(Boolean);
  if (p.length === 5) return `초를 포함한 6필드(초 분 시 일 월 요일)로 입력하세요. 초 0으로 보정하면 '0 ${p.join(' ')}'입니다.`;
  if (p.length !== 6 || !p.every(x => cronToken.test(x))) return '초 분 시 일 월 요일 6개 항목을 씁니다(예: 0 0 2 * * MON-FRI = 평일 02:00:00).';
  const bounds = [[0, 59], [0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];
  for (const [index, field] of p.entries()) {
    const [min, max] = bounds[index];
    for (const item of field.split(',')) {
      const [range, step] = item.split('/');
      if (step !== undefined && (!Number.isSafeInteger(Number(step)) || Number(step) < 1)) return 'Cron 간격은 양의 정수입니다.';
      if (range === '*') continue;
      if (range === '?' && (index === 3 || index === 5) && field === '?') continue;
      const names = range.split('-');
      const allowed = index === 4 ? /^(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)$/i :
        index === 5 ? /^(SUN|MON|TUE|WED|THU|FRI|SAT)$/i : null;
      const values = names.map(cronNum);
      if (names.some(name => !/^\d+$/.test(name) && !allowed?.test(name)) ||
          values.some(value => value < min || value > max) || (values.length === 2 && values[0] > values[1]))
        return 'Cron의 초·분·시·일·월·요일 값과 범위를 확인하세요.';
    }
  }
  // 목록·범위·간격을 섞은 경우와 다음 분으로 넘어가는 경계도 같은 규칙으로 검사한다.
  const seconds = Array.from({length: 60}, (_, i) => i).filter(i => cronField(p[0], i));
  const tooFast = seconds.some((v, i) => (i ? v - seconds[i - 1] : 60 - seconds[seconds.length - 1] + v) < 10);
  return tooFast ? '실행 간격은 최소 10초입니다. 초 항목을 0 또는 */10 이상으로 쓰세요.' : '';
}
