import {xml,col} from './package';
import {schemas,rel,firstData} from './drawing';
import {graph} from './graph';
import type {Tab} from './workbook';

type Cell = number|string|null;
type Format = 'count'|'decimal'|'ratio'|'text';
const style = {count:6,decimal:3,ratio:5,text:4};
interface Options {
  name:string;
  title:string;
  note:string;
  headers:readonly string[];
  widths:readonly number[];
  formats?:readonly Format[];
  rows:Iterable<readonly Cell[]>;
  rowFormat?:(row:number,col:number)=>Format|undefined;
  chart?:{label:string;columns:number[];count:number};
}
const stringCell = (address:string,s:string,style:number) =>
  `<c r="${address}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xml(s)}</t></is></c>`;

/** 보고용 표는 텍스트와 수치를 구분한다. 식별자는 앞의 0이 없어지지 않도록 문자열로만 기록한다. */
export function table(options:Options):Tab {
  const {name,title,note,headers,widths,formats,rows,chart} = options;
  const last = col(headers.length-1);
  const start = chart ? firstData : 4;
  function* sheet() {
    const pane = chart ? '' : '<sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
    yield `<worksheet xmlns="${schemas}spreadsheetml/2006/main" xmlns:r="${rel}">${pane}<sheetFormatPr defaultRowHeight="16"/><cols>`+
      widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')+
      '</cols><sheetData><row r="1" ht="28" customHeight="1">'+stringCell('A1',title,1)+'</row>'+
      '<row r="2" ht="34" customHeight="1">'+stringCell('A2',note,4)+'</row>'+
      `<row r="${start-1}" ht="36" customHeight="1">`+headers.map((h,i)=>stringCell(col(i)+(start-1),h,1)).join('')+'</row>';
    let n = start-1;
    for (const row of rows) {
      n++;
      yield `<row r="${n}">`+row.map((v,i)=>{
        const addr = col(i)+n;
        if (v===null) return '';
        if (typeof v==='string') return stringCell(addr,v,4);
        if (!Number.isFinite(v)) throw Error('집계 수치를 확인하세요.');
        return `<c r="${addr}" s="${style[options.rowFormat?.(n-start,i) ?? formats?.[i] ?? 'count']}"><v>${v}</v></c>`;
      }).join('')+'</row>';
    }
    yield '</sheetData>'+(n>=start ? `<autoFilter ref="A${start-1}:${last}${n}"/>` : '')+
      `<mergeCells count="2"><mergeCell ref="A1:${last}1"/><mergeCell ref="A2:${last}2"/></mergeCells>`+
      (chart ? '<drawing r:id="rId1"/>' : '')+'</worksheet>';
  }
  return {name,sheet:sheet(),chart:chart && graph(name,chart.label,start,chart.count,chart.columns.map(index=>({index,label:headers[index]})))};
}
