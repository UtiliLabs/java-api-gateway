import type {RecordAuditMetadata} from '../../../shared/ui/tables/audit-columns';
/** W03 화면 전용 조회 모델. 현재 활성값과 미적용 후보를 분리한다. 서버 DTO/권한이 아니다. */
export const configurationRoutes = ['adapters', 'apis'] as const;
export type ConfigurationRoute = (typeof configurationRoutes)[number];
export const isConfigurationRoute = (id: string): id is ConfigurationRoute => configurationRoutes.some(r => r === id);
export interface ConfigurationListRow {
  readonly audit?: RecordAuditMetadata;
  readonly key: string;
  readonly id: string;
  readonly name: string;
  /** 활성 조회값. 신규 후보는 빈 값으로 두며 후보를 활성값으로 승격하지 않는다. */
  readonly activeFields: readonly string[];
  readonly candidateFields?: readonly string[];
  readonly protocol: string;
  readonly revision: number;
  readonly enabled: boolean;
  readonly candidateStatus: string;
  readonly syncStatus: string;
  readonly referenceSearch: readonly string[];
  readonly virtualStatus?: string;
  /** 거래 목록의 처리 방식(공통 코드 TRADE_KIND 표시 이름, 04 U89). 거래 목록이 아니면 비어 있다. */
  readonly tradeKind?: string;
}
export function displayRow(row: ConfigurationListRow): readonly string[] {
  return [
    row.id,
    row.name,
    ...row.activeFields,
    row.protocol,
    row.revision ? (row.enabled ? '사용' : '미사용') : '미적용',
    row.candidateStatus || '없음',
    row.syncStatus,
    ...(row.virtualStatus !== undefined ? [row.virtualStatus] : [])
  ];
}

/** 업무 열 뒤에 붙는 공통 상태 열. 처리 방식·가상 응답은 거래 등록 관리(모든 거래 한 목록)에서만 표시한다. */
export const stateColumns = (virtual: boolean) => [
  ...(virtual ? ['처리 방식'] : []),
  '프로토콜',
  '사용 상태',
  '진행 단계',
  '노드 적용',
  ...(virtual ? ['가상 응답'] : [])
];
export const configurationHidden=['노드','응답 제한 시간','진행 단계','노드 적용','가상 응답','등록자','수정자'];
