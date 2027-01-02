import {col,xml} from './excel-report/package';
import {schemas} from './excel-report/drawing';
import {workbook} from './excel-report/workbook';

type Rows = readonly (readonly string[])[];
type Sheet = {name:string;rows:Rows;header?:number};
const safe = (s:string) => /^[=+\-@]/.test(s) ? "'"+s : s;
const length = (s:string) => Array.from(s).reduce((n,c)=>n+(c.charCodeAt(0)>127?2:1),0);

/** 한글 폭을 반영하고 긴 안내·오류·해결 방법은 줄바꿈한다. 데이터 형식과 열 순서는 유지한다. */
function* sheet({rows,header=1,name}:Sheet) {
  const count = rows.reduce((max,row)=>Math.max(max,row.length),0);
  const widths = Array.from({length:count},()=>14);
  const maximum = name==='GUIDE' || name==='ERRORS' ? 78 : 48;
  for (const row of rows) row.forEach((v,i)=>{
    if (widths[i]<maximum) widths[i] = Math.min(maximum,Math.max(widths[i],length(v)+5));
  });
  const columns = widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('');
  const pane = header ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${header}" topLeftCell="A${header+1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : '';
  yield `<worksheet xmlns="${schemas}spreadsheetml/2006/main">${pane}<cols>${columns}</cols><sheetData>`;
  for (const [i,row] of rows.entries()) {
    const n = i+1;
    const style = i < header ? 1 : 4;
    yield `<row r="${n}">`+row.map((v,x)=>
      `<c r="${col(x)}${n}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xml(safe(v))}</t></is></c>`).join('')+'</row>';
  }
  const filter = count && header && rows.length>header && name!=='GUIDE' && name!=='META'
    ? `<autoFilter ref="A${header}:${col(count-1)}${rows.length}"/>` : '';
  yield '</sheetData>'+filter+'</worksheet>';
}

/** 목록과 안내를 나눈다. 설정 전체 편집용 파일은 별도 스키마를 사용한다. */
export function buildWorkbook(data:Rows,guide:Rows) {
  return buildSheets([{name:'DATA',rows:data},{name:'GUIDE',rows:guide}]);
}

/** 설정 파일의 META·GUIDE·DATA 및 하위 시트와 머리글 행 수를 원본 그대로 보존한다. */
export function buildSheets(sheets:readonly Sheet[]) {
  return workbook(sheets.map(s=>({name:s.name,sheet:sheet(s)})));
}
