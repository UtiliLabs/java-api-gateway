import {col,xml} from '../excel-report/package';
import {firstData,rel,schemas} from '../excel-report/drawing';
import type {Report,Metric,Plot} from './metrics';
export const main = schemas+'spreadsheetml/2006/main';
const open = `<worksheet xmlns="${main}" xmlns:r="${rel}">`;
const text = (addr:string,value:string,style=0) =>
  `<c r="${addr}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
const value = (addr:string,n:number|null,style=0) => n===null ? '' : `<c r="${addr}" s="${style}"><v>${n}</v></c>`;
// Excel 1900 날짜 체계로 한국 시각을 기록해 정렬과 시간 차 계산을 지원한다.
const date = (addr:string,ms:number) => value(addr,25569+(ms+9*3600000)/86400000,2);
const band = (n:number,title:string,style=1) => `<row r="${n}" ht="24" customHeight="1">${text('A'+n,title,style)}</row>`;
const head = (n:number,labels:string[]) => `<row r="${n}" ht="46" customHeight="1">${labels.map((label,i)=>text(col(i)+n,label,1)).join('')}</row>`;
const width = (first:number,last:number,size:number) => `<col min="${first}" max="${last}" width="${size}" customWidth="1"/>`;
const merge = (n:number,end:string) => `<mergeCell ref="A${n}:${end}${n}"/>`;

/** 요약은 개별 통신 설정과 인스턴스별로 실제 관측 수와 극값 시각을 비교할 수 있게 한다. */
export function* overview(r:Report) {
  yield open+'<sheetViews><sheetView workbookViewId="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols>'+
    width(1,1,22)+width(2,2,45)+width(3,6,15)+width(7,7,25)+width(8,8,16)+width(9,9,25)+'</cols><sheetData>';
  yield band(1,'JAG   /   대시보드 관측 이력     ·     '+r.environment+'     ·     검토용 표본 (운영 증빙용 아님)');
  yield band(2,'조회 기간 (한국 시각)     '+r.range.start.replace('T',' ')+'  ~  '+r.range.end.replace('T',' ')+'     ·     완료된 5초 구간 '+r.times.length+'개',0);
  yield band(3,'각 탭 위쪽은 편집 가능한 차트, 아래쪽은 5초 원자료입니다. 빈칸은 미관측이며 숫자 0은 실제 관측입니다.',0);
  yield band(4,'차트 표시 간격 '+r.step+'초     ·     평균과 극값은 5초 실측 기준입니다. 같은 극값은 최초 발생 시각을 표시합니다.',0);
  yield head(5,['지표 / 탭','통신 설정 또는 인스턴스','단위','관측 수','평균','최저','최저 시각 (KST)','최고','최고 시각 (KST)']);
  let row = 5;
  for (const m of r.metrics) {
    if (!m.columns.length) {
      row++;
      yield `<row r="${row}">${text('A'+row,m.name)+text('B'+row,'선택 대상 없음')}</row>`;
    }
    for (const c of m.columns) {
      row++;
      const s = c.stats;
      yield `<row r="${row}" ht="32" customHeight="1">`+text('A'+row,m.name)+text('B'+row,c.label,4)+text('C'+row,m.unit)+value('D'+row,s.count)+
        (s.count ? value('E'+row,s.average,3)+value('F'+row,s.low)+date('G'+row,r.times[s.minIndex])+value('H'+row,s.high)+date('I'+row,r.times[s.maxIndex]) : text('E'+row,'미관측'))+'</row>';
    }
  }
  yield `</sheetData><autoFilter ref="A5:I${row}"/><mergeCells count="4">${[1,2,3,4].map(i=>merge(i,'I')).join('')}</mergeCells></worksheet>`;
}

/** 같은 표에 평균과 실측을 섞지 않는다. 장기 차트의 숫자 참조 표는 원자료 아래에 둔다. */
export function* metricSheet(r:Report,m:Metric,p:Plot) {
  const last = col(m.columns.length);
  const labels = m.columns.map(c=>c.label+'\n'+m.name+' ('+m.unit+')');
  yield open+'<sheetViews><sheetView workbookViewId="0"><pane xSplit="1" topLeftCell="B1" activePane="topRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols>'+
    width(1,1,26)+width(2,Math.max(5,labels.length+1),35)+'</cols><sheetData>';
  yield band(1,m.name+'   /   '+m.unit+'     ·     '+m.description+'     ·     검토용 표본');
  yield band(2,r.range.start.replace('T',' ')+' ~ '+r.range.end.replace('T',' ')+' (KST)     ·     '+p.series.length+'/'+labels.length+'개 관측     ·     빈칸은 미관측',0);
  if (!p.series.length) yield band(3,labels.length?'선택한 대상에 관측값이 없습니다.':'선택한 대상이 없습니다.',0);
  yield band(firstData-2,'5초 원자료     ·     '+m.name+' ('+m.unit+')     ·     각 구간 종료 시각 기준');
  yield head(firstData-1,['구간 종료 시각 (KST)',...labels]);
  for (const [i,ms] of r.times.entries()) {
    const row = firstData+i;
    yield `<row r="${row}">`+date('A'+row,ms)+m.columns.map((c,x)=>value(col(x+1)+row,c.values[i])).join('')+'</row>';
  }
  const bottom = firstData+r.times.length-1;
  if (p.grouped && p.series.length) {
    yield head(bottom+2,['차트 구간 종료 (KST)',...p.series.map(c=>c.label+'\n'+r.step+'초 평균 ('+m.unit+')')]);
    for (const [i,ms] of p.axis.entries()) {
      const row = bottom+3+i;
      yield `<row r="${row}">`+date('A'+row,ms)+p.series.map(c=>{
        const b = c.data![i];
        return value(col(c.index)+row,b.count ? b.average : null,3);
      }).join('')+'</row>';
    }
  }
  yield `</sheetData><autoFilter ref="A${firstData-1}:${last}${bottom}"/><mergeCells count="3">${[1,2,firstData-2].map(i=>merge(i,'E')).join('')}</mergeCells>`+
    (p.series.length?'<drawing r:id="rId1"/>':'')+'</worksheet>';
}
