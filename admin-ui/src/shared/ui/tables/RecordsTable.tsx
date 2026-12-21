import {TablePreferenceContextValue,tablePreferenceKey,decodePreference} from './table-preferences';
import {compareDisplayValues,displayTimestamp} from '../timestamp-display';
import {auditColumns,auditValues,auditSortValues,storedRaw,storedValue,RecordAuditMetadata} from './audit-columns';
import {headingLabel,stateLabel,stateTone} from '../display-labels';
import type {MessageMap} from '../../messages/catalog';
import {Message} from '../../messages/Message';
import * as React from 'react';
import {Feedback} from '../feedback/Feedback';
import type {Row} from '../../api/ui-port';

export type SearchKind='text'|'select'|'date'|'range'|'number';
export interface ColumnFilter {column:number;label:string;kind:SearchKind;options?:string[];match?:'exact';projection?:'idPrefix'|'idList'|'routeTarget'}
export interface SearchRowState {field:number;value:string;endValue:string}
export interface TableViewState {page:number;size:number;sort:number;asc:boolean;hidden:number[];columnOpen:boolean;searchRows:SearchRowState[];appliedRows:SearchRowState[]}
interface Props {actions?:React.ReactNode;searchControls?:React.ReactNode;preferences?:TablePreferenceContextValue;preferenceScreen?:string;preferenceEnvironment?:string;className?:string;storedFor?:(row:Row)=>RecordAuditMetadata|undefined;auditFor?:(row:Row)=>RecordAuditMetadata|undefined;identityColumn?:number;hideSearch?:boolean;selection?:{isSelected:(row:Row)=>boolean;onChange:(row:Row,checked:boolean)=>void};messages?:MessageMap;initialView?:TableViewState;onViewChange?:(state:TableViewState)=>void;searchRevision?:number;onReset?:()=>void;onSearch?:()=>void;searchFields?:readonly number[];searchExclude?:readonly number[];searchExtra?:(row:Row)=>readonly string[];filters?:ColumnFilter[];columns:string[];rows:readonly Row[];columnMap?:readonly number[];onOpen:(row:Row)=>void;busy:boolean;error:string}

/** 최대 7개 숫자와 간격만 표시한다. */
export function paginationItems(page:number,pages:number):number[]{if(pages<=7)return Array.from({length:pages},(_,i)=>i+1);if(page<=4)return [1,2,3,4,5,0,pages];if(page>=pages-3)return [1,0,pages-4,pages-3,pages-2,pages-1,pages];return [1,0,page-1,page,page+1,0,pages];}

const auditSearchLabels=new Set<string>([...auditColumns,'등록일시']);
const dateLabel=/일시$|일자$|만료일$|시간$/;
const numberLabel=/TPS|건수|타임아웃|소요시간|추출 위치 수|규칙 수|참조 수|사용 API 수|계정 수|^순서$/;
const selectLabel=/상태|사용|적용|구분|유형|방향|결과|레벨|방식|표시 여부|승인|동기화|실효|출처|대상 구분/;

function unique(values:readonly string[]):string[]{return [...new Set(values.filter(v=>v&&v!=='—'&&v!=='미확인'))].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}));}
function hasValue(row:SearchRowState):boolean{return !!row.value.trim()||!!row.endValue.trim();}
function dateKey(value:string,field:string):string{const shown=displayTimestamp(value,field);const match=/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?/.exec(shown);return match?`${match[1]}T${match[2]||'00:00:00'}`:'';}
function inputDateKey(value:string,end=false):string{if(!value)return '';if(/^\d{4}-\d{2}-\d{2}$/.test(value))return `${value}T${end?'23:59:59':'00:00:00'}`;if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return value+':00';return value;}

/** 공통 조회 표. 검색·페이지 이동·행 상세 진입을 제공하고 업무 변경을 소유하지 않는다. */
export class RecordsTable extends React.Component<Props,TableViewState>{
 state:TableViewState;
 constructor(props:Props){super(props);this.state=this.makeInitialState();}
 private prefKey:string|null=null;
 private prefPort:TablePreferenceContextValue['port']|null=null;

 private columns=()=>this.props.auditFor?[...this.props.columns,...auditColumns]:this.props.storedFor?[...this.props.columns,'등록일시']:this.props.columns;
 private rawValue=(row:Row,column:number):string=>{const sourceColumn=this.props.columnMap?this.props.columnMap[column]:column;return sourceColumn===undefined?'':row[sourceColumn]||'';};
 private identityValue=(row:Row):string=>this.rawValue(row,this.props.identityColumn??0);
 private values=(row:Row):string[]=>{const base=this.props.columns.map((_,i)=>this.rawValue(row,i));if(this.props.auditFor)return [...base,...auditValues(this.props.auditFor(row))];if(this.props.storedFor)return [...base,storedValue(this.props.storedFor(row))];return base;};
 private sortValues=(row:Row):string[]=>{const base=this.props.columns.map((_,i)=>this.rawValue(row,i));if(this.props.auditFor)return [...base,...auditSortValues(this.props.auditFor(row))];if(this.props.storedFor)return [...base,storedRaw(this.props.storedFor(row))];return base;};

 private inferredFilter=(column:number):ColumnFilter=>{
  const label=this.props.columns[column]||`열 ${column+1}`;
  const values=unique(this.props.rows.map(row=>this.rawValue(row,column)));
  const identifier=/ID$/.test(label),code=/코드$/.test(label);
  const numeric=values.length>0&&values.every(value=>/^-?\d+(?:\.\d+)?$/.test(value));
  const textOnly=/이름|설명|메시지|주소|URI|Bind|서버|요청자|신청자|행위자|담당자|제한|주요 설정|설정 설명|설정 내용|내용$/.test(label);
  let kind:SearchKind='text';
  if(identifier)kind='text';else if(code)kind='select';else if(/기간$/.test(label))kind='range';else if(numberLabel.test(label)||numeric&&!textOnly&&!/상태|결과/.test(label))kind='number';else if(dateLabel.test(label))kind='date';else if(selectLabel.test(label)||values.length>0&&values.length<=8&&!textOnly)kind='select';
  return {column,label,kind,options:kind==='select'?values:undefined,match:kind==='text'&&identifier?'exact':undefined};
 };

 /** 검색 선택상자의 전체 항목과 기본 3행을 화면 계약 순서로 만든다. */
 private searchFields=():ColumnFilter[]=>{
  const result:ColumnFilter[]=[];
  const add=(filter:ColumnFilter)=>{if(!result.some(item=>item.column===filter.column))result.push(filter);};
  const priority=[...(this.props.searchFields||[]),...(this.props.filters||[]).map(filter=>filter.column),...this.props.columns.map((_,i)=>i)];
  for(const column of priority){if(column<0||column>=this.props.columns.length||this.props.searchExclude?.includes(column)||auditSearchLabels.has(this.props.columns[column]))continue;add(this.props.filters?.find(filter=>filter.column===column)||this.inferredFilter(column));}
  for(const filter of this.props.filters||[])if(!this.props.searchExclude?.includes(filter.column)&&!auditSearchLabels.has(this.props.columns[filter.column]))add(filter);
  if(this.props.searchExtra)add({column:-1,label:'통합 검색',kind:'text'});
  return result;
 };

 private defaultRows=():SearchRowState[]=>{
  const fields=this.searchFields();const chosen:number[]=[];
  for(const field of fields){if(chosen.length>=3)break;if(!chosen.includes(field.column))chosen.push(field.column);}
  return [0,1,2].map(index=>({field:chosen[index]??fields[index]?.column??-1,value:'',endValue:''}));
 };

 private makeInitialState=():TableViewState=>{
  const initial=this.props.initialView;const defaults=this.defaultRows();
  const searchRows=initial?.searchRows?.length===3?initial.searchRows.map(row=>({...row})):defaults;
  const appliedRows=initial?.appliedRows?initial.appliedRows.map(row=>({...row})):[];
  return {page:initial?.page||1,size:initial?.size||10,sort:initial?.sort??-1,asc:initial?.asc??true,hidden:initial?.hidden||[],columnOpen:false,searchRows,appliedRows};
 };

 componentDidMount(){const c=this.props.preferences;if(!c)return;this.prefPort=c.port;this.prefKey=tablePreferenceKey(c,this.props.preferenceScreen,this.props.preferenceEnvironment);try{const pref=decodePreference(c.port.read(this.prefKey),this.columns(),this.props.identityColumn??0);if(pref)this.setState({...pref,page:1});}catch{/* 설정 읽기 실패 시 기본 표시값을 사용한다. */}}
 private savePreference(){if(!this.prefKey||!this.prefPort)return;try{this.prefPort.write(this.prefKey,{size:this.state.size,hidden:this.state.hidden.map(i=>this.columns()[i]).filter(Boolean)});}catch{/* 설정 저장 실패는 업무 실패로 취급하지 않는다. */}}

 private projectedValue=(row:Row,filter:ColumnFilter):string=>{const value=this.rawValue(row,filter.column);if(filter.projection==='routeTarget')return value.split(/\s+/)[0];if(filter.projection==='idPrefix')return value.split(' · ')[0];return value;};
 private matches=(row:Row,condition:SearchRowState):boolean=>{
  if(!hasValue(condition))return true;const filter=this.searchFields().find(item=>item.column===condition.field);if(!filter)return true;
  if(filter.column===-1){const query=condition.value.trim().toLocaleLowerCase();if(!query)return true;const values=[...this.values(row),...(this.props.searchExtra?.(row)||[])];return values.some(value=>value.toLocaleLowerCase().includes(query));}
  const raw=this.projectedValue(row,filter);const query=condition.value.trim();
  if(filter.kind==='select')return !query||raw===query;
  if(filter.kind==='number'){if(!query)return true;const number=Number(raw.replace(/[^0-9.-]/g,''));return Number.isFinite(number)&&number===Number(query);}
  if(filter.kind==='date'){if(!query)return true;const key=dateKey(raw,filter.label);if(!key)return false;if(/^\d{4}-\d{2}-\d{2}$/.test(query))return key.startsWith(query);return key.startsWith(inputDateKey(query).slice(0,query.length));}
  if(filter.kind==='range'){const key=dateKey(raw,filter.label);if(!key)return false;const from=condition.value?inputDateKey(condition.value):'';const to=condition.endValue?inputDateKey(condition.endValue,true):'';return (!from||key>=from)&&(!to||key<=to);}
  const value=filter.projection==='idList'?raw.split(' / '):[raw];return !query||(filter.match==='exact'?value.includes(query):value.some(item=>item.toLocaleLowerCase().includes(query.toLocaleLowerCase())));
 };
 private filtered=()=>this.props.rows.filter(row=>this.state.appliedRows.every(condition=>this.matches(row,condition)));

 private reset=()=>{this.setState(s=>({page:1,searchRows:this.defaultRows(),appliedRows:[],columnOpen:false}));this.props.onReset?.();};
 private applySearch=()=>{const appliedRows=this.state.searchRows.filter(hasValue).map(row=>({...row}));this.setState({appliedRows,page:1});this.props.onSearch?.();};
 private changeField=(index:number,field:number)=>{if(this.state.searchRows.some((row,i)=>i!==index&&row.field===field))return;this.setState(s=>({searchRows:s.searchRows.map((row,i)=>i===index?{field,value:'',endValue:''}:row)}));};
 private changeValue=(index:number,value:string,endValue?:string)=>this.setState(s=>({searchRows:s.searchRows.map((row,i)=>i===index?{...row,value,endValue:endValue??row.endValue}:row)}));
 private optionsFor=(filter:ColumnFilter):string[]=>filter.options?.length?filter.options:unique(this.props.rows.map(row=>this.projectedValue(row,filter)));

 private renderValue=(filter:ColumnFilter|undefined,row:SearchRowState,index:number):React.ReactNode=>{
  if(!filter)return null;const label=`${filter.label} 검색값`;
  if(filter.kind==='select')return <select aria-label={label} value={row.value} onChange={e=>this.changeValue(index,e.target.value)}><option value="">전체</option>{this.optionsFor(filter).map(value=><option key={value}>{value}</option>)}</select>;
  if(filter.kind==='number')return <input aria-label={label} type="number" step="any" value={row.value} onChange={e=>this.changeValue(index,e.target.value)} placeholder="숫자 입력"/>;
  if(filter.kind==='date')return <input aria-label={label} type={/시간$/.test(filter.label)?'datetime-local':'date'} step={/시간$/.test(filter.label)?1:undefined} value={row.value} onChange={e=>this.changeValue(index,e.target.value)}/>;
  if(filter.kind==='range')return <span className="search-range"><input aria-label={`${filter.label} 시작`} type={/시간$/.test(filter.label)?'datetime-local':'date'} step={/시간$/.test(filter.label)?1:undefined} value={row.value} onChange={e=>this.changeValue(index,e.target.value)}/><span>부터</span><input aria-label={`${filter.label} 종료`} type={/시간$/.test(filter.label)?'datetime-local':'date'} step={/시간$/.test(filter.label)?1:undefined} value={row.endValue} onChange={e=>this.changeValue(index,row.value,e.target.value)}/><span>까지</span></span>;
  return <input aria-label={label} type="text" value={row.value} onChange={e=>this.changeValue(index,e.target.value)} placeholder="검색값 입력"/>;
 };

 private renderSearch=():React.ReactNode=>{
  if(this.props.hideSearch)return null;const fields=this.searchFields();
  return <form className="filter-bar search-conditions" aria-label="검색 조건" onSubmit={e=>{e.preventDefault();this.applySearch();}}>{this.props.searchControls&&<div className="search-controls">{this.props.searchControls}</div>}<div className="search-condition-rows">{this.state.searchRows.map((row,index)=>{const filter=fields.find(item=>item.column===row.field);return <div className="search-condition-row" key={index}><select aria-label={`검색 항목 ${index+1}`} value={row.field} onChange={e=>this.changeField(index,Number(e.target.value))}>{fields.map(item=><option key={item.column} value={item.column} disabled={this.state.searchRows.some((other,i)=>i!==index&&other.field===item.column)}>{item.label}</option>)}</select>{this.renderValue(filter,row,index)}</div>;})}</div><div className="search-actions"><button className="primary" type="submit">조회</button><button type="button" onClick={this.reset}>초기화</button></div></form>;
 };

 componentDidUpdate(prev:Props,previousState:TableViewState){if(previousState!==this.state)this.props.onViewChange?.(this.state);if(previousState.size!==this.state.size||previousState.hidden!==this.state.hidden)this.savePreference();if(prev.searchRevision!==this.props.searchRevision&&this.state.page!==1){this.setState({page:1});return;}const max=Math.max(1,Math.ceil(this.filtered().length/this.state.size));if(!this.props.busy&&!this.props.error&&this.state.page>max)this.setState({page:max});}

 render(){let rows=this.filtered();if(this.state.sort>=0){const i=this.state.sort;rows=[...rows].sort((a,b)=>compareDisplayValues(this.sortValues(a)[i]||'',this.sortValues(b)[i]||'',this.columns()[i],this.state.asc));}const pages=Math.max(1,Math.ceil(rows.length/this.state.size));const page=Math.min(this.state.page,pages);const shown=rows.slice((page-1)*this.state.size,page*this.state.size);const identity=this.props.identityColumn??0;const columns=this.columns();const indices=columns.map((_,i)=>i).filter(i=>!this.state.hidden.includes(i));return <section className={"panel list-panel "+(this.props.className||'')}>{this.state.columnOpen&&<div className="dropdown-backdrop" aria-hidden="true" onClick={()=>this.setState({columnOpen:false})}/>} {this.renderSearch()}<div className="list-meta"><span>검색 결과 <b>{rows.length}</b>건</span><div className="table-actions">{this.props.actions}<div className="column-control"><button aria-expanded={this.state.columnOpen} onClick={()=>this.setState(s=>({columnOpen:!s.columnOpen}))}>컬럼 설정</button>{this.state.columnOpen&&<div className="column-menu">{columns.map((c,i)=><label key={c}><input type="checkbox" checked={!this.state.hidden.includes(i)} disabled={i===identity} onChange={()=>this.setState(s=>({hidden:s.hidden.includes(i)?s.hidden.filter(x=>x!==i):[...s.hidden,i]}))}/>{headingLabel(c)}</label>)}<button onClick={()=>this.setState({hidden:[],columnOpen:false})}>기본 컬럼 복원</button></div>}</div><label>페이지당 <select aria-label="페이지당 건수" value={this.state.size} onChange={e=>this.setState({size:Number(e.target.value),page:1})}><option>10</option><option>20</option><option>30</option><option>50</option><option>100</option></select>건</label></div></div>{this.props.error?<Feedback kind="error">{this.props.error}</Feedback>:this.props.busy?<div role="status" className="empty">조회 중…</div>:<div className="table-scroll"><table><thead><tr>{this.props.selection&&<th scope="col">선택</th>}{indices.map(i=><th key={i} data-field={columns[i]} aria-sort={this.state.sort===i?(this.state.asc?'ascending':'descending'):undefined}><button type="button" onClick={()=>this.setState(s=>({sort:i,asc:s.sort===i?!s.asc:true,page:1}))}>{headingLabel(columns[i])}{this.state.sort===i?(this.state.asc?' ↑':' ↓'):''}</button></th>)}</tr></thead><tbody>{shown.map((r,k)=>{const values=this.values(r);return <tr className="record-row" key={`${this.identityValue(r)}-${k}`} onClick={e=>{const el=e.target as HTMLElement;if(el.closest('button,input,select,a,label')||window.getSelection()?.toString())return;e.currentTarget.querySelector<HTMLElement>('.identity-cell button')?.focus();this.props.onOpen(r);}}>{this.props.selection&&<td><input type="checkbox" aria-label={`${this.identityValue(r)} 선택`} checked={this.props.selection.isSelected(r)} onChange={e=>this.props.selection?.onChange(r,e.target.checked)}/></td>}{indices.map(i=><td key={i} data-field={columns[i]} className={i===identity?'identity-cell':''}>{i===identity?<button type="button" className="record-identity" title={values[i]} onClick={()=>this.props.onOpen(r)}>{values[i]}</button>:(stateLabel(values[i],columns[i])!==values[i]||['정상','장애','주의','성공','실패','사용','미사용','활성','승인','결과 불명','상태 미확인','전체 적용 완료','일부 적용 실패','적용 진행 중'].includes(values[i]))?<span className={'status '+stateTone(stateLabel(values[i],columns[i]))}>{stateLabel(values[i],columns[i])}</span>:<span title={values[i]}>{displayTimestamp(values[i],columns[i])}</span>}</td>)}</tr>})}</tbody></table>{!shown.length&&<div className="empty"><Message messages={this.props.messages} id="UI.EMPTY"/></div>}</div>}<nav className="pagination" aria-label="페이지 이동"><span className="page-range">{rows.length?(page-1)*this.state.size+1:0}–{Math.min(page*this.state.size,rows.length)} / {rows.length}건</span><div className="page-numbers"><button aria-label="처음" title="처음" disabled={page===1} onClick={()=>this.setState({page:1})}>«</button><button aria-label="이전" title="이전" disabled={page===1} onClick={()=>this.setState({page:page-1})}>‹</button>{paginationItems(page,pages).map((n,i)=>n===0?<span className="page-ellipsis" key={'gap'+i} aria-hidden="true">…</span>:<button key={n} aria-label={n+' 페이지'} aria-current={n===page?'page':undefined} onClick={()=>this.setState({page:n})}>{n}</button>)}<button aria-label="다음" title="다음" disabled={page===pages} onClick={()=>this.setState({page:page+1})}>›</button><button aria-label="마지막" title="마지막" disabled={page===pages} onClick={()=>this.setState({page:pages})}>»</button></div><span className="page-count" aria-label="현재 페이지">{page} / {pages}</span></nav></section>;}
}
