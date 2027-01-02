import type {RecordsTableProps} from './records-table-contract';
import {hiddenByDefault,tableColumns,unsortable} from './table-rows';

/** 목록이 소유한 열만 편집한다. 행 값, 업무 권한, 검색 조건을 설정에 담지 않는다. */
export interface ColumnList {
  route:string;
  title:string;
  columns:readonly string[];
  identity:number;
  hidden:readonly string[];
  blocked:readonly string[];
}
export interface ColumnChoice {
  name:string;
  visible:boolean;
  align:''|'L'|'C'|'R';
  width:string;
  sort:''|'A'|'D';
}

/** 검색·상세의 원래 인덱스를 바꾸지 않고 표시 순서만 만든다. 삭제된 열은 무시한다. */
export function choices(list:ColumnList, saved:readonly string[]=[]):ColumnChoice[] {
  const entries=new Map<string,ColumnChoice>();
  const prefix=list.route+':';
  let sorted=false;
  for (const line of saved) {
    if (typeof line!=='string' || !line.startsWith(prefix,1)) continue;
    const [name,align,width,sort]=line.slice(prefix.length+1).split('|');
    if (!list.columns.includes(name) || entries.has(name)) continue;
    const visible=line[0]==='+' || name===list.columns[list.identity];
    const direction:ColumnChoice['sort']=visible && !sorted && !list.blocked.includes(name) && (sort==='A'||sort==='D') ? sort : '';
    entries.set(name,{name,visible,sort:direction,align:align==='L'||align==='C'||align==='R'?align:'',
      width:/^[0-9]{2,3}$/.test(width) && +width>=64 && +width<=800?width:''});
    sorted ||= !!direction;
  }
  for (const [i,name] of list.columns.entries()) if (!entries.has(name))
    entries.set(name,{name,visible:i===list.identity || !list.hidden.includes(name),align:'',width:'',sort:''});
  return [...entries.values()];
}

/** 탭 경로와 실제 열 이름을 함께 저장하므로 같은 이름의 다른 목록을 변경하지 않는다. */
export function encodeColumns(route:string,items:readonly ColumnChoice[]) {
  return items.map(c=>(c.visible?'+':'-')+route+':'+[c.name,c.align,c.width,c.sort].join('|'));
}

/** 목록의 현재 정의와 서버 정렬 허용 목록으로 개인 설정의 표시 경계를 만든다. */
export function tableList(p:RecordsTableProps):ColumnList {
  const columns=tableColumns(p);
  return {route:p.preferenceScreen ?? p.preferences?.screen ?? 'list',title:'',columns,
    identity:p.identityColumn??0,hidden:hiddenByDefault(p).map(i=>columns[i]),blocked:unsortable(p)};
}

/** 저장된 순서·맞춤과 초기 행 정렬을 실제 목록 인덱스로 변환한다. */
export function columnState(p:RecordsTableProps,personal?:readonly string[]) {
  const list=tableList(p);
  const items=choices(list,personal??p.preferences?.columnDefaults);
  const sorted=items.find(c=>c.sort);
  return {hidden:items.filter(c=>!c.visible).map(c=>list.columns.indexOf(c.name)),
    order:encodeColumns(list.route,items),followColumns:!personal,
    sort:sorted?list.columns.indexOf(sorted.name):-1,asc:sorted?.sort!=='D'};
}

/** 현재 행 데이터의 원래 열 번호를 유지하므로 선택·링크·정렬·엑셀은 같은 값을 사용한다. */
export function visibleIndices(p:RecordsTableProps,state:{hidden:readonly number[];order?:readonly string[]}) {
  const list=tableList(p);
  return choices(list,state.order).map(c=>list.columns.indexOf(c.name)).filter(i=>!state.hidden.includes(i));
}

/** 선택한 너비와 맞춤만 표준 스타일에 덧씌운다. 자동은 원래 열의 표준을 그대로 따른다. */
export function columnStyle(item?:ColumnChoice):import('react').CSSProperties {
  const width=item?.width?Number(item.width):undefined;
  const textAlign=item?.align==='C'?'center':item?.align==='L'?'left':item?.align==='R'?'right':undefined;
  return {textAlign,width,minWidth:width,maxWidth:width};
}

/** 열 너비만 머리글에 공유한다. 개인·메뉴의 내용 맞춤은 본문에만 적용한다. */
export function headingStyle({width,minWidth,maxWidth}:import('react').CSSProperties):import('react').CSSProperties {
  return {width,minWidth,maxWidth};
}
