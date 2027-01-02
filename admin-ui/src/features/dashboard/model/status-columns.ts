import type {ColumnList} from '../../../shared/ui/tables/column-layout';

/** 같은 상태 데이터라도 역할·Adapter 기준의 첫 열과 기본 표시 설정은 구별한다. */
export function statusList(columns:readonly string[],adapter:boolean):ColumnList {
  return {route:adapter?'dashboard-adapter':'dashboard-role',title:adapter?'Adapter 기준':'역할 기준',
    columns:adapter?['Adapter ID',...columns.slice(1)]:columns,identity:0,hidden:[],blocked:[]};
}
