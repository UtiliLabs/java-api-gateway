import type {TablePreferenceContextValue} from '../../shared/ui/tables/table-preferences';
import type {MessageMap} from '../../shared/messages/catalog';
import * as React from 'react';
import {Screen} from './catalog';
import {UiPort} from '../../shared/api/ui-port';
import {ScreenPage} from './ScreenPage';
import {TableViewState} from '../../shared/ui/tables/RecordsTable';
import {recipientScreen} from '../../features/notifications/model/recipient-screen';
interface Props {preferences?:TablePreferenceContextValue;messages?:MessageMap;screen:Screen;port:UiPort;route:(id:string)=>void;onGuard:(dirty:boolean,saving:boolean)=>void;requestLeave:(action:()=>void)=>void}
/** 수신 대상과 발송 규칙은 독립 조회 상태를 갖고 하나의 메뉴에 속한다. 원천 인가와 발송 동작은 서버 경계에 둔다. */
export class NotificationPage extends React.Component<Props,{tab:'recipients'|'rules'}>{
 state:{tab:'recipients'|'rules'}={tab:'recipients'};
 private views:Partial<Record<'recipients'|'rules',TableViewState>>={};
 render(){const tab=this.state.tab;const screen=tab==='recipients'?recipientScreen:this.props.screen;return <ScreenPage key={tab} {...this.props} screen={screen} initialView={this.views[tab]} onViewChange={view=>{this.views[tab]=view}}>{()=> <div className="tabs" role="tablist" aria-label="알림 업무 구분">{(['recipients','rules'] as const).map(id=><button key={id} role="tab" aria-selected={tab===id} className={tab===id?'selected':''} onClick={()=>this.props.requestLeave(()=>this.setState({tab:id}))}>{id==='recipients'?'수신 대상':'발송 규칙'}</button>)}</div>}</ScreenPage>}
}
