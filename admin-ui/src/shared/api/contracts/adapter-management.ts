/** Adapter 설정의 공통 식별 정보다. 운영 명령이나 인증 비밀은 전달하지 않는다. */
export interface Connector {host: string; port: number; scheme: string; clientCertificate: string}
interface ChannelBase {dashboardDefault?: boolean; key: string; name: string; enabled: boolean}
/** 추출 위치는 값 추출 관리에서 한 번만 지정한다. */
export interface TraceOption {code: string; name: string; gid: boolean; info: boolean}
/** 미연결은 미수집이다. */
export interface TraceBinding {field: string; item: string; storage: string}
export interface Receiver extends ChannelBase, Connector {
  traceBindings?: readonly TraceBinding[];
  function: 'SERVER'; httpVersion: string; maxBodyBytes: number; maxHeaderBytes: number; allowedNetworks: string[];
}
export interface Endpoint {id: string; enabled: boolean; base: string; priority: number; weight: number}
export interface Sender extends ChannelBase {
  function: 'CLIENT'; balance: string; connectMillis: number; readMillis: number; totalMillis: number;
  poolWaitMillis: number; connectionsPerServer: number; endpoints: Endpoint[];
}
export type Channel = Receiver | Sender;
export interface Adapter {dashboardHidden?: string[]; name: string; enabled: boolean; protocol: string; channels: Channel[]}
export interface AdapterDetail {
  code: string; revision: number; document: Adapter; edit: boolean; status: boolean; delete: boolean; sync?:boolean; referenced:boolean; applied:boolean;
  impact: {generation: number; trades: string[]; more: boolean};
}
export interface AdapterValidation {digest: string; generation: number; required?:boolean; instant?:boolean}
export interface AdapterReceipt {items: {revision: number; changed: boolean}[]; deployment: string | null; approval?:string}
/** 확인창을 열 때 사용한 운영 세대와 편집을 시작한 버전을 함께 전송한다. */
export interface AdapterPort {
  read(code: string): Promise<AdapterDetail>;
  connectors(): Promise<Connector[]>;
  traceOptions(): Promise<TraceOption[]>;
  validate(code: string, document: Adapter, revision?: number): Promise<AdapterValidation>;
  save(code: string, document: Adapter, reason: string, original: AdapterDetail | null, validation: AdapterValidation): Promise<AdapterReceipt>;
  retire(original: AdapterDetail, reason: string): Promise<AdapterReceipt>;
}
