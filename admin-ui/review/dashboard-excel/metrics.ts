import type {DashboardTrend,DashboardRange} from '../../src/shared/api/contracts/dashboard';
import {observationSeconds} from '../../src/shared/api/contracts/dashboard';
import {summarize,groupSamples} from '../../src/features/dashboard/model/trend-samples';

type Values = readonly (number|null)[];
export interface Metric {
  name:string;
  unit:string;
  description:string;
  columns:{label:string; values:Values; stats:ReturnType<typeof summarize>}[];
}
export interface Report {
  times:number[];
  range:DashboardRange;
  environment:string;
  step:number;
  metrics:Metric[];
}

/** 모든 숫자는 엑셀의 날짜 일련번호 또는 실제 수치다. 백분율은 화면과 같은 0~100 단위를 쓴다. */
export function reportFor(t:DashboardTrend,range:DashboardRange,step:number):Report {
  const metrics:Metric[] = [];
  function add<T extends {id:string}>(name:string,unit:string,description:string,rows:readonly T[],pick:(r:T)=>Values) {
    metrics.push({name,unit,description,columns:rows.map(r => {
      const values = pick(r);
      return {label:r.id,values,stats:summarize(values)};
    })});
  }
  add('수신 TPS','건/초','수신 요청 수 ÷ 관측 초',t.sources,r=>r.tps);
  add('수신 요청 건수','건/5초','수신 통신 설정이 식별된 요청',t.sources,r=>r.received);
  add('송신 TPS','건/초','재시도를 포함한 송신 시도 수 ÷ 관측 초',t.targets,r=>r.tps);
  add('송신 처리 건수','건/5초','송신 측에서 처리가 끝난 거래',t.targets,r=>r.completed);
  add('CPU','%','인스턴스의 CPU 사용률',t.nodes,r=>r.cpu);
  add('시스템 메모리','%','서버 물리 메모리 사용률',t.nodes,r=>r.memory);
  add('JVM 힙','%','자바 가상 머신의 힙 메모리 사용률',t.nodes,r=>r.heap);
  add('디스크','%','인스턴스 디스크 사용률',t.nodes,r=>r.disk);
  return {range,step,metrics,environment:t.environment,times:t.points.map(p => Date.parse(p))};
}

/** 화면과 동일한 구간 경계를 사용한다. 차트가 참조하는 표는 관측된 열만 생성한다. */
export function plot(report:Report,m:Metric) {
  const {times,step} = report;
  const observed = m.columns.flatMap((c,i) => c.stats.count ? [{...c,source:i+1}] : []);
  const grouped = step > observationSeconds;
  const first = new Date(times[0]).toISOString();
  const series = observed.map((c,i) => ({...c,index:grouped ? i+1 : c.source,
    data:grouped ? groupSamples(c.values,step,first) : undefined}));
  const axis = series[0]?.data?.map(b=>times[b.last]) ?? times;
  return {series,axis,grouped};
}
export type Plot = ReturnType<typeof plot>;
