import type {CodeBook} from '../codes/code-book';

/**
 * 기능 모듈 단일 정의(04 U71). 한 제품·한 저장소를 단계적으로 완성하고, 설치마다 쓰는 기능만 켠다.
 *
 * - 서버는 이 빌드에 구현되어 있고 설치에서 끄지 않은 모듈 목록을 로그인 세션에 내려준다(`Session.modules`).
 *   끈 모듈은 Listener·Connection Pool·Consumer·스케줄 스레드를 만들지 않고, 관련 관리 API·엑셀·이관 요청을 거절한다.
 * - 화면은 같은 목록으로 메뉴·선택지를 숨긴다(숨김은 안내이고 인가·거절은 서버가 한다).
 * - API Gateway(HTTP/HTTPS)는 항상 켜져 있다. 나머지는 설치 설정 `jag.modules.enabled`(기본 GATEWAY만, Quick Start는 전체)로 켠다.
 *   설정이 적용된 모듈은 꺼도 설정을 지우거나 거래를 멈추지 않는다(`jag setup check`가 끄기를 거절하고, 기동 시에는 켠 채 경고).
 * 모듈을 추가할 때는 이 표에 메뉴·프로토콜·코드만 등록하고 화면 코드에 모듈 분기를 넣지 않는다.
 */
export type FeatureModule = 'GATEWAY' | 'TCP' | 'KAFKA' | 'RABBITMQ' | 'JOB' | 'FILE' | 'JDBC' | 'EDI';

interface ModuleSpec {
  readonly label: string;
  /** 개발·출시 단계(REQUIREMENTS 단계 1~6). 표시·문서용. */
  readonly stage: number;
  /** 이 모듈이 소유하는 메뉴(route id). */
  readonly menus?: readonly string[];
  /** 이 모듈이 소유하는 Adapter 프로토콜 코드(공통 코드 ADAPTER_PROTOCOL·PROTOCOL). */
  readonly protocols?: readonly string[];
  /** 모듈이 꺼지면 숨길 공통 코드 값(그룹 → 코드). */
  readonly codes?: Readonly<Record<string, readonly string[]>>;
  /** 켜려면 함께 켜져 있어야 하는 모듈. */
  readonly requires?: readonly FeatureModule[];
}
export const featureModules: Readonly<Record<FeatureModule, ModuleSpec>> = {
  GATEWAY: {label: 'API Gateway (HTTP/HTTPS)', stage: 1, protocols: ['HTTP', 'HTTPS']},
  TCP: {label: 'TCP 전문 중계', stage: 2, protocols: ['TCP'], codes: {TRIGGER_TYPE: ['POLLING'], JOB_TYPE: ['TCP_POLLING'], ALERT_EVENT: ['TCP_POLL_FAIL']}},
  KAFKA: {label: 'Kafka 연계', stage: 2, protocols: ['KAFKA']},
  RABBITMQ: {label: 'RabbitMQ 연계', stage: 2, protocols: ['RABBITMQ']},
  JOB: {
    label: '업무 실행·스케줄',
    stage: 3,
    menus: ['jobs', 'schedules', 'calendars', 'executions'],
    codes: {
      LOG_TARGET_KIND: ['JOB'], LOG_SOURCE: ['JOB'], TRADE_KIND: ['STAGED'], JOB_TYPE: ['TCP_POLLING'],
      TRIGGER_TYPE: ['SCHEDULE', 'MANUAL', 'ON_DEMAND', 'POLLING', 'CHAIN', 'RETRY'],
      ALERT_EVENT: ['TCP_POLL_FAIL', 'SCHEDULE_MISSED', 'RUN_OVERTIME', 'PREDECESSOR_DELAY', 'RECORD_ERRORS']
    }
  },
  FILE: {
    label: 'SFTP·로컬 파일 연계',
    stage: 4,
    requires: ['JOB'],
    protocols: ['SFTP', 'LOCAL_FILE'],
    codes: {RETRY_SCOPE: ['FAILED_FILES', 'CHK_ONLY'], JOB_TYPE: ['DB_TO_FILE', 'FILE_TO_DB', 'FILE_TO_FILE'], ALERT_EVENT: ['FILE_MISSING', 'FILE_SEND_FAIL'], KEY_USAGE: ['SSH_KEY', 'FILE_CREDENTIAL']}
  },
  JDBC: {
    label: 'DB(JDBC) 연계',
    stage: 5,
    requires: ['JOB'],
    protocols: ['JDBC'],
    codes: {RETRY_SCOPE: ['FAILED_RECORDS', 'SRC_UPDATE_ONLY'], JOB_TYPE: ['DB_TO_DB', 'DB_TO_SEND', 'DB_TO_FILE', 'FILE_TO_DB'], ALERT_EVENT: ['DB_FAIL', 'SRC_UPDATE_FAIL'], KEY_USAGE: ['DB_CREDENTIAL']}
  },
  // EDI는 파일 연계의 전문 형식이라 FILE(→ JOB)이 켜져 있어야 한다(FILE 없이 EDI만 켜지는 조합 금지).
  EDI: {label: 'EDI 전문 형식', stage: 6, requires: ['FILE'], codes: {FILE_FORMAT: ['EDI'], EDI_STANDARD: ['EDIFACT', 'X12']}}
};
export const allModules = Object.keys(featureModules) as FeatureModule[];

/**
 * 실제로 켜진 모듈(선행 모듈이 꺼지면 함께 꺼진다, 연쇄 포함). 목록이 없거나 확인할 수 없으면 서버 기본과 같은 GATEWAY만 켠다
 * (확인되지 않은 기능을 열지 않는다, 의견서 06). 서버는 로그인 세션에 항상 목록을 명시해 내려준다.
 */
export function effectiveModules(given?: readonly string[]): ReadonlySet<FeatureModule> {
  const on = new Set<FeatureModule>(given ? (given.filter(m => Object.prototype.hasOwnProperty.call(featureModules, m)) as FeatureModule[]) : []);
  on.add('GATEWAY');
  // 선행 모듈이 빠진 모듈을 더 바뀌지 않을 때까지 뺀다(예: JOB이 꺼지면 FILE, 그다음 EDI).
  for (let changed = true; changed; ) {
    changed = false;
    for (const m of [...on])
      if (featureModules[m].requires?.some(r => !on.has(r))) {
        on.delete(m);
        changed = true;
      }
  }
  return on;
}
/** 메뉴가 켜진 모듈에 속하는가(어느 모듈에도 속하지 않는 공통 메뉴는 항상 true). */
export function menuEnabled(route: string, on: ReadonlySet<FeatureModule>): boolean {
  const owner = allModules.find(m => featureModules[m].menus?.includes(route));
  return !owner || on.has(owner);
}
/** 프로토콜 코드가 켜진 모듈에 속하는가. */
export function protocolEnabled(code: string, on: ReadonlySet<FeatureModule>): boolean {
  const owner = allModules.find(m => featureModules[m].protocols?.includes(code));
  return !!owner && on.has(owner);
}
/**
 * 꺼진 모듈의 선택 값을 공통 코드에서 뺀다. 프로토콜 그룹은 프로토콜 소유 모듈로, 그 밖은 모듈의 codes 표로 판단한다.
 * 한 코드가 여러 모듈에 걸치면(예: DB → 파일은 JDBC·FILE) 모두 켜져 있어야 남는다.
 */
export function codesForModules(codes: CodeBook, on: ReadonlySet<FeatureModule>): CodeBook {
  const hide = new Map<string, Set<string>>();
  for (const m of allModules) {
    if (on.has(m)) continue;
    for (const [g, list] of Object.entries(featureModules[m].codes || {})) {
      const s = hide.get(g) || new Set<string>();
      list.forEach(c => s.add(c));
      hide.set(g, s);
    }
  }
  // 메시지 수신은 두 브로커 중 하나만 있어도 가능하다.
  if (!on.has('KAFKA') && !on.has('RABBITMQ')) {
    for (const group of ['TRIGGER_TYPE', 'TRADE_KIND'])
      hide.set(group, new Set([...(hide.get(group) || []), 'MESSAGE']));
  }
  const out: Record<string, CodeBook[string]> = {};
  for (const [g, items] of Object.entries(codes))
    out[g] = items.filter(c => !(hide.get(g)?.has(c.code)) && (!['ADAPTER_PROTOCOL', 'PROTOCOL'].includes(g) || protocolEnabled(c.code, on)));
  return out;
}
