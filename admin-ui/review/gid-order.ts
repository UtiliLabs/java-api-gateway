import type {GidEntry,GidInput,GidPort} from '../src/shared/api/contracts/value-item';
import {extractSample} from './policy-review-model';
import {fixtures} from './fixtures';
import {samplePolicy} from './policy-detail';
import {reviewEvents} from './review-events';

/** 단일 HTML에서만 쓰는 편집 버퍼다. 업무 서버 적용 성공으로 표시하지 않는다. */
export function reviewGidOrder(session:()=>void,has:(key:string)=>boolean):GidPort {
  const menu='value-extraction';
  const allowed=()=>has(menu+':edit') && has(menu+':request');
  let revision=0;
  let entries:readonly GidEntry[]=[];
  const choices=()=>{
    session();
    if (!has(menu+':view')) throw Error('조회 권한을 확인하세요.');
    return Object.values(reviewEvents.workbookItems?.()??{}).flatMap(item=>{
      if (item.route!==menu || !item.rev || !item.enabled || item.retired) return [];
      const row=fixtures[menu]?.find(r=>r[0]===item.id);
      const policy=item.policy??(row?samplePolicy(menu,row):undefined);
      return policy?.direction==='요청' && policy.fields.purpose==='거래 ID' && policy.fields.sensitivity!=='보호'?
        [{code:item.id,name:item.name,rules:policy.rules}]:[];
    });
  };
  const check=(input:GidInput)=>{
    const available=new Set(choices().map(o=>o.code));
    if (!allowed() || (input.revision??0)!==revision || input.document.entries.some(e=>!available.delete(e.item)))
      throw Error('변경된 후보를 다시 확인하세요.');
    const policy=reviewEvents.approvalFor?.(menu);
    return {generation:revision,checks:[{digest:JSON.stringify(input.document),decisionRequired:policy?.required??true,
      instantAllowed:has(menu+':approve') && !!policy?.instant}]};
  };
  return {
    async read() {return {code:'GID-DEFAULT',choices:choices(),edit:allowed(),sync:false,
      revision:revision || undefined,document:{entries}};},
    async sample(input,sample) {
      const digest=check(input).checks[0].digest;
      const headers:Record<string,string>=Object.create(null);
      const duplicates=new Set<string>();
      for (const line of sample.headers.split(/\r?\n/).filter(s=>s.trim())) {
        const colon=line.indexOf(':');
        const key=line.slice(0,colon).trim().toLowerCase();
        if (colon<1 || !/^[a-z0-9_-]+$/.test(key)) throw Error('헤더 이름과 값을 확인하세요.');
        if (key in headers) duplicates.add(key);
        headers[key]=line.slice(colon+1).trim();
      }
      const available=new Map(choices().map(c=>[c.code,c.rules]));
      let found=false;
      const candidates=input.document.entries.map((entry,i)=>{
        const rules=available.get(entry.item);
        const value=entry.enabled?extractSample({id:entry.item,rules},{headers,body:sample.body}).value:undefined;
        const valid=!!value && value.length<=100 && !/[\s\p{Cc}\p{Cf}]/u.test(value);
        const selected=valid && !found;
        found ||= valid;
        return {order:i+1,state:!entry.enabled?'미사용':valid?'일치':value?'GID 형식 오류':'누락',value:valid?value:undefined,selected};
      });
      if (duplicates.size) throw Error('중복 헤더는 서버에서 시험하세요.');
      return {digest,candidates,requiredMissing:false};
    },
    async check(input) {return check(input);},
    async save(input,evidence,reason,immediate) {
      const current=check(input);
      if (JSON.stringify(current)!==JSON.stringify(evidence) || !reason.trim() || (immediate && !current.checks[0].instantAllowed))
        throw Error('변경된 조건을 확인하세요.');
      entries=input.document.entries.map(row=>({...row}));
      revision++;
      return {message:'시안에 GID 후보 순서를 저장했습니다. 운영 적용은 서버에서 진행합니다.'};
    },
    async result() {return false;}
  };
}
