import {headingLabel,stateLabel} from '../display-labels';
import {Message} from '../../messages/Message';
import {MessageMap,messageText,DraftError} from '../../messages/catalog';
import * as React from 'react';
import {Feedback} from '../feedback/Feedback';
import {RecordHeader} from './RecordHeader';
import {DetailFields} from './DetailFields';
import type {Row} from '../../api/ui-port';
interface Props {readOnlyMetadata?:React.ReactNode;customDetail?:React.ReactNode;onOpenOperation?:()=>void;messages?:MessageMap;reference?:React.ReactNode;title:string;columns:string[];row:Row|null;mode:'detail'|'create'|'edit'|'copy';editable:boolean;onClose:()=>void;onMode:(mode:'edit'|'copy')=>void;onSave:(values:Row)=>Promise<void>;onGuard:(dirty:boolean,saving:boolean)=>void}
/** 독립 상세/등록/수정/복사 페이지. 목록 표본 필드는 실제 저장 DTO가 아니다. */
export class RecordPage extends React.Component<Props,{values:string[];error:string;confirm:boolean;busy:boolean}>{
 private initial=this.props.columns.map((_,i)=>this.props.mode==='copy'&&i===0?'':this.props.row?.[i]||'');
 state={values:[...this.initial],error:'',confirm:false,busy:false};
 private heading:HTMLHeadingElement|null=null;
 componentDidMount(){this.heading?.focus();}
 /** 입력이 원래 값과 달라진 경우만 이탈 보호를 활성화한다. */
 private dirty=(values:string[])=>values.some((v,i)=>v!==this.initial[i]);
 private change=(i:number,value:string)=>{const values=[...this.state.values];values[i]=value;this.props.onGuard(this.dirty(values),false);this.setState({values});};
 private saving=false;
 private save=async()=>{if(this.saving||this.state.busy||!this.state.confirm)return;this.saving=true;this.props.onGuard(this.dirty(this.state.values),true);this.setState({busy:true,error:''});try{await this.props.onSave(this.state.values.map(v=>v.trim()))}catch(e){this.props.onGuard(this.dirty(this.state.values),false);this.setState({error:messageText(this.props.messages||{},e instanceof DraftError?e.messageId:'UI.SAVE_FAILED'),busy:false,confirm:false})}finally{this.saving=false}};
 render(){const detail=this.props.mode==='detail';const label={detail:'상세',create:'신규 등록',edit:'수정',copy:'복사등록'}[this.props.mode];return <section className="panel record-page" aria-label={`${this.props.title} ${label}`}><RecordHeader eyebrow={label} title={`${this.props.title} ${label}`} headingRef={n=>{this.heading=n}} actions={<button disabled={this.state.busy} onClick={this.props.onClose}>목록으로</button>}/><div className="record-body">{detail?(this.props.customDetail??<DetailFields fields={this.props.columns.map((c,i)=>[headingLabel(c),stateLabel(this.state.values[i],c)] as const)}/>):<form id="record-form" onSubmit={e=>{e.preventDefault();if(this.state.busy||this.state.confirm)return;if(this.state.values.some(v=>!v.trim())){this.setState({error:messageText(this.props.messages||{},'UI.REQUIRED')});return;}this.setState({confirm:true,error:''})}}><div className="form-grid">{this.props.columns.map((c,i)=><label key={c}>{c} <span className="required">*</span><input required readOnly={i===0&&this.props.mode==='edit'} disabled={this.state.busy||this.state.confirm} value={this.state.values[i]} onChange={e=>this.change(i,e.target.value)}/></label>)}</div></form>}{detail&&this.props.readOnlyMetadata}{detail&&this.props.reference}{this.state.error&&<Feedback kind="error">{this.state.error}</Feedback>}{this.state.confirm&&<div className="notice" role="status"><b><Message messages={this.props.messages} id="UI.SAVE_CONFIRM"/></b><p><Message messages={this.props.messages} id="UI.SAVE_DESCRIPTION"/></p><button onClick={()=>this.setState({confirm:false})} disabled={this.state.busy}>계속 편집</button> <button className="primary" disabled={this.state.busy} onClick={this.save}>확인 · 저장</button></div>}</div><footer className="record-footer">{!detail&&<button disabled={this.state.busy} onClick={this.props.onClose}>취소</button>}<div className="grow"/>{detail&&this.props.onOpenOperation&&<button onClick={this.props.onOpenOperation}>변경·적용 관리</button>}{detail&&this.props.editable&&<div className="record-actions"><button onClick={()=>this.props.onMode('copy')}>복사등록</button><button className="primary" onClick={()=>this.props.onMode('edit')}>수정</button></div>}{!detail&&!this.state.confirm&&<button className="primary" type="submit" form="record-form">저장 확인</button>}</footer></section>}
}
