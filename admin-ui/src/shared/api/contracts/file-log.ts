import type {OptionSearch} from './validation';
import type {ValueDetail,ValueEvidence} from './value-item';

/** 환경 공통만 일자별 보존과 총량을 가진다. 예외에서 직접 지정을 없앨 때는 INHERIT를 저장한다. */
export interface FileLogDocument {
  name:string;kind:'FILE';scope:'ENV'|'NODE'|'ADAPTER'|'';target:string|null;enabled:boolean;level:string;
  file?:{retentionDays:number;maxTotalBytes:number;maxFiles:number;compressed:boolean;cleanupTime:string;timezone:string}|null;
}
type Detail=Omit<ValueDetail,'document'>&{document:FileLogDocument};
type Input={code:string;revision?:number;document:FileLogDocument};

/** DB 로그와 같은 권한으로 동작하지만 파일 전용 입력만 전송한다. */
export interface FileLogPort {
  read(code:string):Promise<Detail>;
  search:OptionSearch;
  check(input:Input):Promise<ValueEvidence>;
  save(input:Input,evidence:ValueEvidence,reason:string,immediate:boolean,key:string):Promise<{message:string}>;
  result(key:string):Promise<boolean>;
  retire(item:Detail,reason:string,key:string):Promise<{message:string}>;
}
