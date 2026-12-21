import {ExcelToolbar} from '../../shared/ui/ExcelToolbar';
import type {TablePreferenceContextValue} from '../../shared/ui/tables/table-preferences';
import {managedAuditScreens,logRegistrationScreens,auditColumns,auditValues,storedValue,RecordAuditMetadata} from '../../shared/ui/tables/audit-columns';
import type {ReviewExcelProps} from '../App';
import {MessageMap,messageText} from '../../shared/messages/catalog';
import {DbLogException} from '../../features/log-settings/components/DbLogException';
import {DbLogPolicy} from '../../features/log-settings/components/DbLogPolicy';
import * as React from 'react';
import {Feedback} from '../../shared/ui/feedback/Feedback';
import {ApiReference,Row,UiPort} from '../../shared/api/ui-port';
import {RecordsTable,ColumnFilter,TableViewState} from '../../shared/ui/tables/RecordsTable';
import {HistorySearch} from '../../features/history-query/components/HistorySearch';
import {defaultHistory,eventDisplay,historyRows,isHistory,validateHistory,HistoryContext,HistoryQuery} from '../../features/history-query/model/history-query';
import {transactionColumns,transactionDisplay,transactionIdentity} from '../../features/history-query/model/transaction-display';
import {DeploymentEvidence,deploymentColumns,deploymentDisplay} from '../../features/deployment-history/model/deployment-display';
import {DeploymentDetail} from '../../features/deployment-history/components/DeploymentDetail';
import {DetailFields} from '../../shared/ui/pages/DetailFields';
import {RecordPage} from '../../shared/ui/pages/RecordPage';
import type {Screen} from './catalog';
interface Props {preferences?:TablePreferenceContextValue;environment?:string;onOpenOperation?:(row:Row)=>void;ReviewExcel?:React.ComponentType<ReviewExcelProps>;messages?:MessageMap;initialView?:TableViewState;onViewChange?:(state:TableViewState)=>void;screen:Screen;port:UiPort;route:(id:string)=>void;onGuard:(dirty:boolean,saving:boolean)=>void;requestLeave:(action:()=>void)=>void;children?:(rows:readonly Row[])=>React.ReactNode}
interface State {excelFile?:string;deployment:{environment:string;records:readonly DeploymentEvidence[]}|null;audit:ReadonlyMap<Row,RecordAuditMetadata|undefined>;excelOpen:boolean;exceptionCreate:boolean;exceptionCopy:boolean;exceptionCanCreate:boolean;history:HistoryContext|null;historyQuery:HistoryQuery|null;historyDraft:HistoryQuery|null;historyError:string;historyReset:number;historyRevision:number;references:readonly ApiReference[];rows:readonly Row[];busy:boolean;error:string;message:string;dialog:null|{mode:'detail'|'create'|'edit'|'copy';row:Row|null}}
/** 라우트 조립 전용. 목록 표시행과 원본 저장 행을 분리해 상세·편집의 DTO를 보호한다. */
export class ScreenPage extends React.Component<Props,State>{
 state:State={deployment:null,audit:new Map(),excelOpen:false,exceptionCreate:false,exceptionCopy:false,exceptionCanCreate:false,history:null,historyQuery:null,historyDraft:null,historyError:'',historyReset:0,historyRevision:0,references:[],rows:[],busy:true,error:'',message:'',dialog:null};
 private origin:HTMLElement|null=null;
 private alive=false;private generation=0;
 componentDidMount(){this.alive=true;void this.load();}
 componentWillUnmount(){this.alive=false;this.generation++;}
 /** 페이지 이동 이후 도착한 응답을 무시한다. */
 private load=async()=>{const g=++this.generation;this.setState({busy:true,error:''});try{const id=this.props.screen.id;const [records,references,history,exception,deployment]=await Promise.all([(managedAuditScreens.has(id)||logRegistrationScreens.has(id))&&this.props.port.listWithAudit?this.props.port.listWithAudit(id):this.props.port.list(id).then(rows=>rows.map(row=>({row,audit:undefined}))),id==='apis'?this.props.port.listApiReferences():Promise.resolve([]),isHistory(id)?this.props.port.historyContext(id):Promise.resolve(null),id==='log-settings'?this.props.port.dbException.read().catch(()=>null):Promise.resolve(null),id==='deployment-history'&&this.props.port.readDeploymentEvidence?this.props.port.readDeploymentEvidence().catch(()=>null):Promise.resolve(null)]);const rows=records.map(r=>r.row);const audit=new Map(records.map(r=>[r.row,r.audit]));if(isHistory(id)&&!history)throw Error('기간 조회 기준을 확인하지 못했습니다.');const historyQuery=history?(this.state.historyQuery||defaultHistory(history)):null;const historyDraft=history?(this.state.historyDraft||historyQuery):null;if(history&&historyQuery)historyRows(rows,history,historyQuery);if(this.alive&&g===this.generation)this.setState({rows,audit,references,history,historyQuery,historyDraft,historyError:'',deployment,busy:false,exceptionCanCreate:!!exception?.permissions.includes('proc.create')});}catch(e){if(this.alive&&g===this.generation)this.setState({deployment:null,rows:[],audit:new Map(),references:[],history:null,historyQuery:null,historyDraft:null,historyError:'',busy:false,exceptionCanCreate:false,error:e instanceof Error?e.message:'조회 실패'});}};
 /** 후보 저장은 검토 전용. 실제 적용·승인으로 표현하지 않는다. */
 private save=async(values:Row)=>{const d=this.state.dialog;if(!d||d.mode==='detail')return;await this.props.port.saveDraft(this.props.screen.id,d.mode==='edit'?d.row![0]:null,values);if(this.alive){this.props.onGuard(false,false);this.setState({dialog:null,message:messageText(this.props.messages||{},'UI.SAVE_SUCCESS')});await this.load();}};
 /** 복귀 시 원래 조작 버튼으로 포커스를 되돌린다. */
 private open=(dialog:State['dialog'])=>{this.origin=document.activeElement instanceof HTMLElement?document.activeElement:null;this.setState({dialog,message:''});};
 private close=()=>{this.props.onGuard(false,false);this.setState({dialog:null,exceptionCreate:false,exceptionCopy:false},()=>this.origin?.focus());};
 private startException=(copy=false)=>{if(!this.state.exceptionCanCreate)return;this.origin=document.activeElement instanceof HTMLElement?document.activeElement:null;this.setState({exceptionCreate:true,exceptionCopy:copy});};
 private closeException=()=>{if(this.state.exceptionCopy&&this.state.dialog){this.props.onGuard(false,false);this.setState({exceptionCreate:false,exceptionCopy:false});}else this.close();};
 private exceptionSaved=()=>{this.close();void this.load();};
 private deploymentFor=(r:Row)=>{const rows=this.state.deployment?.records.filter(e=>e.id===r[0]);return rows?.length===1&&(!rows[0].sample||this.props.port.review)?rows[0]:undefined;};
 private referenceFor=(row:Row)=>this.state.references.find(r=>r.apiId===row[0]);
 private searchExtra=(row:Row)=>{const ref=this.referenceFor(row);return ref?[ref.client,ref.scope,ref.extraction,ref.format,ref.policies]:[];};
 /** 기존 등록 관계는 상세 조회에만 사용한다. 등록/복사 후보의 저장 입력으로 재사용하지 않는다. */
 private renderReferences=(row:Row)=>{const r=this.referenceFor(row);return <section className="api-references" aria-label="API 참조 관계"><h3>등록 참조 관계</h3>{r?<dl className="reference-grid">{[['Client / 시스템·채널',r.client],['Scope',r.scope],['값 추출 항목',r.extraction],['요청 / 응답',r.format],['참조 정책 (실효 / 사용처)',r.policies]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||'—'}</dd></div>)}</dl>:<p>조회된 등록 참조 관계가 없습니다.</p>}</section>;};
 private applyHistory=(query:HistoryQuery)=>{const error=validateHistory(query);if(error){this.setState({historyError:error});return;}this.setState(s=>({historyQuery:query,historyDraft:query,historyError:'',historyRevision:s.historyRevision+1}),()=>{if(this.alive)void this.load();});};
 private applyTableSearch=()=>{const {history,historyDraft}=this.state;if(history&&historyDraft)this.applyHistory(historyDraft);else void this.load();};
 private openExcel=()=>{this.origin=document.activeElement instanceof HTMLElement?document.activeElement:null;this.setState({excelOpen:true});};
 private closeExcel=()=>{this.props.onGuard(false,false);this.setState({excelOpen:false},()=>this.origin?.focus());};
 private resetHistory=()=>{if(this.state.history){const draft=defaultHistory(this.state.history);this.setState(s=>({historyQuery:draft,historyDraft:draft,historyError:'',historyReset:s.historyReset+1,historyRevision:s.historyRevision+1}),()=>{if(this.alive)void this.load();});}};
 /** 목록 열이 원본 DTO의 일부만 보여줄 때 검색 열 인덱스도 함께 옮긴다. */
 private filtersFor=(screen:Screen,columns:readonly string[],map?:readonly number[]):ColumnFilter[]|undefined=>screen.filters?.map(filter=>{const column=map?map.indexOf(filter.column):filter.column;if(column<0||column>=columns.length)return null;return {...filter,column,label:columns[column]||filter.label};}).filter((filter):filter is ColumnFilter=>filter!==null);
 render(){
  const {screen,port,ReviewExcel}=this.props;const d=this.state.dialog;const history=this.state.history,query=this.state.historyQuery,historyDraft=this.state.historyDraft;
  const shown=history&&query?historyRows(this.state.rows,history,query):this.state.rows;
  const trade=screen.id==='transaction-logs',deployment=screen.id==='deployment-history',computed=trade||deployment||!!history;
  const displayRows=trade?shown.map(r=>transactionDisplay(r,history)):deployment?shown.map(r=>deploymentDisplay(r,this.deploymentFor(r),this.props.environment)):history?shown.map(r=>eventDisplay(r,history)):shown;
  const displayColumns=trade?transactionColumns:deployment?deploymentColumns:screen.columns;
  const listColumns=screen.listColumns??screen.columns;
  const inferredMap=screen.listColumns?.map(label=>screen.columns.indexOf(label));
  const tableColumns=computed?displayColumns:listColumns;
  const tableRows=computed?displayRows:this.state.rows;
  const tableColumnMap=computed?undefined:screen.listColumnMap??inferredMap;
  const identityDisplay=trade?transactionIdentity:0;
  const sourceFor=(row:Row):Row|undefined=>computed?shown.find(source=>source[0]===(row[identityDisplay]||'')):row;
  const metadataFor=(row:Row)=>{const source=sourceFor(row);return source?this.state.audit.get(source):undefined;};
  const edit=screen.editable&&port.review;const adapter=screen.id==='adapters'||screen.id==='adapters-tgt';const isDb=screen.id==='log-settings';const exceptionDetail=isDb&&d?.row&&d.row[0]!=='LOG-DEFAULT';const logs=screen.id==='log-settings'||screen.id==='log-settings-file';
  const baseFilters=this.filtersFor(screen,tableColumns,computed?undefined:tableColumnMap);
  const filters=isDb&&baseFilters?baseFilters.map(filter=>filter.column===1?{...filter,options:Array.from(new Set(this.state.rows.map(row=>row[1])))}:filter):baseFilters;
  const historyControls=history&&query&&historyDraft?<HistorySearch context={history} rows={this.state.rows} draft={historyDraft} confirmed={query} error={this.state.historyError} onChange={draft=>this.setState({historyDraft:draft,historyError:''})}/>:null;
  const historySearchFields=trade?[0,4,5,7,9,10]:screen.id==='auth-history'?[0,1,3,4]:screen.id==='admin-audit'?[0,1,4,5]:undefined;
  const historySearchExclude=trade?[6,8]:screen.id==='auth-history'?[2,5]:screen.id==='admin-audit'?[2,3]:undefined;
  return <div className={'component-group '+(trade?'transaction-history':history?'event-history':deployment?'deployment-history':'')}>
   <div hidden={!!d||this.state.exceptionCreate||this.state.excelOpen} className="list-region">
    {this.props.children?.(this.state.rows)}
    {(adapter||logs)&&<div className="tabs" role="tablist" aria-label="업무 구분">{(adapter?[['adapters','SRC Adapter'],['adapters-tgt','TGT Adapter']]:[['log-settings','DB 로그'],['log-settings-file','파일 로그']]).map(([id,label])=><button key={id} className={id===screen.id?'selected':''} role="tab" aria-selected={id===screen.id} onClick={()=>this.props.route(id)}>{label}</button>)}</div>}
    {screen.id==='log-settings'&&<p className="muted">공통 정책과 실제 등록된 예외만 표시합니다. 미등록 대상은 공통 정책을 상속합니다.</p>}
    {this.state.message&&<Feedback kind="success">{this.state.message}</Feedback>}
    {tableColumns.length>0?<RecordsTable
     actions={<span className="toolbar-action-group">
      {ReviewExcel&&<ExcelToolbar onFile={file=>{this.setState({excelFile:file.name});}}/>}
      {ReviewExcel&&new URLSearchParams(window.location.search).get('qa')==='1'&&<button onClick={this.openExcel}>Excel 계약 검토 (QA)</button>}
      {isDb&&this.state.exceptionCanCreate&&<button className="primary" onClick={()=>this.startException()}>＋ 예외 등록</button>}
      {edit&&<button className="primary" onClick={()=>this.open({mode:'create',row:null})}>＋ 신규 등록</button>}
     </span>}
     preferences={this.props.preferences} preferenceScreen={screen.id} className={trade?'transaction-table':''}
     storedFor={logRegistrationScreens.has(screen.id)?metadataFor:undefined}
     auditFor={managedAuditScreens.has(screen.id)?row=>this.state.audit.get(row):undefined}
     messages={this.props.messages} initialView={this.props.initialView} onViewChange={this.props.onViewChange} searchRevision={this.state.historyRevision} onSearch={this.applyTableSearch}
     onReset={history?this.resetHistory:undefined} searchExtra={screen.id==='apis'?this.searchExtra:undefined}
     identityColumn={identityDisplay} searchControls={historyControls} searchFields={historySearchFields} searchExclude={historySearchExclude} filters={filters} columns={tableColumns} rows={tableRows} columnMap={tableColumnMap}
     busy={this.state.busy} error={this.state.error}
     onOpen={row=>{const source=sourceFor(row);if(source)this.open({mode:'detail',row:source});}}
    />:<div className="panel list-panel"><div className="empty">표시할 목록열이 정의되어 있지 않습니다. 목록 조회 계약이 서버에 확정된 후 이용할 수 있습니다.</div></div>}
   </div>
   {this.state.excelFile&&<Feedback kind="warning">선택 파일: {this.state.excelFile} · 실제 XLSX 파싱 서비스 미연결 · 저장되지 않았습니다. <button onClick={()=>this.setState({excelFile:undefined})}>닫기</button></Feedback>}
   {this.state.excelOpen&&ReviewExcel?<ReviewExcel id={screen.id} onGuard={this.props.onGuard} requestLeave={this.props.requestLeave} onClose={this.closeExcel}/>:this.state.exceptionCreate?<DbLogException port={port.dbException} id={null} initialCopy={this.state.exceptionCopy} onGuard={this.props.onGuard} requestLeave={this.props.requestLeave} onClose={this.closeException} onSaved={this.exceptionSaved}/>:exceptionDetail?<DbLogException port={port.dbException} id={d!.row![0]} onGuard={this.props.onGuard} requestLeave={this.props.requestLeave} onClose={this.close} onSaved={this.exceptionSaved}/>:d&&<RecordPage
    readOnlyMetadata={d.mode==='detail'&&d.row&&(managedAuditScreens.has(screen.id)||logRegistrationScreens.has(screen.id))?<section className="record-audit"><h3>{logRegistrationScreens.has(screen.id)?'기록 저장 정보':'등록 및 수정 정보'}</h3><DetailFields fields={logRegistrationScreens.has(screen.id)?[['등록일시',storedValue(this.state.audit.get(d.row))]]:auditColumns.map((c,i)=>[c,auditValues(this.state.audit.get(d.row!))[i]] as const)}/></section>:undefined}
    customDetail={d.mode==='detail'&&d.row?(deployment?<DeploymentDetail row={d.row} evidence={this.deploymentFor(d.row)} environment={this.props.environment}/>:trade?<div><h3>거래 요약</h3><DetailFields fields={transactionColumns.map((c,i)=>[c,transactionDisplay(d.row!,history)[i]] as const)}/><h3>요청 및 응답 전문</h3><p className="muted">수신 요청, 최종 응답, TGT 송신·원본 응답 및 처리 단계의 조회 원천이 제공되지 않았습니다. 미저장과 미확인을 구분할 수 없어 임의 전문을 표시하지 않습니다.</p></div>:history?<DetailFields fields={screen.columns.map((c,i)=>[c,eventDisplay(d.row!,history)[i]] as const)}/>:undefined):undefined}
    messages={this.props.messages}
    reference={screen.id==='apis'&&d.row?this.renderReferences(d.row):screen.id==='log-settings'&&d.row?.[0]==='LOG-DEFAULT'?<DbLogPolicy onCopy={this.state.exceptionCanCreate?()=>this.startException(true):undefined} port={port.dbLog} onGuard={this.props.onGuard} requestLeave={this.props.requestLeave}/>:undefined}
    onOpenOperation={d.mode==='detail'&&d.row&&this.props.onOpenOperation?()=>this.props.onOpenOperation!(d.row!):undefined}
    key={d.mode} title={screen.title} columns={screen.columns} row={d.row} mode={d.mode} editable={edit}
    onClose={()=>this.props.requestLeave(this.close)} onGuard={this.props.onGuard} onMode={mode=>this.setState({dialog:{mode,row:d.row}})} onSave={this.save}
   />}
  </div>;
 }
}
