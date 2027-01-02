/** 운영본과 작성본은 서버가 명시한 버전으로만 구분한다. */
export interface ChannelRef {adapter: string; channel: string}
export interface ChannelChoice extends ChannelRef {function: 'SERVER' | 'CLIENT'}
/** 발급자가 다른 동명 Scope를 구분한다. */
export interface ScopeReference {serverId:string; server:string; scope:string}
export interface Trade {
  requestValidation?:string|null;responseValidation?:string|null;
  requestAssignment?:string|null;responseAssignment?:string|null;
  requiredScope?: ScopeReference | null;
  name: string; enabled: boolean; sources: ChannelRef[]; target: ChannelRef; methods: string[];
  inboundPath: string; targetPath: string | null; timeoutMillis: number; transfer: string;
  requestBytes: number; responseBytes: number;
}
export interface TradeDetail {
  editPolicy: {required:boolean; instant:boolean};
  statusPolicy: {required:boolean; instant:boolean};
  code: string; revision: number; document: Trade; activeRevision: number | null; active: Trade | null;
  stage: string; approval: string | null; digest: string | null; owner: boolean; submittedBefore: boolean; referencesChanged: boolean;
  revalidations: {revision: number; cause: string; deployment: string; decidedAt: string; state: string}[] | null;
  edit: boolean; status: boolean; request: boolean; approve: boolean; discard: boolean; sync: boolean; assign: boolean;
}
export interface ApplyPreview {
  versions: string[]; canApprove: boolean; policyChanged: boolean;
  changes: {kind: string; code: string; before: number | null; after: number | null}[];
}
export type TradeAction = '저장 후 신청' | '저장 후 즉시 승인' | '신청' | '즉시 승인' | '초안 삭제' | '적용';
export interface TradeResult {status: string; approval?: string; digest?: string; deployment?: string | null; revision?: number}
/** 확인창에 표시한 거래·버전만 보낸다. 재조회나 권한 변경 시 자동 재실행하지 않는다. */
export interface TradePort {
  /** 현재 그룹들의 실효 결재 조건이다. 권한을 부여하지 않는다. */
  approval(): Promise<{required:boolean; instant:boolean}>;
  read(code: string): Promise<TradeDetail>;
  validations:import('./validation').OptionSearch;
  assignments:import('./validation').OptionSearch;
  scopes(keyword: string): Promise<ScopeReference[]>;
  channels(keyword: string): Promise<ChannelChoice[]>;
  preview(item: TradeDetail): Promise<ApplyPreview>;
  execute(action: TradeAction, code: string, document: Trade, item: TradeDetail | null, reason: string,
          preview?: ApplyPreview): Promise<TradeResult>;
}
