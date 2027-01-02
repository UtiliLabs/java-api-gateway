/**
 * 거래 통계(04 U55·U59) 화면 계약. 서버는 거래 기록 저널을 DB에 일괄 적재하는 같은 transaction에서 시간 집계를
 * 갱신하고(거래별 DB 쓰기 없음, 유실·중복 없음), 밤마다 일·월 집계로 굴린다. 화면은 일별·월별·연별 집계만 조회하며 거래 원본은 [거래 로그 조회]에서 본다.
 * 통계 수집이 꺼져 있으면(jag.stats.enabled=false) 메뉴가 보이지 않는다.
 * 별도 '시스템 성능 통계'는 만들지 않는다: 처리량·응답시간·오류율은 이 통계로, Adapter 장애는 TGT/SRC 기준으로 보고,
 * CPU·Heap 이력은 대시보드의 관측 자료를 사용한다.
 *
 * 실시간 모니터링([대시보드])과의 경계(04 U57): 대시보드는 최근 5분~1시간의 실시간 관측과 최대 24시간의 이력으로
 * "지금 무슨 일이 있나"를 보고, 이 화면은 저장된 시간·일·월 집계로 "언제부터 얼마나"를 본다. 같은 값을 두 번 저장하지 않는다.
 */

/**
 * 조회 단위. 시간별은 시간 집계(보존 35일, 최대 7일 창), 일별은 일 집계, 월별은 월 집계, 연별은 월 집계를 더한 값이다.
 * 시간별은 폭주 시간·피크 TPS를 보기 위한 단위다(04 U60).
 */
export type StatPeriod = 'hour' | 'day' | 'month' | 'year';
/**
 * 나눠 볼 기준(집계 차원). 응답 코드는 거래별 상위 코드 외에는 '기타'로 묶어 저장한다.
 * Adapter는 두 가지로 본다(04 U79 §10): 역할 기준 = SRC 통신 설정(src)·TGT 통신 설정(tgt),
 * Adapter 기준(adapter) = 역할과 무관하게 그 Adapter가 SRC나 TGT로 관여한 거래(같은 거래가 SRC·TGT 두 Adapter 행에 모두 셈된다).
 * 통신 설정 차원 값은 불변 내부 키 'Adapter ID#설정 키'라서 설정명을 바꿔도 과거 집계가 끊기지 않는다. 화면은 현재 설정명으로 보인다.
 */
export type StatGroup = 'api' | 'src' | 'client' | 'tgt' | 'adapter' | 'node' | 'trigger' | 'outcome' | 'code';
/**
 * 처리 유형(고정 8종, 서버 enum). 응답 코드만으로는 "대상 시스템 오류"와 "게이트웨이가 막은 거래"를 구분할 수 없어
 * 거래 완료 시 게이트웨이가 판정한 유형을 함께 센다. 차단·제한(인증 거절·호출량 제한·차단·요청 검증 실패)은 TGT를 호출하지 않은 거래다.
 */
export type StatOutcome = 'OK' | 'TARGET_ERROR' | 'TIMEOUT' | 'UNKNOWN' | 'AUTH_REJECT' | 'LIMITED' | 'BLOCKED' | 'INVALID';

/** 거래 통계 조회 조건. 빈 값은 전체. */
export interface UsageQuery {
  period: StatPeriod;
  /** hour·day: YYYY-MM-DD · month: YYYY-MM · year: YYYY */
  from: string;
  to: string;
  group: StatGroup;
  api: string;
  src: string;
  client: string;
  tgt: string;
  /** Adapter ID(SRC·TGT 어느 쪽이든 이 Adapter가 관여한 거래). */
  adapter: string;
  /** 인스턴스 ID(게이트웨이 역할 노드). */
  node: string;
  /** 실행 계기(공통 코드 TRIGGER_TYPE 표시 이름: 요청 수신·메시지 수신·스케줄·수동·On-Demand·Polling·선행 거래 연계·재처리, 04 U89). */
  trigger: string;
  /** '' 전체 · 성공 · 실패 */
  result: '' | '성공' | '실패';
}

/** 집계 한 줄(기준 값별 또는 전체 합계). 응답시간 P95는 고정 구간 분포로 계산한 근삿값이다. */
export interface StatRow {
  key: string;
  name: string;
  total: number;
  success: number;
  fail: number;
  /** 실패 중 게이트웨이가 TGT 호출 전에 막은 건수(인증 거절·호출량 제한·차단·요청 검증 실패). */
  blocked: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
  inBytes: number;
  outBytes: number;
}
/** 기간 추이 한 칸(시간 `YYYY-MM-DD HH`·일·월·연). */
export interface StatTrend {
  label: string;
  success: number;
  fail: number;
}
/** 응답 코드 분포. */
export interface StatCode {
  code: string;
  meaning: string;
  count: number;
}
export interface UsageResult {
  summary: StatRow;
  trend: StatTrend[];
  /** 상위 목록으로 자르기 전 권한 범위 내 전체 그룹 수다. */
  groupCount: number;
  rows: StatRow[];
  codes: StatCode[];
  /** 집계에 들어간 마지막 시각(적재 주기만큼 늦게 반영, 기본 5초). */
  collectedUntil: string;
  /** 집계 한도를 넘어 '기타'로 묶인 조합이 있으면 안내. */
  overflow?: string;
  /**
   * 시간대별(0~23시) 합계. 시간 집계 보존(35일) 안의 시간별·일별 조회에만 있다(서버: hourly를 시각별로 GROUP BY).
   * 폭주 시간대·피크 TPS를 본다. 없으면 화면은 보존 기간 안내를 보인다.
   */
  hours?: readonly StatHour[];
}
/** 시간대 한 칸(0~23시) 합계. 하루 평균 = total ÷ days. */
export interface StatHour {
  hour: number;
  total: number;
  fail: number;
  /** 이 시각이 집계에 들어간 날 수(오늘은 지난 시각만 들어가므로 시각마다 다를 수 있다). */
  days: number;
}

/** 조건 선택지(현재 등록된 거래·Adapter·Client). */
export interface StatOptions {
  apis: readonly (readonly [string, string])[];
  srcs: readonly (readonly [string, string])[];
  clients: readonly (readonly [string, string])[];
  tgts: readonly (readonly [string, string])[];
  /** Adapter 기준 선택지 [Adapter ID, 이름]. srcs·tgts는 [통신 설정 키, 'Adapter ID · 설정명'] 이다. */
  adapters: readonly (readonly [string, string])[];
  nodes: readonly (readonly [string, string])[];
  /** 집계가 있는 가장 최근 일자(YYYY-MM-DD, 표시 시간대). 빠른 기간의 기준일(오늘 집계가 없으면 어제)을 정한다. */
  latestDay?: string;
}

/** 통계 조회 포트. 서버는 조회 기간·결과 행 수를 제한하고 원본 거래를 읽지 않는다. */
export interface StatisticsPort {
  /** 통계 수집 사용 여부(기동 설정 jag.stats.enabled). */
  enabled(): boolean;
  options(): Promise<StatOptions>;
  usage(q: UsageQuery): Promise<UsageResult>;
  /**
   * 현재 조건의 집계를 엑셀로 내려받는다. 서버가 같은 조건으로 다시 집계해 파일을 만든다
   * (브라우저가 보낸 표 값은 믿지 않는다). 권한(`statistics:export`)·기간 상한을 서버가 다시 검사한다.
   */
  exportUsage?(q: UsageQuery): Promise<{fileName: string; count: number}>;
}

/**
 * 빠른 기간(04 U55 보강). 단위별로 자주 보는 기간만 고르게 하고 그 밖의 기간은 직접 입력한다.
 * 일별: 최근 7·10·14일·1개월 / 월별: 최근 1·2·3·6·12개월 / 연별: 최근 1·2·3·5·10년. 모두 조회 상한 이내다.
 */
export interface StatPreset {
  key: string;
  label: string;
  days?: number;
  months?: number;
  years?: number;
}
