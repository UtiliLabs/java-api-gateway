import type {ColumnList} from '../../../shared/ui/tables/column-layout';
import type {StatRow} from './statistics';
import {rate} from './statistics';
import {n,ms} from './stat-format';

/** 구분별 집계의 표시와 정렬을 함께 정의한다. 시간·비율을 한글 문자열로 정렬하지 않는다. */
export const metrics=[
  {label:'구분',read:(r:StatRow)=>r.key,format:String},
  {label:'총 거래',read:(r:StatRow)=>r.total,format:n},
  {label:'성공',read:(r:StatRow)=>r.success,format:n},
  {label:'실패',read:(r:StatRow)=>r.fail,format:n},
  {label:'차단·제한',read:(r:StatRow)=>r.blocked,format:n,hint:'실패 중 게이트웨이가 TGT 호출 전에 막은 건수'},
  {label:'실패율',read:(r:StatRow)=>r.total?r.fail/r.total:0,format:(value:number)=>rate(value,1)+'%'},
  {label:'평균',read:(r:StatRow)=>r.avgMs,format:ms},
  {label:'P95',read:(r:StatRow)=>r.p95Ms,format:ms},
  {label:'최대',read:(r:StatRow)=>r.maxMs,format:ms}
];
export const statList:ColumnList={route:'statistics',title:'구분별 집계',identity:0,columns:metrics.map(m=>m.label),hidden:[],blocked:[]};

/** 정렬 설정이 있을 때만 집계 복사본을 정렬해 보고서와 화면 간 원자료를 보존한다. */
export function orderedRows(rows:readonly StatRow[],order?:{name:string;sort:string}) {
  const metric=metrics.find(m=>m.label===order?.name);
  if (!metric || !order?.sort) return rows;
  return [...rows].sort((a,b)=>{
    const x=metric.read(a),y=metric.read(b);
    return (typeof x==='number' && typeof y==='number'?x-y:String(x).localeCompare(String(y),'ko',{numeric:true}))*(order.sort==='A'?1:-1);
  });
}
