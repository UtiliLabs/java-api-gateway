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
export interface RecordPort {
  /** 참조 선택지 원천(다른 메뉴 목록). 권한 범위 안의 행만 제공한다. */
  lists(): Promise<Lists>;
  ids(screen: string): Promise<readonly string[]>;
  read(screen: string, id: string): Promise<RecordValues>;
  save(screen: string, previous: string | null, values: Values, revision: number): Promise<RecordResult>;
  act(screen: string, id: string, action: string, input: Values, reason: string, password: string): Promise<RecordResult>;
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
