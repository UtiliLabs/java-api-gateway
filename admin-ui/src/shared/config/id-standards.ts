/**
 * 등록 ID 명명 표준(02 §3.7 · 04 U31 · U97). 메뉴(대상 유형)별 **추천 형식**·예시·다음 번호 제안을 한곳에서 정의하고
 * 모든 등록 화면(단건·복사등록·엑셀)이 같은 규칙을 사용한다.
 *
 * 추천과 강제의 경계(04 U97)
 * - 형식(유형 코드-시스템 코드-번호 등)은 **추천**이다. 현장마다 기존 체계가 있으므로 다른 형식도 저장한다(화면은 '추천 형식과 다름' 안내만).
 * - 강제는 안전 최소한만: 허용 문자(영문·숫자·- _ . :)·길이 2~64자·공백/제어문자 금지(ID가 URL·로그·토큰·파일명에 그대로 쓰이므로),
 *   대소문자 무시 중복 금지, 등록 후 변경 불가. 서버도 이 최소 규칙만 다시 검증한다.
 * - 시스템이 만드는 ID(신청·적용·실행·감사·이관·통제·메뉴)는 자동 부여이며 입력 대상이 아니다.
 *
 * 추천 형식의 원칙
 * - 영문 대문자·숫자·하이픈(-)을 권장한다(Scope·로그인 ID는 소문자 관례).
 * - 업무 대상은 "시스템 코드"(공통 코드 SYSTEM_CODE, 영문 대문자 2~4자)를 포함해 어느 시스템 것인지 ID만 보고 알 수 있게 한다.
 * - 일련번호는 자릿수를 고정(001, 0001)해 정렬·검색이 어긋나지 않게 한다.
 * - 이력·신청·토큰처럼 시스템이 만드는 ID는 자동 부여하며 사용자가 입력하지 않는다.
 * - 등록 후 ID는 변경할 수 없다(참조·이력 보존). 이름은 언제든 바꿀 수 있다.
 */
export interface IdStandard {
  /** 입력 칸 이름(목록 첫 열 이름과 같다). */
  readonly label: string;
  /** 입력 칸 아래 한 줄 형식(짧게). 자세한 설명은 rule(화면 도움말)에 둔다. */
  readonly format: string;
  readonly pattern: RegExp;
  /** 입력 칸 예시(placeholder). */
  readonly example: string;
  /** 구성 규칙 설명. 입력 칸에는 보이지 않고 [도움말] 패널에 보인다. */
  readonly rule: string;
  /** 다음 일련번호 제안: 같은 접두어의 최대 번호 + 1. 접두어를 입력에서 정한다. */
  readonly sequence?: {
    readonly prefix: (value: string) => string | null;
    readonly digits: number;
    /** 접두어가 하나로 고정(ALT- 등)이라 빈 칸에서도 다음 번호를 제안할 수 있다. */
    readonly fixed?: boolean;
  };
  /** 올바른 ID를 사람이 읽는 뜻으로 풀어 쓴다(입력 칸 아래 한 줄). 예: SAH-ORD-001 → 수신 · HTTP · ORD 1번 */
  readonly explain?: (value: string) => string;
  /** 시스템 자동 부여(사용자 입력 없음). */
  readonly auto?: boolean;
}

const seq = (re: RegExp, digits: number) => ({
  prefix: (v: string) => re.exec(v.toUpperCase())?.[1] ?? null,
  digits
});
/**
 * 유형 코드(ID 맨 앞 3자) → 뜻. 화면 아래 한 줄 풀이·[도움말]·매뉴얼의 ID 읽는 법에 쓴다.
 * 운영자가 발급하는 ID는 모두 "유형 코드-시스템(업무) 코드-번호 3자리"로 통일한다(04 U50).
 * 시스템 코드는 공통 코드 SYSTEM_CODE와 같게 쓰고, 여러 시스템에 공통으로 쓰는 설정은 COM을 쓴다.
 */
export const typeNames: Readonly<Record<string, string>> = {
  ADH: 'Adapter · HTTP/HTTPS', ADT: 'Adapter · TCP', ADK: 'Adapter · Kafka', ADR: 'Adapter · RabbitMQ',
  ADS: 'Adapter · SFTP', ADL: 'Adapter · 로컬 디렉터리', ADJ: 'Adapter · JDBC',
  SEC: '접속 비밀(DB·파일 서버·SMTP 계정, SSH 키)', DRV: 'JDBC Driver',
  TRX: '거래', VAL: '값 검증 규칙', FWD: '값 설정·전달 정책', RSP: '응답 코드 관리 변환', TRF: '호출량·부하 관리',
  TMO: '처리(타임아웃·재시도) 정책', HLC: '연결 상태 검사(Health) 정책', ASY: '비동기 처리 정책',
  ATH: '인증 서버', TKN: '토큰 발급 정책', IDP: '업무 IdP 연계', KEY: '서명 키', CRT: 'TLS 인증서', CLI: 'Client(호출 시스템)', ALT: '알림 규칙',
  CTL: '서비스 통제', REQ: '거래 신청', DEP: '설정 적용', PKG: '설정 이관 묶음'
};
/** 알림 이벤트 분류 코드. */
const alertNames: Readonly<Record<string, string>> = {
  HLT: '연결·Health 장애', ERR: '오류율 증가', AUT: '인증·보안', LOG: '로그 적체', CRT: '인증서 만료', CAP: '용량·자원', SYN: '설정 적용',
  JOB: '처리 단계 실행', SCH: '스케줄 실행'
};
/** 시스템(업무) 코드 표시. COM은 여러 시스템 공통. */
const sysName = (c: string) => (c === 'COM' ? '공통' : `시스템 ${c}`);
/** "유형-시스템-번호" 형식 ID 풀이(예: VAL-ORD-001 → 값 검증 규칙 · 시스템 ORD · 1번). */
const explainTyped = (v: string) => {
  const m = /^([A-Z]{3})-([A-Z]{2,4})-(\d{3})$/.exec(v);
  return m && typeNames[m[1]] ? `${typeNames[m[1]]} · ${m[1] === 'ALT' ? alertNames[m[2]] || m[2] : m[1] === 'KEY' ? '용도 ' + m[2] : sysName(m[2])} · ${Number(m[3])}번` : '';
};
/**
 * "유형 코드-시스템(업무) 코드-번호 3자리" 표준을 만든다.
 * @param types 허용 유형 코드(여럿이면 유형 선택에 따라 정해짐)
 * @param middle 가운데 코드 패턴(기본: 시스템 코드 2~4자 또는 COM)
 */
const typed = (label: string, types: readonly string[], example: string, rule: string, middle = '[A-Z]{2,4}'): IdStandard => ({
  label,
  format: `${types.join('·')}-시스템 코드-번호 3자리`,
  pattern: new RegExp(`^(${types.join('|')})-${middle}-\\d{3}$`),
  example,
  rule,
  sequence: seq(new RegExp(`^((?:${types.join('|')})-${middle})(?:-|$)`), 3),
  explain: explainTyped
});

/** Adapter 프로토콜 계열 → ID 셋째 글자(04 U79: AD + 프로토콜). HTTP와 HTTPS는 같은 계열(TLS는 통신 설정)이라 ID가 바뀌지 않는다. */
export const protocolLetter: Readonly<Record<string, string>> = {HTTP: 'H', HTTPS: 'H', TCP: 'T', KAFKA: 'K', RABBITMQ: 'R', SFTP: 'S', LOCAL_FILE: 'L', JDBC: 'J'};
/**
 * Adapter ID 앞 세 글자(유형 코드) = AD + 프로토콜 글자(04 U79). SRC/TGT 방향은 ID에 넣지 않는다:
 * 역할은 거래가 고른 통신 설정이 정한다. EDI는 전문 형식이라 따로 약자가 없다.
 * @param protocol 프로토콜 계열 코드(HTTP·HTTPS·TCP·KAFKA·RABBITMQ·SFTP·LOCAL_FILE·JDBC)
 */
export const adapterTypeCode = (protocol: string) => (protocolLetter[protocol.toUpperCase()] ? 'AD' + protocolLetter[protocol.toUpperCase()] : '');
/** Adapter ID 풀이(예: ADH-ACC-0001 → Adapter · HTTP/HTTPS · 시스템 ACC · 1번, ADH-0001 → Adapter · HTTP/HTTPS · 1번). 이전 형식(SAH-ORD-001 등)은 '이전 형식 ID'로 읽는다. */
const explainAdapter = (v: string) => {
  const r = /^(AD[HTKRSLJ])-([A-Z]{2,4})-(\d{4})$/.exec(v);
  if (r) return `${typeNames[r[1]]} · ${sysName(r[2])} · ${Number(r[3])}번`;
  const m = /^(AD[HTKRSLJ])-(\d{4})$/.exec(v);
  if (m) return `${typeNames[m[1]]} · ${Number(m[2])}번`;
  return /^[ST]A[HKRTDSL]-[A-Z]{2,4}-\d{3}$/.test(v) ? '이전 형식 ID · 그대로 유효하며 참조는 내부 키로 유지' : '';
};

export const idStandards: Readonly<Record<string, IdStandard>> = {
  adapters: {
    label: 'Adapter ID',
    format: 'AD+프로토콜-시스템 코드-번호 4자리',
    pattern: /^AD[HTKRSLJ]-[A-Z]{2,4}-\d{4}$/,
    example: 'ADH-ACC-0001',
    rule: '추천 형식: AD(Adapter) + 프로토콜 한 글자(H=HTTP/HTTPS, T=TCP, K=Kafka, R=RabbitMQ, S=SFTP, L=로컬 디렉터리, J=JDBC) + 상대 시스템 코드(예: ACC 계좌 서버) + 번호 4자리. 예: 계좌 서버와 HTTP로 통신하는 Adapter → ADH-ACC-0001. 앞부분(ADH-ACC)까지 입력하면 다음 번호를 제안합니다. 수신·송신 구분은 ID에 넣지 않습니다(통신 설정이 정함). 추천 형식은 강제가 아니며, 회사 체계에 맞는 다른 ID(예: ADH-0001, ERP_GW_01)도 허용 문자·길이만 지키면 저장됩니다. 엑셀 신규 행은 ID를 ADH-ACC처럼 앞부분까지 적으면 그 다음 번호를, 비우거나 NEW-1로 적으면 AD+프로토콜-번호 4자리를 저장할 때 발급합니다.',
    sequence: seq(/^(AD[HTKRSLJ]-[A-Z]{2,4})(?:-|$)/, 4),
    explain: v => explainAdapter(v)
  },
  apis: {
    label: '거래 코드',
    format: 'TRX-대상 시스템 코드-번호 4자리',
    pattern: /^TRX-[A-Z]{2,4}-\d{4}$/,
    example: 'TRX-ORD-0004',
    rule: 'TRX(거래) + 송신 대상(TGT) 시스템 코드 + 번호. 한 시스템에 거래가 많아 번호만 4자리입니다. 요청을 받는 거래든 파일·DB를 읽어 처리하는 거래든 같은 체계이며 번호는 함께 셉니다. 예: 주문 시스템(ORD)으로 보내는 거래 → TRX-ORD-0001. TRX-ORD까지 입력하면 다음 번호를 제안합니다. 실행할 때마다 실행 ID(RUN-)와 거래 ID가 따로 붙습니다.',
    sequence: seq(/^(TRX-[A-Z]{2,4})(?:-|$)/, 4),
    explain: v => {
      const m = /^TRX-([A-Z]{2,4})-(\d{4})$/.exec(v);
      return m ? `거래 · 대상 시스템 ${m[1]} · ${Number(m[2])}번` : '';
    }
  },
  'value-extraction': {
    label: '항목 ID',
    format: '영문 대문자·숫자·_ 2~40자',
    pattern: /^[A-Z][A-Z0-9_]{1,39}$/,
    example: 'ORDER_NO',
    rule: '추출한 값을 다른 정책이 참조하는 이름입니다. 업무 항목 이름을 대문자와 밑줄로 씁니다.'
  },
  'value-validation': typed('규칙 ID', ['VAL'], 'VAL-ORD-001', 'VAL(값 검증) + 검증하는 거래의 대상 시스템 코드(공통이면 COM) + 번호.'),
  'value-assignment': typed('정책 ID', ['FWD'], 'FWD-ORD-001', 'FWD(값 설정·전달) + 대상 시스템 코드(모든 거래에 쓰는 추적 ID 등 공통이면 COM) + 번호.'),
  'response-mapping': typed('정책 ID', ['RSP'], 'RSP-ORD-001', 'RSP(응답 변환) + 대상 시스템 코드(타임아웃·거절처럼 공통이면 COM) + 번호.'),
  'traffic-control': typed('정책 ID', ['TRF'], 'TRF-ORD-001', 'TRF(호출량·부하 관리) + 보호할 대상 시스템 코드(기본 정책은 COM) + 번호.'),
  'communication-policies': typed('정책 ID', ['TMO', 'HLC', 'ASY'], 'TMO-ORD-001', '유형(TMO 타임아웃·재시도, HLC 연결 상태 검사, ASY 비동기) + 대상 시스템 코드(기본은 COM) + 번호. 유형을 고르면 앞 세 글자가 정해집니다.'),
  'auth-policies': typed('정책 ID', ['ATH', 'TKN', 'IDP'], 'TKN-PTN-001', '유형(ATH 인증 서버, TKN 토큰 발급 정책, IDP 업무 IdP 연계) + 대상 업무 코드(기본은 COM) + 번호.'),
  'keys-certificates': typed('키 ID', ['KEY', 'CRT', 'SEC'], 'CRT-ORD-001', '서명 키는 KEY-용도(예: KEY-JWT-001 = 토큰 서명), TLS 인증서는 CRT-사용하는 시스템 코드(예: CRT-ORD-001 = 주문 시스템 연결용), DB·파일 서버·SMTP 접속 계정과 SSH 키는 SEC-시스템 코드(예: SEC-ERP-001 = ERP DB 접속 계정). 교체할 때는 번호만 올립니다.'),
  // 처리 단계 거래도 같은 거래 코드 체계를 쓴다(04 U89: JOB 채번 없음, 거래 코드는 거래 정의 하나에서 한 번만 발급).
  get jobs() {
    return this.apis;
  },
  schedules: {
    label: '스케줄 ID',
    format: 'SCH-시스템 코드-번호 4자리',
    pattern: /^SCH-[A-Z]{2,4}-\d{4}$/,
    example: 'SCH-ERP-0001',
    rule: 'SCH(스케줄) + 실행 대상 거래의 시스템 코드 + 번호. 같은 대상에 시각이 다른 스케줄을 여러 개 둘 수 있습니다.',
    sequence: seq(/^(SCH-[A-Z]{2,4})(?:-|$)/, 4),
    explain: v => {
      const m = /^SCH-([A-Z]{2,4})-(\d{4})$/.exec(v);
      return m ? `스케줄 · ${sysName(m[1])} · ${Number(m[2])}번` : '';
    }
  },
  calendars: {
    label: '캘린더 ID',
    format: 'CAL-용도 코드-번호 4자리',
    pattern: /^CAL-[A-Z]{2,4}-\d{4}$/,
    example: 'CAL-COM-0001',
    rule: 'CAL(캘린더) + 용도 코드(COM 회사 공통, FIN 금융기관, 기관 코드 등) + 번호. 해마다 새로 만들지 않고 같은 캘린더에 연도를 더합니다.',
    sequence: seq(/^(CAL-[A-Z]{2,4})(?:-|$)/, 4),
    explain: v => {
      const m = /^CAL-([A-Z]{2,4})-(\d{4})$/.exec(v);
      return m ? `캘린더 · ${m[1] === 'COM' ? '회사 공통' : '용도 ' + m[1]} · ${Number(m[2])}번` : '';
    }
  },
  clients: typed('Client ID', ['CLI'], 'CLI-SHOP-001', 'CLI + 호출하는 시스템 코드(목록의 \'시스템\') + 번호. 같은 시스템이 용도별로 Client를 여러 개 쓰면 번호로 구분합니다. 토큰·로그에 그대로 남습니다.'),
  scopes: {
    label: 'Scope ID',
    format: '시스템.read·write·admin',
    pattern: /^[a-z][a-z0-9]{1,15}\.(read|write|admin)$/,
    example: 'ord.write',
    rule: 'OAuth 관례에 따라 소문자로 씁니다. 조회는 read, 변경은 write, 관리 기능은 admin입니다.',
    explain: v => {
      const [sys, perm] = v.split('.');
      return `시스템 ${sys.toUpperCase()} · ${perm === 'read' ? '조회' : perm === 'write' ? '변경' : '관리'} 권한`;
    }
  },
  notifications: typed('규칙 ID', ['ALT'], 'ALT-ERR-001', 'ALT(알림) + 이벤트 분류(HLT 연결 장애, ERR 오류율, AUT 인증·보안, LOG 로그 적체, CRT 인증서 만료, CAP 용량, SYN 적용, JOB 처리 단계 실행, SCH 스케줄 실행) + 번호.', '(HLT|ERR|AUT|LOG|CRT|CAP|SYN|JOB|SCH)'),
  'notification-recipients': {
    label: '그룹 ID',
    format: 'NTF-부서 코드',
    pattern: /^NTF-[A-Z][A-Z0-9]{1,9}$/,
    example: 'NTF-PAY',
    rule: '알림을 받는 수신 그룹입니다. 부서·역할 코드를 붙입니다. 예: NTF-OPS(운영팀), NTF-SEC(보안팀)',
    explain: v => `알림 수신 그룹 · ${v.slice(4)}`
  },
  'role-groups': {
    label: '그룹 ID',
    format: '영문 대문자·숫자·_ 2~16자',
    pattern: /^[A-Z][A-Z0-9_]{1,15}$/,
    example: 'OPS_NIGHT',
    rule: '역할을 나타내는 짧은 영문 코드입니다. 예: OPS(운영), DEV(개발), PAY_DEV(결제 개발)'
  },
  'admin-accounts': {
    label: '로그인 ID',
    format: '영문 소문자·숫자 3~32자',
    pattern: /^[a-z][a-z0-9._-]{2,31}$/,
    example: 'ops10',
    rule: '사번·이름 등 개인정보를 쓰지 않는 비개인 코드입니다. 역할 약어 + 번호를 권장합니다(ops10, dev21).'
  },
  'menu-management': {
    label: '메뉴 ID',
    format: 'M01 · M01-02 · M01-02-03',
    pattern: /^M\d{2}(-\d{2}){0,2}$/,
    example: 'M02-05',
    rule: '상위 메뉴 ID에 하위 순번을 붙여 계층이 ID에 드러납니다. 상위 메뉴를 고르면 자동 부여됩니다.',
    explain: v => v.split('-').map((n, i) => `${i + 1}단계 ${Number(n.replace('M', ''))}번`).join(' › '),
    auto: true
  },
  'common-codes': {
    label: '식별 코드',
    format: '그룹.코드 (대문자·_)',
    pattern: /^[A-Z][A-Z0-9_]{1,31}\.[A-Z0-9][A-Z0-9_]{0,31}$/,
    example: 'SYSTEM_CODE.ORD',
    rule: '그룹과 코드를 점(.)으로 잇습니다. 그룹·코드는 각각 대문자와 밑줄로 씁니다.',
    explain: v => `코드 그룹 ${v.split('.')[0]} · 코드 ${v.split('.')[1]}`
  },
  'common-messages': {
    label: '식별 코드',
    format: '그룹.키 (대문자·_)',
    pattern: /^[A-Z][A-Z0-9_]{1,31}\.[A-Z0-9][A-Z0-9_]{0,63}$/,
    example: 'UI.SAVE_SUCCESS',
    rule: '화면 문구는 UI., 오류 응답은 JAG. 그룹을 씁니다.',
    explain: v => `${v.startsWith('UI.') ? '화면 문구' : v.startsWith('JAG.') ? '오류 응답' : '메시지 그룹 ' + v.split('.')[0]} · ${v.split('.').slice(1).join('.')}`
  },
  // 시스템 자동 부여 ID: 입력 칸 없이 저장 시 부여한다.
  'service-controls': {label: '통제 ID', format: 'CTL-번호 3자리', pattern: /^CTL-\d{3}$/, example: 'CTL-003', rule: 'CTL(Control, 서비스 통제) + 번호. 저장 시 자동 부여됩니다.', auto: true},
  'api-requests': {label: '신청 ID', format: 'REQ-번호 3자리', pattern: /^REQ-\d{3,}$/, example: 'REQ-031', rule: 'REQ(Request, 거래 신청) + 번호. 신청 시 자동 부여됩니다.', auto: true},
  'deployment-history': {label: '적용 ID', format: 'DEP-번호 3자리', pattern: /^DEP-\d{3,}$/, example: 'DEP-026', rule: 'DEP(Deployment, 설정 적용) + 번호. 적용 1회마다 자동 부여됩니다.', auto: true},
  executions: {label: '실행 ID', format: 'RUN-yyyyMMdd-인스턴스 ID-번호 4자리', pattern: /^RUN-\d{8}-[A-Z0-9][A-Z0-9_-]{0,31}-\d{4,}$/, example: 'RUN-20261213-JAG-01-0001', rule: 'RUN(실행 건) + 실행 시작일 + 실행한 인스턴스 ID + 그날 번호. 스케줄·수동·On-Demand·재처리마다 자동 부여됩니다.', auto: true},
  instances: {label: '인스턴스 ID', format: 'JAG-번호 2자리 · JAG-ADM-번호', pattern: /^JAG-(ADM-)?\d{2}$/, example: 'JAG-01', rule: '게이트웨이 인스턴스는 JAG-번호, 관리 전용 인스턴스는 JAG-ADM-번호. 설치 시 기동 설정으로 정합니다.', auto: true},
  'admin-audit': {label: '작업 ID', format: 'AUD-번호 3자리', pattern: /^AUD-\d{3,}$/, example: 'AUD-012', rule: 'AUD(Audit, 관리자 작업) + 번호. 작업마다 자동 부여됩니다.', auto: true},
  'config-transfer': {label: '패키지 ID', format: 'PKG-번호 3자리', pattern: /^PKG-\d{3,}$/, example: 'PKG-003', rule: 'PKG(Package, 설정 이관 묶음) + 번호. 내보내기 시 자동 부여됩니다.', auto: true}
};

/**
 * 등록 ID → 그 항목을 여는 메뉴(route id). 상세 화면의 ID 링크와 감사 대상 이동이 같은 표를 쓴다.
 * 유형 코드만으로 메뉴가 정해지는 ID만 다룬다. 알 수 없는 형식은 빈 문자열(링크를 만들지 않는다).
 * 거래 코드(TRX-)는 거래 등록 관리로 보내며, 처리 단계 거래면 그 화면이 알아서 해당 상세를 연다(04 U89).
 */
const menuByType: Readonly<Record<string, string>> = {
  TRX: 'apis', VAL: 'value-validation', FWD: 'value-assignment', RSP: 'response-mapping', TRF: 'traffic-control',
  TMO: 'communication-policies', HLC: 'communication-policies', ASY: 'communication-policies',
  ATH: 'auth-policies', TKN: 'auth-policies', IDP: 'auth-policies', KEY: 'keys-certificates', CRT: 'keys-certificates', SEC: 'keys-certificates',
  CLI: 'clients', ALT: 'notifications', NTF: 'notification-recipients', CTL: 'service-controls', REQ: 'api-requests',
  DEP: 'deployment-history', PKG: 'config-transfer', SCH: 'schedules', CAL: 'calendars', RUN: 'executions', JAG: 'instances'
};
/** ID가 가리키는 [메뉴, 열 항목 ID]. 통신 설정 ID(ADH-0001-S01)는 그 설정을 가진 Adapter 상세를 연다. 알 수 없으면 null. */
export function recordOfId(id: string): {readonly route: string; readonly openId: string} | null {
  // 추천 형식(ADH-ACC-0001)과 짧은 형식(ADH-0001) 모두 읽는다. 그 밖의 자유 형식 ID는 접두어로 메뉴를 알 수 없어 링크를 만들지 않는다(실서버는 참조 유형을 함께 준다, 04 U97).
  const adapter = /^AD[HTKRSLJ]-(?:[A-Z]{2,4}-)?\d{4}/.exec(id)?.[0];
  if (adapter) return {route: 'adapters', openId: adapter};
  const type = id.slice(0, id.indexOf('-'));
  return Object.hasOwn(menuByType, type) ? {route: menuByType[type], openId: id} : null;
}

/** 강제하는 최소 규칙(04 U97): 영문·숫자로 시작, 영문·숫자·- _ . : 만, 2~64자. Scope(ord.write)·코드(SYSTEM_CODE.ORD)·로그인 ID(ops.kim)도 이 안에 든다. */
export const ID_ALLOWED = /^[A-Za-z0-9][A-Za-z0-9._:-]{1,63}$/;

/**
 * 저장을 막는 오류 문구(강제 최소 규칙만). 추천 형식과 다른 것은 오류가 아니다(`idAdvice`). 자동 부여 대상은 빈 문자열.
 * 중복(대소문자 무시)은 기존 목록을 아는 호출부·서버가 따로 확인한다.
 */
export function idError(screen: string, value: string): string {
  const s = idStandards[screen];
  if (s?.auto) return '';
  const label = s?.label || 'ID';
  if (!value.trim()) return `${label}를 입력하세요.${s ? ` 추천 형식 예: ${s.example}` : ''}`;
  if (/[\s\x00-\x1f\x7f]/.test(value)) return `${label}에는 공백·제어 문자를 쓸 수 없습니다.`;
  if (value.length < 2 || value.length > 64) return `${label}는 2~64자로 입력하세요.`;
  if (!ID_ALLOWED.test(value)) return `${label}는 영문·숫자로 시작하고 영문·숫자·- _ . : 만 쓸 수 있습니다.`;
  return '';
}

/**
 * 추천 형식과 다를 때의 안내(저장은 막지 않는다, 04 U97). 같으면 빈 문자열.
 * @param typeCode 다른 입력값으로 정해지는 추천 앞부분(Adapter: 프로토콜 → ADH 등). 앞부분이 다르면 그것도 안내한다.
 */
export function idAdvice(screen: string, value: string, typeCode?: string): string {
  const s = idStandards[screen];
  if (!s || s.auto || !value || idError(screen, value)) return '';
  const example = typeCode ? typeCode + s.example.slice(3) : s.example;
  if (typeCode && !value.startsWith(typeCode + '-')) return `추천 형식과 다릅니다(그대로 저장할 수 있습니다). 추천 예: ${example}`;
  if (!s.pattern.test(value) || (s.sequence && /-0+$/.test(value))) return `추천 형식과 다릅니다(그대로 저장할 수 있습니다). 추천 예: ${example}`;
  return '';
}

/** 대소문자를 무시한 중복 여부(ADH-ACC-0001과 adh-acc-0001은 같은 ID로 본다, 04 U97). */
export const idTaken = (value: string, existing: readonly string[]) => !!value && existing.some(x => idCompareKey(x) === idCompareKey(value));

/** 등록 ID의 중복 검사에만 사용한다. 원래 표기와 저장된 참조는 대소문자를 보존한다(04 U98). */
export const idCompareKey = (value: string) => value.toUpperCase();

/** 다음 일련번호 제안. 입력값(또는 예시)의 접두어로 기존 ID 중 최대 번호 + 1을 만든다. */
export function nextId(screen: string, value: string, existing: readonly string[]): string | null {
  const s = idStandards[screen];
  if (!s?.sequence) return null;
  // 입력에서 접두어를 못 찾으면 고정 접두어(ALT- 등)일 때만 예시 접두어를 쓴다(ORD 같은 예시 값을 임의 제안하지 않는다).
  const prefix = s.sequence.prefix(value) ?? (s.sequence.fixed ? s.sequence.prefix(s.example) : null);
  if (!prefix) return null;
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d{${s.sequence.digits}})$`, 'i');
  const max = existing.reduce((m, id) => Math.max(m, Number(re.exec(id)?.[1] || 0)), 0);
  // 번호 소진(예: ADH-9999 다음): 제안하지 않는다. 직접 입력한 다른 ID의 등록은 허용한다(04 U98).
  if (max + 1 >= 10 ** s.sequence.digits) return null;
  return `${prefix}-${String(max + 1).padStart(s.sequence.digits, '0')}`;
}
