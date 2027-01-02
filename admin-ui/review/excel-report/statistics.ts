import {groupLabels,periodLabels,type UsageQuery,type UsageResult} from '../../src/features/statistics/model/statistics';
import {saveReport,type Tab} from './workbook';
import {table} from './table';

const ratio = (a:number,b:number) => b ? a/b : null;
const hourLabel = (h:number) => [h,(h+1)%24].map(n => String(n).padStart(2,'0')+'시').join('~');

/** 거래 원문을 재조회하지 않고 내보내기 권한으로 받은 하나의 집계에서 모든 보고서 탭을 만든다. */
export function exportStatistics(q:UsageQuery,r:UsageResult,fileName:string) {
  const s = r.summary;
  const scope = periodLabels[q.period]+'   '+q.from+' ~ '+q.to+'   ·   '+groupLabels[q.group]+' 기준';
  const current = r.collectedUntil.slice(0,{year:4,month:7,day:10,hour:13}[q.period]);
  const finished = r.trend.filter(b=>b.label !== current);
  const average = ratio(finished.reduce((sum,b)=>sum+b.success+b.fail,0),finished.length);
  const hours = (r.hours ?? []).filter(h=>h.days>0).sort((a,b)=>b.total/b.days-a.total/a.days);
  const period = (h:typeof hours[number]) => h ? hourLabel(h.hour)+' · 일평균 '+Math.round(h.total/h.days).toLocaleString('ko-KR')+'건' : '시간 집계 없음';
  const tabs:Tab[] = [table({
    name:'통계 요약',title:'JAG    /    거래 통계     ·     '+scope,
    note:'집계 기준 (KST)   '+r.collectedUntil+'     ·     검토용 표본, 실제 운영 자료 아님',
    headers:['항목','값','단위 및 해석'],widths:[28,42,70],
    rowFormat:(row,column)=>column===1 && row>=4 && row<=6 ? 'ratio' : undefined,
    rows:[
      ['총 거래',s.total,'건 · 차단 및 제한 포함'],['성공',s.success,'건'],['실패',s.fail,'건'],
      ['차단·제한',s.blocked,'실패 중 대상 시스템을 호출하기 전 차단한 건수'],
      ['성공률',ratio(s.success,s.total),'전체 대비 · 상세 탭에서 백분율로 분석'],
      ['실패율',ratio(s.fail,s.total),'전체 대비'],
      ['실패 중 차단·제한',ratio(s.blocked,s.fail),'실패 대비'],
      ['평균 응답시간',s.total?s.avgMs:null,'ms'],['P95 응답시간',s.total?s.p95Ms:null,'ms · 검토 표본의 근삿값'],['최대 응답시간',s.total?s.maxMs:null,'ms'],
      ['요청 크기',s.inBytes,'바이트'],['응답 크기',s.outBytes,'바이트'],
      ['완료 구간 평균',average===null?null:Math.round(average),'건 · 집계 중인 구간 제외'],
      ['가장 바쁜 시간',period(hours[0]),'관측 일수로 나눈 시간대별 평균 기준'],['가장 한가한 시간',period(hours[hours.length-1]),'미관측 시간 제외'],
      ['조회 범위',r.rows.length,'구분별 집계 행 · 페이지 구분 없이 전체 포함'],
      ['집계 주의사항',r.overflow || '없음','차단·제한은 실패와 중복 합산하지 않습니다.'],
      ...([['거래',q.api],['수신 통신 설정',q.src],['송신 통신 설정',q.tgt],['Adapter',q.adapter],['Client',q.client],['인스턴스',q.node],['실행 계기',q.trigger],['결과',q.result]] as const)
        .map(([key,v])=>[key,v||'전체','조회 조건'])
    ]
  })];
  const trend = r.trend.map(b=>{
    const total = b.success+b.fail;
    return [b.label,total,b.success,b.fail,ratio(b.fail,total),b.label===current?'집계 중':'완료',average];
  });
  tabs.push(table({name:'기간 추이',title:scope,note:'미완료 구간은 비교 평균에서 제외합니다. 실패 건수와 비율은 같은 행에서 확인하세요.',
    headers:['기간 (KST)','총 거래','성공','실패','실패율','집계 상태','완료 구간 평균'],widths:[24,18,18,18,16,16,21],
    formats:['text','count','count','count','ratio','text','decimal'],rows:trend,
    chart:trend.length ? {label:periodLabels[q.period]+' 거래 건수',columns:[2,3],count:trend.length}:undefined}));
  const hourly = (r.hours??[]).map(h=>[hourLabel(h.hour),h.days,h.days?h.total:null,h.days?h.total-h.fail:null,h.days?h.fail:null,
    ratio(h.fail,h.total),ratio(h.total,h.days),ratio(h.total,h.days*3600)]);
  tabs.push(table({name:'시간대별 분포',title:scope,note:hours.length ? '시간대 평균은 해당 시간의 관측 일수로 나눕니다. 빈칸은 집계 없음입니다.' : '시간별·일별 조회 중 시간 집계가 보존된 기간에만 제공합니다.',
    headers:['시간대 (KST)','관측 일수','거래 건수','성공','실패','실패율','하루 평균 (건)','평균 TPS'],widths:[21,16,17,17,16,16,20,16],
    formats:['text','count','count','count','count','ratio','decimal','decimal'],rows:hourly,
    chart:hours.length ? {label:'시간대별 하루 평균 거래 건수',columns:[6],count:hourly.length}:undefined}));
  const family = (code:string) => ({'2':'정상 응답 (2xx)','4':'요청 오류 (4xx)','5':'서버·대상 오류 (5xx)'} as Record<string,string>)[code[0]] ?? '기타';
  const totals = new Map<string,number>();
  for (const c of r.codes) totals.set(family(c.code),(totals.get(family(c.code))??0)+c.count);
  const codes = r.codes.map(c=>[c.code,c.meaning,family(c.code),c.count,ratio(c.count,s.total),ratio(c.count,totals.get(family(c.code))!)]);
  tabs.push(table({name:'응답 코드',title:scope,note:[...totals].map(([label,count])=>label+' '+count.toLocaleString('ko-KR')+'건').join('     ·     ')||'집계된 응답 코드 없음',
    headers:['코드','의미','분류','응답 건수','전체 비중','분류 내 비중'],widths:[14,38,30,17,16,18],
    formats:['text','text','text','count','ratio','ratio'],rows:codes,
    chart:codes.length ? {label:'응답 코드별 건수',columns:[3],count:codes.length}:undefined}));
  tabs.push(table({name:'구분별 상세',title:scope,note:q.group==='adapter'?'수신·송신 Adapter가 다르면 양쪽에 집계합니다. 전체 건수는 통계 요약을 확인하세요.':'차단·제한은 실패에 포함됩니다. 비율의 분모가 0인 경우 빈칸입니다.',
    headers:[groupLabels[q.group],'이름','거래 건수','성공','실패','차단·제한','성공률','실패율','실패 중 차단·제한','평균 (ms)','P95 (ms)','최대 (ms)','요청 (바이트)','응답 (바이트)'],
    widths:[34,42,17,16,15,16,14,14,21,15,15,15,21,21],
    formats:['text','text','count','count','count','count','ratio','ratio','ratio','count','count','count','count','count'],
    rows:r.rows.map(x=>[x.key,x.name,x.total,x.success,x.fail,x.blocked,ratio(x.success,x.total),ratio(x.fail,x.total),ratio(x.blocked,x.fail),x.avgMs,x.p95Ms,x.maxMs,x.inBytes,x.outBytes])}));
  saveReport(tabs,fileName);
}
