/** 서버의 추출기 종류와 위치를 한 단위로 다룬다. 바이트 위치는 0부터 센다. */
export interface ValueLocation {
  unit?:'BYTE'|'CHAR'|null;format:'HEADER'|'JSON'|'FIXED';location:string|null;charset:string|null;offset:number;length:number;
}
export interface ValueDocument {
  name:string;enabled:boolean;direction:string;valueType:string;description?:string;purposes:string[];secret:boolean;maxLength:number;selectors:ValueLocation[];
}
export interface ValueInput {code:string;revision?:number;document:ValueDocument}
export interface ValueDetail extends ValueInput {
  revision:number;appliedRevision?:number;edit:boolean;status:boolean;create:boolean;sync:boolean;impact:{trades:string[];more:boolean};
}
/** 내용 검증과 저장 사이의 정책·버전 변경을 서버가 재확인한다. 검증 자료를 임의로 재구성하지 않는다. */
export interface ValueEvidence {
  generation:number;checks:{decisionRequired:boolean;instantAllowed:boolean;digest:string}[];
}
/** 단건 등록은 파일 가져오기 권한과 분리한다. */
export interface ValueItemPort {
  read(code:string):Promise<ValueDetail>;
  check(input:ValueInput):Promise<ValueEvidence>;
  save(input:ValueInput,evidence:ValueEvidence,reason:string,immediate:boolean,id:string):Promise<{message:string}>;
  result(id:string):Promise<boolean>;
}
