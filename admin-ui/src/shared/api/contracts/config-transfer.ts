/** 이관 패키지의 대상은 서버가 확인한 업무 식별자로 한정한다. */
export type TransferRef = import('./trade-candidate').ChannelChoice;
export interface TransferInput {
  file: string; renames:{from:TransferKey;code:string}[]; mappings: {from: TransferRef; to: TransferRef}[]; conflict: string;
}
export interface TransferInfo {id: string; source: string; destination: string; refs: TransferRef[]; keys:TransferKey[]}
export interface TransferCheck {kind: string; code: string; revision: number | null; digest: string; changed: boolean; approval: boolean; decisionRequired?:boolean; instantAllowed?:boolean}
export interface TransferReview {
  digest: string;
  preview: {generation: number; canApprove: boolean; items: {check: TransferCheck; active: unknown; latest: unknown; incoming: unknown}[]};
}
export interface TransferReceipt {
  id: string; result: {saved: {code: string; revision: number}[]; approval?: string; deployment?: string; pendingApproval?:boolean};
}
export interface TransferKey {kind: string; code: string}
export interface TransferChoice {key: TransferKey; name: string; revision: number}
export interface TransferRow {
  saved?: readonly {kind:string;code:string;revision:number}[];
  id: string; source: string; destination: string; created: string; status: string; direction: string;
  approval?: string; deployment?: string; pendingApproval?:boolean; packageId: string; available: boolean; digest: string; items: number; expires: string;
}
/** 원본 설정 조회와 파일 생성·내려받기를 분리한다. */
export interface TransferPort {
  options(kind: string, keyword: string): Promise<TransferChoice[]>;
  read(id: string): Promise<TransferRow>;
  create(destination: string, selected: Pick<TransferChoice,'key' | 'revision'>[], references: boolean): Promise<string>;
  inspect(input: TransferInput): Promise<TransferInfo>;
  validate(input: TransferInput): Promise<TransferReview>;
  save(input: TransferInput,review: TransferReview,reason: string,immediate: boolean): Promise<TransferReceipt>;
  download(id: string, maximumMiB: number): Promise<void>;
}
