/** MON/A.01: existing observation engine, never a transaction-log aggregate. Null = not observed. */
// 저장과 표시에 공통으로 쓰는 5초 구간이다. 갱신 주기와 조회 기간은 별도 운영 설정이다.
export const observationSeconds = 5;
export const observationSteps = {5:observationSeconds,10:observationSeconds,30:observationSeconds,60:observationSeconds} as const;
export type WindowMinutes = keyof typeof observationSteps;
export interface Series {
  id: string;
  name: string;
  values: readonly (number | null)[];
}
/** 실시간 후속 조회에서만 보낸다. 세대·범위가 다르면 서버는 전체 창을 반환한다. */
export interface TrendCursor {snapshotId:string; observedAt:string}
export interface DashboardTrend {
  /** 증분이 시작되는 직전 완료 시각이다. 전체 응답에서는 생략한다. */
  after?:string;
  environment: string;
  observedAt: string;
  snapshotId: string;
  expectedNodes: number;
  observedNodes: number;
  window: WindowMinutes;
  points: readonly string[];
  /** 같은 관측창의 수신 요청 수다. 송신 시도·종결 수로 환산하지 않는다. */
  sources: readonly {
    id: string;
    name: string;
    tps: readonly (number | null)[];
    received: readonly (number | null)[];
  }[];
  targets: readonly {
    id: string;
    name: string;
    tps: readonly (number | null)[];
    completed: readonly (number | null)[];
  }[];
  nodes: readonly {
    id: string;
    name: string;
    cpu: readonly (number | null)[];
    memory: readonly (number | null)[];
    heap: readonly (number | null)[];
    disk: readonly (number | null)[];
  }[];
}
export interface DashboardStatus {
  environment: string;
  observedAt: string;
  snapshotId: string;
  total: number;
  observed: number;
  expectedNodes: number;
  observedNodes: number;
  rows: readonly (readonly string[])[];
}
/** 상태 표 보기 기준: 역할(통신 설정 단위) 또는 Adapter 단위(04 U79 §10). */
export type StatusView = 'role' | 'adapter';

/** 로그인 중 방향별로 사용자가 직접 적용한 선택만 유지한다. 빈 배열은 전체 해제, 생략은 운영 설정을 뜻한다. */
export interface DashboardSelection {
  window?: WindowMinutes;
  incoming?: readonly string[];
  selected?: readonly string[];
}

/** KST의 시작·종료 일시다. 실시간 최근 기간과 혼용하지 않는다. */
export interface DashboardRange {start:string; end:string}

/** 조회 구간에 완전히 포함된 5초 표본을 계산한다. 실시간 화면의 조회 기간은 이력 길이에 영향을 주지 않는다. */
export function observationRange(range:DashboardRange, maximum:number, months:number, now = Date.now()) {
  const from = Date.parse(range.start+'+09:00'), to = Date.parse(range.end+'+09:00');
  if (!Number.isFinite(from) || !Number.isFinite(to)) throw Error('시작과 종료 일시를 입력하세요.');
  if (from >= to) throw Error('종료 일시는 시작 일시보다 뒤여야 합니다.');
  if (to > now) throw Error('미래 시각은 조회할 수 없습니다.');
  if (to-from > maximum*60000) throw Error('한 번에 최대 '+(maximum >= 60 ? maximum/60+'시간' : maximum+'분')+'까지 조회할 수 있습니다.');
  // 월말에 같은 날짜가 없으면 해당 월의 말일까지 보관한다. 적재 중지 시에는 기존 자료를 유지한다.
  const anchor = new Date(now+9*3600000);
  const month = anchor.getUTCMonth()-months, year = anchor.getUTCFullYear();
  const day = Math.min(anchor.getUTCDate(),new Date(Date.UTC(year,month+1,0)).getUTCDate());
  const cutoff = Date.UTC(year,month,day,anchor.getUTCHours()-9,anchor.getUTCMinutes(),anchor.getUTCSeconds());
  if (months > 0 && from < cutoff) throw Error('보존 기간 '+months+'개월 안에서 조회하세요.');
  const tick = observationSeconds*1000;
  const start = Math.ceil(from/tick)*tick, end = Math.floor(to/tick)*tick;
  if (end <= start) throw Error('완료된 5초 구간을 하나 이상 포함하세요.');
  return {start,end,count:(end-start)/tick};
}
