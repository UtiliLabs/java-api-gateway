/** 메뉴 표시 계약. 제품 route/action 및 서버 인가와 별개의 읽기·변경 모델이다. */
export interface MenuNode {id:string;name:string;kind:'screen'|'group';parent:string|null;order:number;visible:boolean;route:string|null;root:boolean;user:boolean;protected:boolean;references:number;revision:number;createdByName?:string;updatedByName?:string;createdBy:string;createdAt:string;updatedBy:string;updatedAt:string}
export interface MenuSnapshot {version:number;nodes:MenuNode[];permissions:readonly string[]}
export interface MenuFields {id:string;name:string;parent:string;order:number;visible:boolean}
export type MenuCommand={kind:'create'|'place'|'edit';fields:MenuFields;version:number}|{kind:'visibility';id:string;visible:boolean;version:number}|{kind:'delete';id:string;version:number};
export interface MenuPort {navigation():Promise<readonly MenuNode[]>;read():Promise<MenuSnapshot>;validate(command:MenuCommand):Promise<MenuSnapshot>;apply(command:MenuCommand):Promise<void>}
export class MenuError extends Error {constructor(readonly status:403|409|422,message:string){super(message);this.name='MenuError';}}
/** 검토/실제 연결의 공통 표시 변환. 미배치 업무는 탐색 트리에 나타나지 않는다. */
export function childrenOf(nodes:readonly MenuNode[],parent:string|null){return nodes.filter(n=>n.parent===parent&&(parent!==null||n.root)).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));}
export function visibleTree(nodes:readonly MenuNode[]):MenuNode[]{const out:MenuNode[]=[];const walk=(parent:string|null)=>{for(const n of childrenOf(nodes,parent))if(n.visible){out.push(n);if(n.kind==='group')walk(n.id);}};walk(null);return out;}
/** 목록은 숨김 항목도 포함하며 실제 탐색 순서를 따른다. 상위 그룹 이름은 전체 권위 트리에서 찾는다. */
export const menuRows=(nodes:readonly MenuNode[])=>{const ordered:MenuNode[]=[];const walk=(parent:string|null)=>{for(const n of childrenOf(nodes,parent)){ordered.push(n);if(n.kind==='group')walk(n.id);}};walk(null);ordered.push(...nodes.filter(n=>!ordered.some(o=>o.id===n.id)));return ordered.map(n=>[n.id,n.name,n.kind==='group'?'탐색 그룹':'업무 화면',n.root?'—':nodes.find(p=>p.id===n.parent)?.name||'미배치',String(n.order),n.visible?(n.protected?'표시 (보호)':'표시'):'숨김']);};
export const menuColumns=['메뉴 ID','메뉴 이름','유형','상위 그룹','순서','표시 여부'];
export const can=(s:MenuSnapshot|null,permission:string)=>!!s&&s.permissions.includes('menu.read')&&s.permissions.includes(permission);
/** 실제 서버의 미연결 기본 거부. 검토 대역을 참조하지 않는다. */
export const unavailableMenu:MenuPort={async navigation(){throw new Error('탐색 메뉴 API 미연결');},async read(){throw new Error('메뉴 조회 API 미연결');},async validate(){throw new Error('메뉴 검증 API 미연결');},async apply(){throw new Error('메뉴 변경 API 미연결');}};
