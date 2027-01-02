/** 서버의 추출기 종류와 위치를 한 단위로 다룬다. 바이트 위치는 0부터 센다. */
export interface ValueLocation {
  missing?:string;multiple?:string;
  unit?:'BYTE'|'CHAR'|null;namespace?:string|null;delimited?:{delimiter:string;index:number;escape?:string|null;quote?:string|null}|null;
  format:'HEADER'|'JSON'|'XML'|'FIXED'|'DELIMITED'|'TEXT'|'IDENTITY';location:string|null;charset:string|null;offset:number;length:number;
}
export interface ValueDocument {
  required?:string;override?:string;name:string;enabled:boolean;direction:string;valueType:string;description?:string;purposes:string[];secret:boolean;maxLength:number;selectors:ValueLocation[];
}
export interface ValueInput {code:string;revision?:number;document:ValueDocument}
export interface ValueDetail extends ValueInput {
  revision:number;appliedRevision?:number;edit:boolean;status:boolean;create:boolean;sync:boolean;delete:boolean;referenced:boolean;impact:{generation:number;trades:string[];more:boolean};
}
/** 내용 검증과 저장 사이의 정책·버전 변경을 서버가 재확인한다. 검증 자료를 임의로 재구성하지 않는다. */
export interface ValueEvidence {
  generation:number;checks:{decisionRequired:boolean;instantAllowed:boolean;digest:string}[];
}
/** 시험 입력은 등록 문서와 분리하며 가상 Header·Body를 결과에 포함하지 않는다. */
export interface SampleInput {headers:string;body:string;charset:string}
export interface SampleResult {
  digest:string;requiredMissing:boolean;candidates:{order:number;state:string;value?:string;selected:boolean}[];
}
/** 단건 등록은 파일 가져오기 권한과 분리한다. */
export interface ValueItemPort {
  read(code:string):Promise<ValueDetail>;
  sample(item:ValueInput,sample:SampleInput):Promise<SampleResult>;
  check(input:ValueInput):Promise<ValueEvidence>;
  save(input:ValueInput,evidence:ValueEvidence,reason:string,immediate:boolean,id:string):Promise<{message:string}>;
  retire(item:ValueDetail,reason:string,id:string):Promise<{message:string}>;
  result(id:string):Promise<boolean>;
}

/** 환경별 순서만 편집하며 미지정 SRC가 이를 상속한다. */
export interface GidEntry {item:string;enabled:boolean}
export interface GidInput {revision?:number;document:{entries:readonly GidEntry[]}}
export interface GidDetail extends GidInput {
  code:string;appliedRevision?:number;choices:readonly {code:string;name:string}[];edit:boolean;sync:boolean;
}
export interface GidPort {
  read():Promise<GidDetail>;
  sample(item:GidInput,sample:SampleInput):Promise<SampleResult>;
  check(input:GidInput):Promise<ValueEvidence>;
  save(input:GidInput,evidence:ValueEvidence,reason:string,immediate:boolean,key:string):Promise<{message:string}>;
  result(id:string):Promise<boolean>;
}
