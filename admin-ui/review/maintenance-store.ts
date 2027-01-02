import type {MaintenancePort,MaintenanceInput,ControlChoice} from '../src/shared/api/contracts/maintenance';

/** 시안에서만 쓰는 점검 확인 자료. 예약과 취소는 시안 목록에만 반영한다. */
export function maintenanceStore(source:()=>Record<string,string[][]>,session:()=>void,has:(key:string)=>boolean,
  confirms:(value:string)=>boolean,current:(id:string)=>Readonly<Record<string,string>>|null):MaintenancePort {
  const rows=()=>source()['service-controls'];
  const saved=new WeakMap<string[],MaintenanceInput>();
  const candidates=(kind:string):ControlChoice[]=>{
    session();
    if (kind==='API') return has('apis:view')?source().apis.map(([code,name])=>({reference:{object:code},code,name})):[];
    if(kind==='ALL' || !has('adapters:view')) return [];
    return source()['adapter-channels'].filter(r=>r[5]===(kind==='SRC'?'수신':'송신')).map(r=>({
      code:r[1],name:r[3],reference:{object:r[1],channel:r[9],endpoint:kind==='ENDPOINT'?r[7]:undefined}
    }));
  };
  const selected=(input:MaintenanceInput)=>{
    const options=candidates(input.selection.kind);
    return input.selection.targets.map(t=>{
      const item=options.find(o=>o.reference.object===t.object && o.reference.channel===t.channel && o.reference.endpoint===t.endpoint);
      if(!item) throw Error('대상 변경');
      return item;
    });
  };
  const get=(id:string,state?:string,action='view')=>{
    session();
    const row=rows().find(r=>r[0]===id);
    if (!row || (state && row[5]!==state) || !has('service-controls:'+action)) throw Error('통제 상태와 권한을 확인하세요.');
    return row;
  };
  return {
    async targets(kind,text,size) {
      const result=candidates(kind).filter(t=>[t.code,t.name,t.reference.channel,t.reference.endpoint].join(' ').toLowerCase().includes(text.toLowerCase()));
      return {global:has('service-controls:edit'),items:result.slice(0,size),more:result.length>size};
    },
    async preview(input,previous) {
      if(previous) get(previous.id,'예약','edit');
      const targets=selected(input);
      const offset=input.zone==='UTC'?'Z':'+09:00';
      return {preview:{impact:{generation:1,targets,trades:targets.filter(t=>input.selection.kind==='API').map(t=>t.code)},
        period:{start:input.start+offset,end:input.end+offset,zone:input.zone}},overlapping:false,validationId:JSON.stringify(input)};
    },
    async reserve(input,validationId,password,previous) {
      if (!has('service-controls:edit') || !confirms(password) || validationId!==JSON.stringify(input) || input.start>=input.end)
        throw Error('점검 일시와 비밀번호를 확인하세요.');
      const target=selected(input).map(t=>[t.code,t.name].join(' · ')).join(', ')||'전체 Gateway';
      const id='CTL-'+String(1+Math.max(0,...rows().map(r=>Number(r[0].split('-')[1])||0))).padStart(3,'0');
      if(previous) get(previous.id,'예약','edit')[5]='취소';
      const row=[id,target,'점검 제한',input.start.replace('T',' '),input.end.replace('T',' '),'예약'];
      saved.set(row,input);rows().unshift(row);
      return id;
    },
    async read(id,draft) {
      const row=get(id,draft?'편집 저장':undefined);
      if(draft) get(id,'편집 저장','edit');
      const values=current(id);
      const data=saved.get(row);
      return {previous:row[5]==='예약' && has('service-controls:edit')?(data??{selection:{kind:'API',targets:[{object:row[1].split(' · ')[0]}]},
        start:row[3].replace(' ','T').slice(0,16),end:row[4].replace(' ','T').slice(0,16),zone:'ASIA_SEOUL',reason:values?.reason||'대상 시스템 정기 점검',response:{mode:'DEFAULT'}}):undefined,
        version:draft?id:undefined,revision:1,reason:data?.reason||values?.reason||'대상 시스템 정기 점검',zone:values?.zone||'Asia/Seoul',
        response:data?.response??(values?.response==='직접 설정'?{mode:'CUSTOM',body:values.message,status:Number(values.status)}:{mode:'DEFAULT'}),
        deletable:draft && has('service-controls:delete-draft'),
        cancellable:row[5]==='예약' && has('service-controls:operate')};
    },
    async inspect(id) {
      const row=get(id,'편집 저장','edit');
      return {preview:{impact:{generation:1,trades:[row[1]],targets:[{code:row[1].split(" · ")[0],name:row[1].split(" · ")[1],reference:{}}]},period:{start:row[3].replace(' ','T')+'+09:00',
        end:row[4].replace(' ','T')+'+09:00',zone:'Asia/Seoul'}},overlapping:false,validationId:id};
    },
    async schedule(id,version,validation,password) {
      const row=get(id,'편집 저장','edit');
      if (version!==id || validation!==id || !confirms(password)) throw Error('본인 확인이 필요합니다.');
      row[5]='예약';return id;
    },
    async cancel(id,_revision,reason,password) {
      if (!reason.trim() || !confirms(password)) throw Error('사유와 비밀번호를 확인하세요.');
      get(id,'예약','operate')[5]='취소';
    },
    async remove(id,version,reason) {
      if (id!==version || !reason.trim()) throw Error('삭제 대상을 확인하세요.');
      const row=get(id,'편집 저장','delete-draft');
      rows().splice(rows().indexOf(row),1);
    }
  };
}
