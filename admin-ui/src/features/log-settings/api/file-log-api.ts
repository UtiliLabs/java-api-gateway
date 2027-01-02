import {route,type AdminHttp} from '../../../shared/api/http/admin-http';
import type {FileLogPort,FileLogDocument} from '../../../shared/api/contracts/file-log';
import {commands} from '../../configuration-management/api/value-item-api';

const path='file-log-policies';
function input({code,revision,document}:{code:string;revision?:number;document:FileLogDocument}) {
  const {kind,scope,target,enabled,level,file}=document;
  return {code,revision,document:{kind,scope,target,enabled,level,file}};
}

/** 파일 예외의 ID와 적용 대상 ID는 독립이다. 공통 행의 등록·삭제는 제공하지 않는다. */
export function fileLogApi(http:AdminHttp):FileLogPort {
  const api=commands(http,path);
  return {
    async read(code) {
      const row=await http.get<Awaited<ReturnType<FileLogPort['read']>>>(route`file-log-policies/${code}`);
      const common=row.document.scope==='ENV';
      return {...row,create:false,delete:!common&&row.delete,referenced:false,
        document:{...row.document,name:row.document.target??'환경 공통'}};
    },
    search:(scope,keyword)=>http.get(path+'/targets/search',new URLSearchParams({scope,keyword})),
    check:item=>api.check(input(item)),result:api.result,
    save:(item,...args)=>api.save(input(item),...args),
    async retire(item,reason,requestId) {
      const result=await http.send<{deployment?:string;items:{changed:boolean}[]}>('DELETE',route`file-log-policies/${item.code}`,
        {generation:item.impact.generation,reason},{revision:item.revision,requestId});
      if (!result?.items.some(row=>row.changed)) throw Error('삭제 결과를 확인하세요.');
      return {message:result.deployment?'삭제 적용을 요청했습니다. 적용 ID '+result.deployment:'삭제 요청을 처리했습니다.'};
    }
  };
}
