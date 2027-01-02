import {useState} from 'react';
import {ConfirmDialog} from '../dialogs/ConfirmDialog';
import {headingLabel} from '../display-labels';
import {choices,encodeColumns,type ColumnChoice,type ColumnList} from './column-layout';

interface Props {
  lists:readonly ColumnList[];
  initial:readonly string[];
  defaults?:readonly string[];
  admin?:boolean;
  busy?:boolean;
  cancel:()=>void;
  save:(value:string[],follow:boolean)=>void;
}

/** 메뉴 기본과 개인 컬럼에 같은 편집기를 쓴다. 저장 전까지 실제 목록과 검색·페이지 위치를 바꾸지 않는다. */
export function ColumnSettingsDialog({lists,initial,defaults=[],admin,busy,cancel,save}:Props) {
  const [index,selectList]=useState(0);
  const [selected,select]=useState('');
  const [layouts,set]=useState(()=>lists.map(l=>choices(l,initial)));
  const [edited,mark]=useState(new Set<number>());
  const [reset,restore]=useState(new Set<number>());
  const list=lists[index],items=layouts[index];
  const active=items.find(c=>c.name===selected)??items[0];
  const pos=items.indexOf(active);
  const write=(next:ColumnChoice[],inherit=false)=>{
    mark(new Set(edited).add(index));
    set(layouts.map((old,i)=>i===index?next:old));
    const flags=new Set(reset);
    if (inherit) flags.add(index); else flags.delete(index);
    restore(flags);
  };
  const patch=(row:ColumnChoice,change:Partial<ColumnChoice>)=>write(items.map(c=>
    c===row?{...c,...change}:change.sort?{...c,sort:''}:c));
  // 표시 중인 열을 옮길 때 숨긴 열은 건너뛰어 한 번의 클릭으로 실제 화면이 한 칸 바뀐다.
  const destination=(delta:number)=>{
    let target=pos+delta;
    while (active.visible && items[target] && !items[target].visible) target+=delta;
    return target;
  };
  const move=(delta:number)=>{
    const next=items.slice();
    next.splice(pos,1);
    next.splice(destination(delta),0,active);
    select(active.name);
    write(next);
    requestAnimationFrame(()=>document.querySelector('.column-layout .is-current')?.scrollIntoView({block:'nearest'}));
  };
  const valid=(c:ColumnChoice)=>!c.width || (/^[0-9]{2,3}$/.test(c.width) && +c.width>=64 && +c.width<=800);
  const commit=()=>save(layouts.flatMap((rows,i)=>{
    if (reset.has(i)) return [];
    if (!edited.has(i)) return initial.filter(line=>line.startsWith(lists[i].route+':',1));
    return encodeColumns(lists[i].route,rows);
  }),reset.has(0));
  const canSort=active.visible && !list.blocked.includes(active.name);
  return <ConfirmDialog title={admin?'기본 컬럼 설정':'컬럼 설정'} busy={busy}
    message={admin?'개인 설정이 없는 사용자의 목록에 적용됩니다.':'내 목록에만 적용됩니다.'}
    onCancel={cancel} onConfirm={commit} confirmLabel="저장" confirmDisabled={!edited.size || layouts.some(rows=>!rows.every(valid))}
    details={<div className="column-layout">
      {lists.length>1 && <div className="column-switch">{lists.map((l,i)=>
        <button type="button" key={l.route} aria-pressed={index===i} onClick={()=>{selectList(i);select('');}}>{l.title}</button>)}</div>}
      <div className="column-picker">
        <div className="column-heading"><strong>표시 {items.filter(c=>c.visible).length} / {items.length}</strong>
          <button type="button" onClick={()=>{write(choices(list,defaults),true);select('');}}>{admin?'설치 기본값 복원':'기본 컬럼 복원'}</button>
        </div>
        <div className="column-scroll" key={list.route}>{items.map(c=>{
          const fixed=c.name===list.columns[list.identity];
          const name=headingLabel(c.name);
          return <div key={c.name} className={c===active?'is-current':''}>
            <input type="checkbox" aria-label={name+' 표시'} checked={c.visible} disabled={fixed}
              title={fixed?'상세로 연결되는 필수 컬럼입니다.':undefined}
              onChange={()=>{select(c.name);patch(c,{visible:!c.visible,sort:''});}}/>
            <button type="button" aria-pressed={c===active} onClick={()=>select(c.name)}>{name}
              {fixed && <small>필수</small>}{c.sort && (c.sort==='A'?' ↑':' ↓')}{!valid(c)&&' · 너비 확인'}</button>
          </div>;
        })}</div>
      </div>
      <div className="column-options">
        <div className="column-heading"><strong>{headingLabel(active.name)}</strong>
          <div><button type="button" disabled={destination(-1)<0} onClick={()=>move(-1)} aria-label="위로 이동" title="위로 이동">↑</button>
          <button type="button" disabled={destination(1)>=items.length} onClick={()=>move(1)} aria-label="아래로 이동" title="아래로 이동">↓</button></div>
        </div>
        <label>너비 (px)<input type="number" min={64} max={800} placeholder="자동" value={active.width}
          aria-invalid={!valid(active)} onChange={e=>patch(active,{width:e.target.value})}/></label>
        {!valid(active)&&<small>64~800 사이의 정수를 입력하세요.</small>}
        {/* 머리글 맞춤의 자동은 내용 맞춤을 따른다. 내용 맞춤의 자동은 열 종류별 표준이다. */}
        {([['head','머리글 맞춤','내용 맞춤과 같게'],['align','내용 맞춤','열 종류에 맞게']] as const).map(([field,title,hint])=><div key={field} className="column-align-row">
          <div>{title}</div>
          <div className="column-switch" role="group" aria-label={title}>{([['','자동'],['L','왼쪽'],['C','가운데'],['R','오른쪽']] as const).map(([key,label])=>
            <button key={key} type="button" aria-pressed={active[field]===key} title={key?undefined:hint}
              onClick={()=>patch(active,{[field]:key})}>{label}</button>)}</div>
        </div>)}
        <div>기본 행 정렬</div>
        <div className="column-switch">{([['','없음'],['A','오름차순'],['D','내림차순']] as const).map(([key,label])=>
          <button key={key} type="button" disabled={!canSort} aria-pressed={active.sort===key}
            title={!canSort?(active.visible?'정렬을 지원하지 않는 열입니다.':'표시할 열을 선택하세요.'):undefined}
            onClick={()=>patch(active,{sort:key})}>{label}</button>)}</div>
        <small>{items.find(c=>c.sort)?.name ?? '목록 기본 순서'} {items.some(c=>c.sort==='A')?'↑':items.some(c=>c.sort==='D')?'↓':''}</small>
      </div>
    </div>}/>;
}
