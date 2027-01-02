import {statList} from '../../features/statistics/model/stat-columns';
import {statusList} from '../../features/dashboard/model/status-columns';
import type {UiPort} from '../../shared/api/ui-port';
import type {ColumnList} from '../../shared/ui/tables/column-layout';
import {auditColumns,managedAuditScreens,logRegistrationScreens} from '../../shared/ui/tables/audit-columns';
import {headingLabel} from '../../shared/ui/display-labels';
import {transactionColumns,transactionIdentity,transactionListHidden} from '../../features/history-query/model/transaction-display';
import {deploymentColumns,deploymentListHidden} from '../../features/deployment-history/model/deployment-display';
import {recipientScreen} from '../../features/notifications/model/recipient-screen';
import {menuColumns} from '../../features/menu-management/model/menu-contract';
import {catalogColumns} from '../../features/catalog-management/model/catalog-contract';
import {screens,screenTabs} from './catalog';

/** 일반 목록은 화면 정의를 그대로 사용한다. 행을 변환하는 목록은 표시 모델의 열을 함께 사용한다. */
export function mainList(screen:{id:string;columns:readonly string[]},port:UiPort) {
  const {id,columns}=screen;
  switch(id) {
    case 'transaction-logs':return {columns:transactionColumns,hidden:transactionListHidden};
    case 'deployment-history':return {columns:deploymentColumns,hidden:deploymentListHidden};
    case 'menu-management':return {columns:menuColumns,hidden:[]};
    case 'common-codes':case 'common-messages':return {columns:catalogColumns,hidden:[]};
    case 'instances':if(port.instanceSettings)return {columns:[...columns,'목표 버전','상태 보고일시','관리 대상'],hidden:[]};break;
    case 'sync-management':if(port.pendingDeployment)return {columns:['신청 ID','메뉴','설정 ID','이름','승인 구분','변경 사유','승인일시','상태'],hidden:[]};break;
    case 'apis':if(port.trades)return {columns:[...columns,'사용 상태','진행 단계'],hidden:[]};break;
    case 'executions':return {columns,hidden:['거래 코드','실행 인스턴스']};
    case 'schedules':return {columns,hidden:['캘린더','수정자']};
  }
  return {columns,hidden:[]};
}

/** 업무 데이터 요청 없이 등록 목록의 표시 계약만 메뉴 관리로 전달한다. 탭은 독립 경로를 쓴다. */
export function menuLists(route:string,port:UiPort,custom?:(id:string)=>ColumnList|undefined):ColumnList[] {
  if (!route) return [];
  if (route==='statistics') return [statList];
  if (route==='dashboard') {
    const columns=screens.find(s=>s.id===route)?.columns??[];
    return columns.length?[statusList(columns,false),statusList(columns,true)]:[];
  }
  const tabs=route==='notifications' ? [[recipientScreen.id,'수신 대상'],[route,'발송 규칙']] : screenTabs[route]??[[route,'']];
  return tabs.flatMap(([id,title])=>{
    const screen=id===recipientScreen.id?recipientScreen:screens.find(s=>s.id===id);
    if (!screen) return [];
    const own=custom?.(id);
    if (own) return [{...own,title:title||own.title}];
    const base=mainList(screen,port);
    if (!base.columns.length) return [];
    const audit=managedAuditScreens.has(id);
    const columns=[...base.columns,...(audit?auditColumns:logRegistrationScreens.has(id)?['등록일시']:[])];
    const ability=port.pages?.supports(id)?port.pages.ability(id):undefined;
    return [{route:id,title:title||screen.title,columns,identity:id==='transaction-logs'?transactionIdentity:0,
      hidden:[...base.hidden,...(audit?['등록자','수정자']:[])],
      blocked:columns.filter(c=>(id==='admin-accounts' && c==='직원명') || (ability && !ability.sortable.includes(headingLabel(c))))}];
  });
}
