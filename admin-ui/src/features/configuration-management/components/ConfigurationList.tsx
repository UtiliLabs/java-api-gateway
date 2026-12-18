import type {TablePreferenceContextValue} from '../../../shared/ui/tables/table-preferences';
import * as React from 'react';
import {RecordsTable,TableViewState} from '../../../shared/ui/tables/RecordsTable';
import {ConfigurationListRow,displayRow} from '../model/configuration-list';
/** 공통 테이블의 검색·정렬·페이지·열 설정을 그대로 재사용하는 W03 단일 목록. */
export function ConfigurationList({columns,filters,rows,selected,onSelect,onOpen,initialView,onViewChange,environment,preferences,actions,searchControls}: {
 actions?:React.ReactNode;searchControls?:React.ReactNode;preferences?:TablePreferenceContextValue;environment?:string;columns:string[];filters?:React.ComponentProps<typeof RecordsTable>['filters'];rows:readonly ConfigurationListRow[];
 initialView?:TableViewState;onViewChange?:(view:TableViewState)=>void;selected:readonly string[];onSelect:(key:string,checked:boolean)=>void;onOpen:(key:string)=>void;
}){
 const byId=new Map(rows.map(r=>[r.id,r]));const virtual=rows.some(r=>r.virtualStatus!==undefined);
 return <RecordsTable actions={actions} searchControls={searchControls} preferences={preferences} preferenceEnvironment={environment} auditFor={r=>byId.get(r[0])?.audit} initialView={initialView} onViewChange={onViewChange} columns={[...columns,'프로토콜','사용 상태','변경 후보','노드 적용',...(virtual?['가상 응답']:[])]} filters={virtual?[...(filters||[]),{column:columns.length+4,label:'가상 응답',kind:'select',options:Array.from(new Set(rows.map(r=>r.virtualStatus||'미확인')))}]:filters}
 rows={rows.map(displayRow)} busy={false} error="" searchExtra={r=>{const row=byId.get(r[0]);return row?[...row.referenceSearch,...(row.candidateFields||[])]:[];}}
 selection={{isSelected:r=>selected.includes(byId.get(r[0])!.key),onChange:(r,checked)=>onSelect(byId.get(r[0])!.key,checked)}} onOpen={r=>onOpen(byId.get(r[0])!.key)}/>;
}
