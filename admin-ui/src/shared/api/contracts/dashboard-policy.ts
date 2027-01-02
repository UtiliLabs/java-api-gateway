import {observationSeconds,type DashboardRange} from './dashboard';

/**  표시 간격은 표본의 정수 배수다. 상한은 서버의 조회 자원 보호 계약과 같다. */
export function dashboardPolicy(value:(key:string)=>number) {
  let previous:number = observationSeconds;
  const tiers = [5,10,30,60,1440].map(minutes => {
    const step = value(minutes === 1440 ? 'STEP_HISTORY' : 'STEP_'+minutes);
    const valid = Number.isInteger(step) && step >= previous && step%observationSeconds === 0 &&
      300%step === 0 && minutes*60 <= 360*step;
    previous = step;
    return {minutes,step,valid};
  });
  const multi = value('EXPORT_MULTI_MINUTES'), single = value('EXPORT_SINGLE_MINUTES'), cells = value('EXPORT_CELLS');
  const valid = tiers.every(t => t.valid) && [multi,single,cells].every(Number.isSafeInteger) &&
    multi >= 1 && multi <= 60 && single >= multi && single <= 1440 && cells >= 1 && cells <= 500000;
  return {valid,multi,single,cells,tiers};
}
export type DashboardPolicy = ReturnType<typeof dashboardPolicy>;

/** 수신·송신이 같은 Adapter를 가리키면 한 개로 센다. 빈 선택은 자원만 표시하므로 다중 기준이다. */
export function exportReason(policy:DashboardPolicy,range:DashboardRange,channels:readonly string[],nodes:number) {
  const adapters = new Set(channels.map(id => id.split(' · ')[0]));
  const ms = Date.parse(range.end+'+09:00') - Date.parse(range.start+'+09:00');
  const limit = adapters.size === 1 ? policy.single : policy.multi;
  if (!policy.valid || !Number.isFinite(ms) || ms <= 0) return '조회 기간과 내려받기 설정을 확인하세요.';
  if (ms > limit*60000) return (adapters.size === 1 ? '단일 Adapter' : '여러 Adapter 또는 자원만 선택')+
    ' 시 최대 '+(limit%60 ? limit+'분' : limit/60+'시간')+'까지 내려받을 수 있습니다.'+
    (adapters.size !== 1 ? ' 더 긴 기간은 Adapter 한 개만 선택하세요.' : '');
  const tick = observationSeconds*1000;
  const rows = Math.floor(Date.parse(range.end+'+09:00')/tick)-Math.ceil(Date.parse(range.start+'+09:00')/tick);
  if ((rows+1)*(8+channels.length*2+nodes*4) > policy.cells) return '파일 한도를 초과합니다. 기간이나 통신 설정 수를 줄이세요.';
  return '';
}
