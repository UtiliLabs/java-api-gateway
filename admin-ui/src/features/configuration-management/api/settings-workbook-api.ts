import {ApiFailure,route,type AdminHttp} from '../../../shared/api/http/admin-http';
import {encodeFile} from '../../../shared/api/http/file-encoding';
import {listParams,type ListSource} from '../../../shared/api/http/list-http';
import type {SettingsWorkbookPort,WorkbookLayout,WorkbookResult,WorkbookValidation} from '../../../shared/api/settings-workbook-port';


type Review = Omit<WorkbookValidation,'fileName'|'summary'>;
type Layout = WorkbookLayout & {maxBytes:number};

/** 기존 목록의 열 계약을 공유하고 지원 메뉴 외 경로는 서버에 보내지 않는다. */
export function settingsWorkbookApi(http:AdminHttp, menus:Readonly<Record<string,ListSource['fields']>>): SettingsWorkbookPort {
  const path = (menu:string) => {
    if (!Object.hasOwn(menus,menu)) throw Error('지원하지 않는 양식입니다.');
    return menu + '/workbook';
  };

/** 편집 양식은 검증한 원본을 저장 요청 때 다시 보낸다. 브라우저 저장소나 포트에 파일을 보관하지 않는다. */

  const layout = (menu:string) => http.get<Layout>(path(menu));
  const input = async (menu:string, file?:File|null) => {
    if (!file?.size || !file.name.toLowerCase().endsWith('.xlsx')) throw Error('XLSX 파일을 선택하세요.');
    const {maxBytes} = await layout(menu);
    if (file.size > maxBytes) throw Error(`업로드 가능한 크기는 ${maxBytes/1048576}MiB까지입니다.`);
    return encodeFile(file);
  };
  const saved = (ids:readonly string[],deployment?:string):WorkbookResult => ({
    state:'SAVED',candidateIds:ids,deployment,message:deployment?'저장하고 적용을 요청했습니다. 서버별 결과는 적용 이력에서 확인하세요.':'저장했습니다.'
  });
  return {
    available:true,
    supports:menu => Object.hasOwn(menus,menu),
    editUnavailable:() => '',
    layout,
    async download(menu,_environment,kind,_ids,query) {
      if (kind === 'EDIT' && !query) throw Error('목록을 먼저 조회하세요.');
      const params = query && kind === 'EDIT' ? listParams(menus[menu],query) : new URLSearchParams();
      const name = (await layout(menu)).title;
      return http.workbook(path(menu)+'/download',params,[kind],name+(kind === 'EDIT'?(menu==='service-controls'?' 편집 저장 자료':' 설정 전체'):' 신규 등록')+'.xlsx');
    },
    async validate(menu,_environment,file) {
      const result = await http.send<Review>('POST',path(menu)+'/validate',{file:await input(menu,file)},{recorded:false});
      if (!result) throw Error('검증 결과를 확인할 수 없습니다.');
      const count = (action:string) => result.changes.filter(row => row.action === action).length;
      return {...result,fileName:file.name,summary:{create:count('CREATE'),update:count('UPDATE'),unchanged:count('UNCHANGED'),
        errorRows:new Set(result.issues.map(i => [i.sheet,i.row].join('/'))).size}};
    },
    async downloadIssues(menu,validationId,file) {
      await http.workbook(path(menu)+'/issues',new URLSearchParams(),
        {file:await input(menu,file),validationId},'설정 검증 오류.xlsx');
    },
    async save(menu,_environment,validationId,requestId,reason,file,immediate=false) {
      let content:string;
      try { content = await input(menu,file); }
      catch (e) { return {state:'REJECTED',reason:'VALIDATION',error:e instanceof Error ? e.message : '파일을 확인하세요.'}; }
      try {
        const result = await http.send<{candidateIds:string[];approval?:string;deployment?:string;pendingApproval:boolean}>('POST',path(menu)+'/save',
          {file:content,validationId,reason,immediate},{requestId});
        if (!result) return {state:'UNKNOWN'};
        if (menu==='service-controls') return {state:'SAVED',candidateIds:result.candidateIds,
          message:'편집 자료를 저장했습니다. 목록에서 편집 저장 상태를 열어 점검을 예약하세요.'};
        if (!result.approval) return saved(result.candidateIds,result.deployment);
        return {state:'SAVED',candidateIds:result.candidateIds,approval:result.approval,deployment:result.deployment,
          message:result.pendingApproval?'승인을 신청했습니다.':result.deployment?
            '적용을 접수했습니다. 서버별 반영 결과는 설정 적용 이력에서 확인하세요.':'저장했습니다. 적용 대기 상태입니다.'};
      } catch (e) {
        if (!(e instanceof ApiFailure) || !e.status || e.status >= 500) return {state:'UNKNOWN'};
        return {state:'REJECTED',reason:e.status === 409 ? 'CONFLICT' : e.status === 403 ? 'FORBIDDEN' : 'VALIDATION',
          error:e.summary};
      }
    },
    async result(menu,_environment,requestId) {
      const receipt = await http.get<{done:boolean}>(route`changes/${requestId}`);
      return receipt.done ? {state:'SAVED',candidateIds:[],message:menu==='service-controls'?'편집 자료를 저장했습니다. 예약은 상세에서 진행하세요.':'저장 요청이 처리되었습니다. 신청 또는 적용 내역을 확인하세요.'} : {state:'UNKNOWN'};
    }
  };
}
