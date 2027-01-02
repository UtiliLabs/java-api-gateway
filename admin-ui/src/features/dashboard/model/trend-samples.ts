import {observationSeconds} from '../../../shared/api/contracts/dashboard';
type Samples = readonly (number|null)[];
interface Summary {low:number; high:number; minIndex:number; maxIndex:number; average:number; count:number}
interface Bucket extends Summary {first:number; last:number}
interface Trace {ceiling:number; step:number; path:string; lone:string; bars:string; buckets:Bucket[]}

// 같은 불변 응답을 가리키는 동안만 재사용한다. 응답이 해제되면 선과 통계도 함께 회수된다.
const summaries = new WeakMap<Samples,Summary>();
const traces = new WeakMap<Samples,Trace>();

/** 관측 누락은 평균의 분모에서 제외하고 동일 극값은 첫 발생 위치를 유지한다. */
function stats(values:Samples,first:number,last:number):Bucket {
  let low = Infinity, high = -Infinity, minIndex = -1, maxIndex = -1, sum = 0, count = 0;
  for (let i=first;i<=last;i++) {
    const v = values[i];
    if (v === null) continue;
    if (v < low) {low = v; minIndex = i;}
    if (v > high) {high = v; maxIndex = i;}
    sum += v; count++;
  }
  return {first,last,low,high,minIndex,maxIndex,count,average:count ? sum/count : 0};
}

/** 같은 선을 범례와 두 차트가 읽어도 기간 집계는 한 번만 계산한다. */
export function summarize(values:Samples):Summary {
  const found = summaries.get(values);
  if (found) return found;
  const result = stats(values,0,values.length-1);
  summaries.set(values,result);
  return result;
}

/** UTC 경계로 묶어 다음 갱신에도 같은 시각의 표본을 비교한다. 양 끝은 실제 포함한 구간만 평균에 넣는다. */
export function trace(values:Samples,ceiling:number,step:number,firstEnd:string):Trace {
  const found = traces.get(values);
  if (found?.ceiling === ceiling && found.step === step) return found;
  const buckets = groupSamples(values,step,firstEnd);
  let path = '', lone = '', bars = '';
  const scale = 1000/Math.max(1,values.length-1);
  const y = (v:number) => (100-v/ceiling*100).toFixed(3);
  buckets.forEach((b,i) => {
    if (!b.count) return;
    const x = values.length === 1 ? '500' : ((b.first+b.last)*scale/2).toFixed(3);
    const point = x+','+y(b.average);
    if (b.high > b.low) bars += 'M'+x+','+y(b.high)+'V'+y(b.low);
    if (!buckets[i-1]?.count && !buckets[i+1]?.count) lone += 'M'+point+'h0';
    else path += (!buckets[i-1]?.count ? 'M' : 'L')+point;
  });
  const result = {ceiling,step,path,lone,bars,buckets};
  traces.set(values,result);
  return result;
}

/** 화면과 검토 파일이 동일한 UTC 구간과 부분 관측 기준을 사용한다. */
export function groupSamples(values:Samples,step:number,firstEnd:string) {
  const size = step/observationSeconds;
  const offset = (Date.parse(firstEnd)/1000/observationSeconds-1)%size;
  const buckets:Bucket[] = [];
  for (let i=-offset;i<values.length;i+=size)
    buckets.push(stats(values,Math.max(0,i),Math.min(i+size,values.length)-1));
  return buckets;
}
