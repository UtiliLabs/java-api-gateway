import type {ExcelPort} from '../excel-port';
import {listParams,type ListSource} from './list-http';
import {route,type AdminHttp} from './admin-http';

/** 목록 조회에 쓰인 필드 매핑을 그대로 적용한다. 화면의 현재 페이지 ID와 행 데이터는 전송하지 않는다. */
export function listReportApi(http:AdminHttp,sources:Readonly<Record<string,ListSource>>): ExcelPort {
  const supports = (menu:string) => Object.hasOwn(sources,menu);
  return {
    available:true,
    supports,
    async exportList(menu,columns,_ids,reason,_projected,query,signal) {
      if (!supports(menu) || !query) throw Error('목록 조회를 마친 뒤 내려받으세요.');
      const params = listParams(sources[menu].fields,query);
      return http.workbook(route`reports/${menu}`,params,{columns,reason},'JAG_'+menu+'.xlsx',signal);
    }
  };
}
