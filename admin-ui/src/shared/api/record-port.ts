import type {Lists, Values} from '../ui/forms/record-spec';

/**
 * 명세 기반 공통 등록·조치 포트. 메뉴별 관리 API(02 공통 관리 API prefix/method)의 화면 측 경계이며
 * 실제 서버 연결 전에는 unavailableRecords가 기본 거부한다. 검토 대역은 review/record-store가 구현한다.
 */
export interface RecordValues {
  values: Values;
  revision: number;
}
export interface RecordResult {
  message: string;
  /** 일회 표시값(새 Secret 등). 화면을 닫으면 폐기하며 다시 조회할 수 없다. */
  oneTime?: {label: string; value: string};
  /** 결과 표(시험·검증 결과 등). */
  result?: readonly (readonly [string, string])[];
  tone?: 'success' | 'warning';
  /** 대상이 목록에서 사라지는 조치(삭제·폐기). 상세가 닫히므로 결과 문구를 목록 상단 안내로 넘긴다. */
  removed?: boolean;
}
/** 저장에 이어 처리할 승인 단계(04 U54). */
export type SaveFollowUp = 'request' | 'instant';
export interface RecordPort {
  /** 참조 선택지 원천(다른 메뉴 목록). 권한 범위 안의 행만 제공한다. */
  lists(screen?: string): Promise<Lists>;
  /** 조치 확인창을 연 행의 버전이다. 새로 조회한 버전으로 바꾸지 않는다. */
  revisionOf?(row: readonly string[]): number | undefined;
  /** 현재 사용자와 적용본에 귀속된 조치 입력값만 돌려준다. */
  actionDefaults?(screen: string, id: string, action: string): Values;
  /** 현재 권한으로 열 수 있는 결재 경로다. 승인을 생략해도 별도 적용이 필요할 수 있다. */
  approvalFor?(screen: string): {required: boolean; instant: boolean; separateApply: boolean};
  ids(screen: string): Promise<readonly string[]>;
  read(screen: string, id: string): Promise<RecordValues>;
  /**
   * 저장. 승인 대상 메뉴는 변경 후보 저장이며, followUp을 주면 같은 요청 안에서 이어서 처리한다(04 U54).
   * - 'request': 저장 후 바로 승인 신청(관리 메뉴는 서버가 시스템 승인 기록 후 바로 반영, 04 U102).
   * - 'instant': 저장 후 즉시 승인. 대상 메뉴의 저장·신청·승인 권한이 있을 때만 허용하며 이력은 '즉시 승인'으로 남는다.
   * 운영 반영은 어느 경우든 별도 [동기화]다.
   */
  save(screen: string, previous: string | null, values: Values, revision: number, followUp?: SaveFollowUp, copyFrom?: string): Promise<RecordResult>;
  /** files: 파일 칸의 내용(칸 키 → 파일). 서버는 형식·크기·수식·매크로를 다시 검사한다. */
  act(screen: string, id: string, action: string, input: Values, reason: string, password: string, files?: Readonly<Record<string, File>>, revision?: number): Promise<RecordResult>;
}
export class RecordPortError extends Error {
  constructor(
    readonly status: 403 | 409 | 422 | 503,
    message: string
  ) {
    super(message);
    this.name = 'RecordPortError';
  }
}
const unavailable = async (): Promise<never> => {
  throw new RecordPortError(503, '관리 API가 아직 연결되지 않았습니다.');
};
export const unavailableRecords: RecordPort = {lists: unavailable, ids: unavailable, read: unavailable, save: unavailable, act: unavailable};
