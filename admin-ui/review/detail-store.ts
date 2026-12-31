import {latestAppliedVersion} from '../src/features/deployment-history/model/deployment-display';
import {calendarDetail, executionDetail, jobDetail, scheduleDetail} from './execution-detail';
import type {AccountSecurity} from '../src/features/admin-accounts/model/admin-account-contract';
import {apiReferenceTables} from './api-references';
import type {DetailLink, DetailSection, DetailView} from '../src/shared/ui/pages/detail-view';
import {approvedTransactionRows, isTcpTransaction, recordedClient, virtualTransactions} from './history-periods';
import {initialDbLog} from './db-log-store';
import {DetailLogState, detailLogStateHelp, detailLogStateLabel} from '../src/features/log-settings/model/detail-log-state';
import {tcpSampleApi} from './tcp-model';
import {fileLogDetail, notificationRuleDetail, recipientDetail} from './ops-detail';
import {permissionMenus, permLabel} from '../src/app/router/permissions';
import {recipientRows} from './notification-recipients';
import {batchRunOfTx} from './execution-fixture';
import {adapterSample, legacyAdapterRefs} from './adapter-catalog';
import {parseChannelRef} from '../src/shared/config/adapter-channels';
/** 'Adapter ID · 설정명' → [Adapter ID, 통신 설정 표본]. 거래 로그는 거래가 실제로 쓴 설정과 대상 서버를 남긴다(04 U79 ⑩). */
const channelOfRef = (ref: string) => {
  const {adapter, channel} = parseChannelRef(ref);
  return [adapter, adapterSample(adapter)?.channels.find(c => c.name === channel)] as const;
};
/**
 * 검토(Mock) 전용 업무 상세 데이터. 목록 표본 행에서 실제 운영 데이터처럼 보이는 상세 정보를 결정적으로 만든다.
 * 화면 배치·표시 항목 검수용이며 실제 서버 값·보안 판단이 아니다. 비밀·토큰·개인키 원문은 만들지 않는다.
 */
type Rows = () => Record<string, string[][]>;
type Row = readonly string[];
const h = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const pick = <T,>(s: string, list: readonly T[]) => list[h(s) % list.length];
const num = (s: string, min: number, max: number) => min + (h(s) % (max - min + 1));
const fmt = (n: number) => n.toLocaleString('ko-KR');
const hex = (s: string, n: number) =>
  Array.from({length: n}, (_, i) => ((h(s + i) % 256) + 256).toString(16).slice(-2).toUpperCase()).join(':');
const people = ['김도윤', '이서연', '박지훈', '최유나', '정민호', '한지우'];
const teams = ['주문플랫폼팀', '전사ERP팀', '결제서비스팀', '고객경험팀', '물류운영팀', '정보보호팀'];
const full = (v: string) => (/^\d{2}-\d{2} /.test(v) ? `2026-${v}${v.length === 11 ? ':00' : ''}` : v);
const fields = (...f: [string, string][]) => f;

function clients(r: Row, d: Record<string, string[][]>): DetailView {
  const [id, name, system, channel, ip, use] = r;
  const active = use !== '미사용';
  // 인증서로 인증하는 Client. [키·인증서 관리]의 호출자 인증서 사용처와 같은 관계다.
  const mtls = id === 'CLI-ERP-001';
  // Client가 호출하는 거래: 거래별 허용 Client 표(api-references)에서 이 Client가 들어 있는 거래.
  const apis = (d.apis || []).filter(a => apiReferenceTables[0].some(x => x[0] === a[0] && x[1].includes(id)) || h(id + a[0]) % 9 === 0).slice(0, 5);
  // 사용하지 않는 Client는 최근 24시간 호출이 없다.
  const calls = active ? num(id, 1800, 64000) : 0;
  const errors = active ? num(id + 'e', 0, 40) : 0;
  return {
    title: `${name} · ${id}`,
    subtitle: `${system} 시스템 · ${channel} 채널 · ${pick(id, teams)}`,
    badges: [{label: active ? '사용' : '미사용', tone: active ? undefined : 'neutral'}, {label: mtls ? 'OAuth + mTLS' : 'OAuth', tone: 'neutral'}],
    metrics: [
      ['사용 거래', `${apis.length}개`],
      ['최근 24시간 호출', `${fmt(calls)}건`],
      ['오류율', calls ? `${((errors / calls) * 100).toFixed(2)}%` : '호출 없음'],
      ['마지막 호출', active ? '2026-12-13 00:29:55' : '2026-11-28 18:02:10']
    ],
    sections: [
      {
        title: '기본 정보',
        fields: fields(
          ['Client ID', id],
          ['Client 이름', name],
          ['연계 시스템', system],
          ['채널', channel],
          ['사용 여부', use],
          ['담당 부서 · 담당자', `${pick(id, teams)} · ${pick(id + 'p', people)}`],
          ['설명', `${name} 서비스에서 JAG 거래를 호출하는 운영 Client`]
        )
      },
      {
        title: '인증',
        fields: fields(
          ['인증 방식', mtls ? 'tls_client_auth · 토큰을 인증서에 결박' : 'client_secret_basic'],
          ['Client Secret', mtls ? '사용하지 않음 (인증서로 확인)' : '•••••••• (원문 조회 불가) · 최근 변경 2026-09-01 · 만료 2027-03-01'],
          ['Access 토큰 유효 시간', '900초'],
          ['토큰 발급 한도', '분당 60회']
        )
      },
      ...(mtls
        ? [
            {
              title: 'Client 인증서 매핑',
              caption: 'CN만으로 식별하지 않고 발급자·일련번호·지문을 함께 확인합니다.',
              table: {
                columns: ['인증서 ID', '발급자', '일련번호', 'SHA-256 지문', 'Subject / SAN', '유효 기간', '상태'],
                rows: [
                  [
                    'CRT-ERP-002',
                    'CN=UtiliLabs Internal CA G2',
                    hex('CRT-ERP-002', 8),
                    hex('CRT-ERP-002' + 'fp', 8) + '…',
                    'CN=crt-erp-002.jag.corp.local / DNS:erp.corp.local',
                    '2026-02-28 ~ 2027-02-28',
                    '사용'
                  ]
                ]
              },
              note: '교체 기간에는 두 인증서를 모두 허용하며, 신규 인증서가 모든 인스턴스에 적용된 뒤 기존 인증서를 중지합니다.',
              noteTone: 'muted' as const
            }
          ]
        : []),
      {
        title: '접근 허용',
        fields: fields(
          ['허용 IP', `${ip}, ${ip.replace(/\d+$/, n => String(Number(n) + 1))} (2개)`],
          ['허용 시간', '상시'],
          ['가상 응답 이용', h(id) % 4 === 0 ? '허용 · 개발·테스트 환경에서만 (운영은 항상 차단)' : '사용 안 함']
        ),
        table: {
          columns: ['거래 코드', '거래 이름', 'SRC Endpoint', 'Scope', '허용 기간'],
          rows: apis.map(a => [a[0], a[1], a[2], `${a[0].split('-')[1].toLowerCase()}.${a[2].startsWith('GET') ? 'read' : 'write'}`, '2026-01-01 ~ 2026-12-31'])
        }
      },
      {
        title: '최근 인증 실패',
        caption: '최근 7일',
        table: {
          columns: ['발생일시', '사유', '호출 IP', '결과'],
          rows: errors > 10
            ? [
                ['2026-12-12 23:41:08', 'Scope 미허용: ord.write', ip, '거부'],
                ['2026-12-11 09:12:44', '만료된 토큰 사용', ip, '거부']
              ]
            : []
        }
      }
    ],
    // '관련 N건'은 이 Client 조건으로 연다(전체 목록이 아니다).
    links: [
      {label: '이 Client의 토큰', route: 'tokens', conditions: [{label: 'Client ID', value: id}]},
      {label: '이 Client의 인증 이력', route: 'auth-history', conditions: [{label: 'Client ID', value: id}]},
      {label: '이 Client의 거래 로그', route: 'transaction-logs', conditions: [{label: 'Client ID', value: id}]}
    ]
  };
}

function certificates(r: Row): DetailView {
  const [id, name, use, alg, expiry, state] = r;
  const days = Math.round((Date.parse(expiry) - Date.parse('2026-12-13')) / 86400000);
  const tls = use !== 'JWT 서명';
  const publicOnly = ['호출자 신뢰 CA', '호출자 인증서', '대상 신뢰 CA'].includes(use);
  const sys = id.split('-')[1];
  const num3 = id.slice(-3);
  // 인증서를 쓰는 통신 설정(인증서 이름의 시스템 코드로 표본 설정을 찾는다. 실제 제품은 설정 문서의 참조로 역조회).
  const used = (legacy: string) => {
    const x = legacyAdapterRefs[legacy];
    return x ? `${x.id} · ${x.channel}` : '';
  };
  const usedBy: Record<string, string[][]> = {
    'JWT 서명': [['OAuth 토큰 서명', 'ATH-COM-001', '자체 인증 서버']],
    'TLS 서버': [['Server 설정 · 서버 인증서', used(`SAH-${sys}-${num3}`) || 'ADH-0001 · 내부 업무 수신', name.replace(' 인증서', '')]],
    'TLS Client': [['Client 설정 · 송신 인증서', used(`TAH-${sys}-${num3}`) || 'ADH-0010 · 운영 서버군', name.replace(' 송신 인증서', '')]],
    '호출자 신뢰 CA': [['Server 설정 · 호출자 확인', 'ADH-0005 · 금융 기관 수신', '금융 기관 연계'], ['Server 설정 · 호출자 확인', 'ADH-0009 · 공공 기관 수신', '공공 기관 연계']],
    '호출자 인증서': [['Client · 연결 인증서', 'CLI-ERP-001', 'ERP 주문 연계']],
    '대상 신뢰 CA': [['Client 설정 · 서버 확인', 'ADH-0010 · 운영 서버군', '주문 시스템'], ['Client 설정 · 서버 확인', 'ADH-0012 · 운영 서버군', '결제 시스템']]
  };
  const impact: Record<string, string> = {
    'JWT 서명': '새 키로 서명하고, 기존 키는 발급된 토큰이 모두 만료될 때까지 검증에 씁니다.',
    'TLS 서버': '새 연결부터 새 인증서를 씁니다. 이미 맺은 연결은 끊지 않습니다.',
    'TLS Client': '새 연결부터 새 인증서를 씁니다. 대상 시스템에 새 인증서를 먼저 등록해야 합니다.',
    '호출자 신뢰 CA': '기존 CA와 함께 허용한 뒤 호출자가 모두 바꾸면 기존 CA를 중지합니다.',
    '호출자 인증서': 'Client ID와 권한은 그대로입니다. 교체 기간에는 두 인증서를 모두 허용합니다.',
    '대상 신뢰 CA': '기존 CA와 함께 허용한 뒤 대상 시스템이 바꾸면 기존 CA를 중지합니다.'
  };
  return {
    title: `${name} · ${id}`,
    subtitle: `${use} · ${alg}`,
    badges: [{label: state}, {label: days < 60 ? `만료 ${days}일 전` : `만료까지 ${days}일`, tone: days < 60 ? 'warning' : 'neutral'}],
    sections: [
      {
        title: '인증서 정보',
        fields: fields(
          ['Subject', tls ? `CN=${id.toLowerCase()}.jag.corp.local, O=UtiliLabs` : `CN=JAG OAuth Signing (${id})`],
          ['SAN', tls ? `DNS:${id.toLowerCase()}.jag.corp.local, DNS:jag.corp.local` : '해당 없음 (서명 키)'],
          ['발급자', 'CN=UtiliLabs Internal CA G2, O=UtiliLabs'],
          ['일련번호', hex(id, 8)],
          ['SHA-256 지문', hex(id + 'fp', 16)],
          ['키 알고리즘 · 길이', `${alg} 2048bit`],
          ['서명 알고리즘', 'SHA256withRSA'],
          ['유효 기간', `${Number(expiry.slice(0, 4)) - 1}${expiry.slice(4)} ~ ${expiry}`]
        )
      },
      {
        title: '보관',
        fields: fields(['저장 위치', '서버 키 저장소(암호화 저장)'], ['개인키', publicOnly ? '없음 · 공개 인증서만 보관' : '보유 · 원문 조회·다운로드 불가'], ['체인 검증', '통과 (루트 포함 3단계)'])
      },
      {
        title: '사용처 · 교체 영향',
        table: {columns: ['구분', '대상 ID', '이름'], rows: usedBy[use] || []},
        note: `교체하면: ${impact[use] || '사용처를 먼저 확인하세요.'}`,
        noteTone: 'muted'
      },
      {
        title: '인스턴스 적용',
        table: {
          columns: ['인스턴스', '적용 지문', '적용일시', '상태'],
          rows: [
            ['JAG-01', hex(id + 'fp', 4) + '…', '2026-11-02 02:10:11', '적용 완료'],
            ['JAG-02', hex(id + 'fp', 4) + '…', '2026-11-02 02:10:12', '적용 완료']
          ]
        }
      },
      {
        title: '교체 이력',
        table: {columns: ['일시', '작업', '처리자'], rows: [['2026-11-02 02:10:00', '신규 인증서 적용', '김도현'], ['2025-11-03 02:05:00', '최초 등록', '시스템 관리자']]}
      }
    ],
    links:
      use === '호출자 인증서'
        ? [{label: 'Client 관리', route: 'clients'}, {label: 'Adapter 관리', route: 'adapters'}]
        : use === 'JWT 서명'
          ? [{label: '인증 정책 관리', route: 'auth-policies'}]
          : [{label: 'Adapter 관리', route: 'adapters'}]
  };
}

function tokens(r: Row): DetailView {
  const [id, client, kind, issued, expires, state] = r;
  return {
    title: `${kind} 토큰 · ${id}`,
    subtitle: `${client} 발급`,
    badges: [{label: state}],
    sections: [
      {
        title: '토큰 정보',
        fields: fields(
          ['토큰 ID (jti)', `${id.toLowerCase()}-${hex(id, 4).replace(/:/g, '').toLowerCase()}`],
          ['Client', client],
          ['유형 · 형식', `${kind} · JWT (RS256, KEY-JWT-001)`],
          ['발급일시', full(`12-13 ${issued}`)],
          ['만료일시', full(`12-13 ${expires}`)],
          ['Scope', 'ord.read ord.write'],
          ['발급 요청 IP', pick(id, ['10.10.30.21', '10.10.40.11'])],
          ['발급 인스턴스', pick(id, ['JAG-01', 'JAG-02'])]
        ),
        note: '토큰 원문은 저장·표시하지 않습니다. 폐기는 토큰 ID 기준으로 처리됩니다.',
        noteTone: 'muted'
      }
    ],
    links: [
      {label: `${client} 상세`, route: 'clients', openId: client},
      {label: '이 Client의 인증 이력', route: 'auth-history', conditions: [{label: 'Client ID', value: client}]}
    ]
  };
}

function authEvent(r: Row): DetailView {
  const [id, time, client, action, ip, result] = r;
  const denied = result !== '성공';
  const tls = action === 'TLS 연결';
  return {
    title: `${action} ${result} · ${id}`,
    subtitle: `${client} · ${ip}`,
    badges: [{label: result}],
    sections: [
      {
        title: '인증 처리',
        fields: fields(
          ['발생일시', `2026-12-13 ${time}`],
          ['Client', client],
          ['행위', action],
          ['호출 IP', ip],
          ['대상 거래', tls ? '해당 없음 (거래를 찾기 전 연결 단계)' : pick(id, ['TRX-ORD-0001 주문 등록', 'TRX-ORD-0002 주문 조회', 'TRX-ERP-0002 전표 조회'])],
          ['요청 Scope', tls ? '해당 없음' : denied ? 'ord.write' : 'ord.read'],
          ['결과', result],
          ['거부 사유', tls && denied ? '등록되지 않은 호출자 인증서 · 지문 ' + hex(id + 'fp', 8) : denied ? 'Client에 허용되지 않은 Scope(ord.write)' : '해당 없음 (성공)'],
          ['처리 인스턴스', pick(id, ['JAG-01', 'JAG-02'])],
          ['연관 거래 ID', tls ? `없음 · 연결 추적 번호 TLS-${hex(id, 4).replace(/:/g, '')}` : `ORD20261213${String(num(id, 1, 9999)).padStart(4, '0')}`]
        )
      }
    ],
    // 인증 사건은 발생 시각 전후 1시간의 이 Client 거래 로그로 연결한다. 인증 단계에서 거절돼 거래가 없으면 0건과 이유가 보인다.
    links: [
      {label: `${client} 상세`, route: 'clients', openId: client},
      {
        label: '이 Client의 거래 로그(발생 전후 1시간)',
        route: 'transaction-logs',
        conditions: [{label: '기간', value: aroundHour(`2026-12-13T${String(time).slice(0, 8)}`)}, {label: 'Client ID', value: client}]
      }
    ]
  };
}

/** 16진수 덤프(오프셋 · 바이트 16개 · 문자 보기). 문자 보기는 출력 가능한 ASCII만, 나머지는 '.'(원본 바이트 보존 표시). */
/** 'yyyy-MM-ddTHH:mm:ss' 전후 1시간 기간(거래 로그 연관 이동용). */
function aroundHour(at: string): string {
  const t = Date.parse(at + '+09:00');
  if (!Number.isFinite(t)) return '';
  const kst = (ms: number) => new Date(ms + 9 * 3600000).toISOString().slice(0, 19);
  return `${kst(t - 3600000)}~${kst(t + 3600000)}`;
}
function hexDump(bytes: readonly number[]): string {
  const out: string[] = [];
  for (let i = 0; i < bytes.length; i += 16) {
    const row = bytes.slice(i, i + 16);
    const hex = row.map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(' ').padEnd(47, ' ');
    out.push(`${i.toString(16).padStart(4, '0').toUpperCase()}  ${hex}  ${row.map(b => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('')}`);
  }
  return out.join('\n');
}
/** 길이 헤더(4바이트 big-endian, 본문 길이) + ASCII 본문 프레임. 표본 전문은 저장 시 마스킹된 형태다. */
const frame = (body: string) => {
  const b = Array.from(new TextEncoder().encode(body));
  return [(b.length >>> 24) & 255, (b.length >>> 16) & 255, (b.length >>> 8) & 255, b.length & 255, ...b];
};
/**
 * TCP 거래 상세(04 U66): 연결과 거래를 구분해 보여 주고, 전문은 16진수·문자 보기를 함께 둔다.
 * 결과 불명은 송신 후 응답 전문이 없던 거래이며 자동 재송신하지 않는다.
 */
/**
 * 거래 상세의 연관 조회(04 U66): 이 거래의 거래·SRC·TGT 상세를 바로 열고, 같은 거래의 다른 거래를 본다.
 * 프로토콜과 무관하게 같은 링크를 둔다. 이동한 화면에서 권한을 다시 확인한다.
 */
function txLinks(apiId: string, src: string | null, tgt: string | null): DetailLink[] {
  return [
    {label: `${apiId} 상세`, route: 'apis', openId: apiId},
    ...(src ? [{label: `${parseChannelRef(src).adapter} 상세`, route: 'adapters', openId: parseChannelRef(src).adapter}] : []),
    ...(tgt && parseChannelRef(tgt).adapter !== parseChannelRef(src || '').adapter
      ? [{label: `${parseChannelRef(tgt).adapter} 상세`, route: 'adapters', openId: parseChannelRef(tgt).adapter}]
      : []),
    {label: '같은 거래 코드의 로그', route: 'transaction-logs', conditions: [{label: '거래 코드', value: apiId}]},
    {label: '대시보드', route: 'dashboard'}
  ];
}

function tcpTransaction(r: Row): DetailView {
  const [id, apiId, date, req, res, elapsed, codeState] = r;
  const unknown = codeState.includes('결과 불명');
  const reqBody = 'JAG10101' + '3021****8812' + '00000000' + date.replace(/-/g, '');
  const resBody = 'JAG10101' + '0000' + '000001250000' + 'KRW';
  const reqFrame = frame(reqBody),
    resFrame = frame(resBody);
  return {
    title: `${tcpSampleApi.name} · ${id}`,
    subtitle: `${date} ${req} · JAG-01`,
    badges: [{label: unknown ? 'TCP 결과 미확인' : 'TCP 정상', tone: unknown ? 'danger' : 'good'}],
    metrics: [
      ['소요시간', elapsed],
      ['응답 전문', unknown ? '응답 없음' : `${resFrame.length} B`],
      ['연결', '재사용 (유지 연결)'],
      ['재시도', '0회']
    ],
    sections: [
      ...(unknown
        ? [
            {
              title: '원인 분석 · 조치 안내',
              accent: 'alert' as const,
              fields: fields(
                ['판정', '요청 전문은 ADT-0001 core-a.corp.local:9100으로 송신됨 · 30초 안에 응답 전문 없음 → 결과 불명'],
                ['원인', '응답 대기 제한 시간(30,000ms) 초과 · 연결은 유지됐으나 같은 연결에서 응답 프레임 미수신'],
                ['영향', '계정계에서 처리됐을 수 있음 · JAG는 자동 재송신하지 않음(중복 처리 방지) · 이후 도착한 응답은 이 거래에 붙이지 않고 폐기 기록'],
                ['조치', `① 계정계 담당에게 거래 ID ${id}로 처리 여부 확인 → ② 미처리 확인 시에만 호출 측 재요청 안내 → ③ 반복되면 대시보드에서 ADT-0001 재연결·지연 추이 확인`],
                ['확인 위치', '대시보드(Adapter 서비스 상태) · ADT-0001 상세의 \'계정계 전문 송신\' 대상 서버 상태']
              )
            }
          ]
        : []),
      {
        title: '수신 정보',
        accent: 'in' as const,
        fields: fields(
          ['SRC 통신 설정', 'ADT-0001 · 계정계 전문 수신 · 포트 9100 (TCP · TLS)'],
          ['적용 설정 버전', '거래 r25 · ADT-0001 r25'],
          ['연결', `C-${num(id, 10000, 99999)} · 10.20.5.11:${num(id, 40000, 60000)} → 0.0.0.0:9100 · 허용 CIDR 10.20.5.0/24`],
          ['거래 식별', `거래 ID ${id} (연결 ID와 별개)`],
          ['전문 구분', '길이 헤더 4B 이진·본문 길이 · 전문 형식 고정길이 업무 데이터 (EUC-KR)'],
          ['거래 식별', `전문 코드 위치 4~7바이트 = 0101 → ${apiId}`],
          ['요청 전문 크기', `${reqFrame.length} B (헤더 4 B + 본문 ${reqFrame.length - 4} B)`]
        )
      },
      {
        title: '송신 정보',
        accent: 'out' as const,
        fields: fields(
          ['TGT 통신 설정', 'ADT-0001 · 계정계 전문 송신 (계정계 TCP)'],
          ['실제 대상 서버', 'core-a.corp.local:9100 (순환 분배 · core-b 재연결 중으로 제외)'],
          ['응답 매핑', '연결당 진행 1건 · 같은 연결의 다음 응답 프레임'],
          ['TGT 응답', unknown ? '응답 없음 (30,000ms 초과 · 결과 미확인)' : `응답 전문 ${resFrame.length} B · 응답 코드 0000`]
        )
      },
      {
        title: '처리 단계',
        table: {
          columns: ['단계', '시작', '소요', '결과'],
          rows: [
            ['연결 수락 · 접근 통제', req, '0.001초', '성공'],
            ['전문 수신 · 경계 판별', req, '0.001초', '성공'],
            ['거래 식별 · 인가', req, '0.001초', '성공'],
            ['정책 검사(호출량·값 검증)', req, '0.001초', '성공'],
            ['TGT 송신 · 응답 대기', req, unknown ? '30초 (제한 시간 초과)' : elapsed, unknown ? '결과 미확인' : '성공'],
            ['응답 반환', res, '0.001초', unknown ? '오류 응답 전문 반환' : '성공']
          ]
        }
      },
      {
        title: '요청 전문 (수신 = 송신, 원본 바이트)',
        accent: 'in' as const,
        blocks: [
          {label: '16진수', content: hexDump(reqFrame), caption: `${reqFrame.length} B · 계좌번호 일부 마스킹`},
          {label: '문자 보기 (EUC-KR)', content: reqBody, caption: '길이 헤더 제외 본문'}
        ]
      },
      ...(unknown
        ? []
        : [
            {
              title: '응답 전문 (원본 = 최종)',
              accent: 'result' as const,
              blocks: [
                {label: '16진수', content: hexDump(resFrame), caption: `${resFrame.length} B`},
                {label: '문자 보기 (EUC-KR)', content: resBody, caption: '길이 헤더 제외 본문'}
              ]
            }
          ])
    ],
    links: txLinks(apiId, tcpSampleApi.src, tcpSampleApi.tgt)
  };
}

/**
 * 처리 단계 거래 실행의 거래 로그 상세(04 U76). 요청·응답 전문 대신 실행 건 요약을 보이고, 레코드·파일별 결과와 재처리는
 * [실행 현황 조회]의 실행 건 상세가 권위다(같은 사실을 두 화면에 따로 만들지 않는다).
 */
function batchTransaction(id: string, found: NonNullable<ReturnType<typeof batchRunOfTx>>): DetailView {
  const {run, job} = found;
  const bad = /실패|결과 불명/.test(run.state), warn = /부분|재처리|실행 중|대기|중지/.test(run.state);
  return {
    title: `${job?.name || run.job} · ${id}`,
    subtitle: `${run.start} · ${run.node} · 처리 단계 거래`,
    badges: [{label: run.state, tone: bad ? 'danger' : warn ? 'warning' : 'good'}],
    metrics: [
      ['소요 시간', run.duration || '—'],
      ['처리 건수', run.total.toLocaleString('ko-KR')],
      ['실패·미확인', String(run.failed + run.unknown)],
      ['실행 계기', run.trigger]
    ],
    sections: [
      {
        title: '거래 정보',
        accent: 'in' as const,
        fields: fields(
          ['거래 코드', `${run.job} · ${job?.name || ''}`],
          ['거래 유형', job?.type || '—'],
          ['SRC → TGT', `${job?.src || '—'} → ${job?.tgt || '—'}`],
          ['실행 ID', run.id],
          ['업무일자', run.bizDate],
          ['실행자', run.actor]
        )
      },
      {title: '처리 흐름', accent: 'result' as const, fields: [], flow: run.steps}
    ],
    links: [
      {label: `실행 건 ${run.id} 상세`, route: 'executions', openId: run.id},
      {label: `${run.job} 상세`, route: 'jobs', openId: run.job},
      ...(job?.src ? [{label: `${parseChannelRef(job.src).adapter} 상세`, route: 'adapters', openId: parseChannelRef(job.src).adapter}] : []),
      ...(job?.tgt && parseChannelRef(job.tgt).adapter !== parseChannelRef(job.src || '').adapter
        ? [{label: `${parseChannelRef(job.tgt).adapter} 상세`, route: 'adapters', openId: parseChannelRef(job.tgt).adapter}]
        : []),
      {label: '같은 거래 코드의 로그', route: 'transaction-logs', conditions: [{label: '거래 코드', value: run.job}]}
    ]
  };
}

/** 대역 데이터의 기준 일자(거래 표본이 쌓인 날). 상세 로그 보존 만료 판정에 쓴다(실제는 서버의 정리 기록). */
const MOCK_DAY = Date.parse('2026-12-13T00:00:00+09:00');
/** 대역: 거래일이 상세 로그 보존(공통 30일)을 넘으면 '보존 기간 만료'. */
const detailLogStateOf = (date: string): DetailLogState =>
  (MOCK_DAY - Date.parse(`${date}T00:00:00+09:00`)) / 86400000 > initialDbLog.retentionDays ? 'EXPIRED' : 'STORED';
function transaction(r: Row, d: Record<string, string[][]>): DetailView {
  const [id, apiId, date, req, res, elapsed, codeState] = r;
  const logState = detailLogStateOf(date);
  const batch = batchRunOfTx(id);
  if (batch) return batchTransaction(id, batch);  // 처리 단계 거래 실행: 전문 대신 실행 건 요약(04 U76)
  if (isTcpTransaction(id)) return tcpTransaction(r);  // TCP는 HTTP 상태 대신 응답 전문 코드(수신 프로토콜 기록으로 구분)
  const [code, state] = codeState.split(' / ');
  const meta = approvedTransactionRows.find(x => x[0] === id);
  const api = (d.apis || []).find(a => a[0] === apiId);
  const [method, uri] = (api?.[2] || 'GET /').split(' ');
  const tgt = meta?.[4] ?? null;
  // 거래가 쓴 TGT 통신 설정과 실제 대상 서버(설정 안 서버 중 이 거래가 보낸 1대).
  const [tgtAdapter, tgtChannel] = tgt ? channelOfRef(tgt) : (['', undefined] as const);
  const tgtServers = (tgtChannel?.endpoint || 'https://10.10.20.11:8443').split(',').map(x => x.trim().replace(/^https?:\/\//, ''));
  const tgtName = (d.adapters || []).find(a => a[0] === tgtAdapter)?.[1] || '';
  const [, srcChannel] = channelOfRef(meta?.[3] || 'ADH-0001 · 내부 업무 수신');
  const srcPort = /:(\d+)$/.exec(srcChannel?.endpoint || '')?.[1] || '8443';
  const concrete = uri.replace('{id}', String(num(id, 100000, 999999)));
  const blocked = code === '403';
  // 가상 응답(개발·테스트 전용): 인증·정책은 그대로 거치고 TGT만 호출하지 않는다.
  const virtual = virtualTransactions.has(id);
  const unknown = state === '결과 불명';
  // 비동기 접수(202) 후 업무는 완료됐지만 결과 Callback 전달에 실패한 거래.
  const callbackFailed = codeState.includes('전달 실패');
  const node = meta?.[1] || 'JAG-01';
  const tgtHost = tgtServers[num(id, 0, tgtServers.length - 1)] || tgtServers[0];
  const tgtTimeout = tgtChannel?.timeout || '8초';
  const steps: string[][] = [
    ['수신', req, '0.001초', '성공'],
    ['인증 · 인가', req, '0.002초', blocked ? '거부' : '성공']
  ];
  if (!blocked) {
    steps.push(['정책 검사(호출량·값 검증)', req, '0.001초', '성공']);
    if (virtual) steps.push(['가상 응답 생성', req, elapsed, '성공']);
    else steps.push(['TGT 송신', req, unknown ? `${tgtTimeout} (제한 시간 초과)` : elapsed, unknown ? '결과 미확인' : '성공']);
  }
  steps.push(['응답 반환', res, '0.001초', '성공']);
  // 실패·이상 거래는 운영자가 가장 먼저 보는 위치에 원인과 다음 조치를 둔다(정상 거래는 생략).
  const diagnosis: DetailSection | null = blocked
    ? {
        title: '원인 분석 · 조치 안내',
        accent: 'alert',
        fields: fields(
          ['판정', 'JAG 인가 단계에서 거부 · TGT로 송신하지 않음 (재전송해도 업무 중복 없음)'],
          ['원인', `Client 토큰 Scope 부족 · 보유 ord.read / 필요 ord.write (${apiId})`],
          ['영향', '이 거래만 실패 · 대상 시스템 영향 없음'],
          ['조치', '① Client 관리에서 해당 Client의 Scope에 ord.write 부여 신청 → ② 승인·적용 후 호출 측에 재호출 안내'],
          ['확인 위치', 'Client 관리 · 인증 이력(같은 Client의 반복 거부 여부)']
        )
      }
    : unknown
      ? {
          title: '원인 분석 · 조치 안내',
          accent: 'alert',
          fields: fields(
            ['판정', `TGT 응답 시간 초과 · 결과 미확인 (요청은 ${tgt} ${tgtHost}로 송신됨)`],
            ['원인', `${tgtTimeout} 제한 시간 안에 ${tgt} 응답 없음 · ${node} 기준 연결은 성공, 응답 대기 중 시간 초과`],
            ['영향', '대상 시스템에서 처리됐을 수 있음 · JAG는 자동 재시도하지 않음(중복 처리 방지)'],
            [
              '조치',
              `① 대상 시스템 담당에게 거래 ID ${id}로 처리 여부 확인 → ② 미처리 확인 시에만 호출 측 재요청 안내 → ③ 같은 시간대 ${tgt} 지연이 반복되면 대시보드·인스턴스 관리에서 TGT 상태 확인`
            ],
            ['확인 위치', `대시보드(${tgt} 응답시간 추이) · Adapter 상세의 '${tgt}' 대상 서버 상태`]
          )
        }
      : callbackFailed
        ? {
            title: '원인 분석 · 조치 안내',
            accent: 'alert',
            fields: fields(
              ['판정', '업무 처리는 완료 · 결과 통보(Callback) 전달 실패'],
              ['원인', 'Callback 수신 서버 연결 거부 · 재전송 3회 모두 실패(1분·5분·15분 간격)'],
              ['영향', '호출 측 시스템이 처리 결과를 받지 못함 · 업무 데이터는 정상 반영'],
              ['조치', '① 호출 측 Callback 수신 서버 기동 여부 확인 → ② 복구 후 통신·비동기 관리의 재전송 기준에 따라 재전송 요청'],
              ['확인 위치', '통신·비동기 관리(재전송 기준) · 알림 설정 관리(전달 실패 알림 수신 여부)']
            )
          }
        : null;
  return {
    title: `${meta?.[2] || api?.[1] || apiId} · ${id}`,
    subtitle: `${date} ${req} · ${node}`,
    badges: [
      {
        label: callbackFailed ? '202 결과 전달 실패' : `${code} ${unknown ? '결과 미확인' : state}`,
        tone: blocked || unknown ? 'danger' : callbackFailed ? 'warning' : 'good'
      }
    ],
    metrics: [
      ['소요시간', elapsed],
      ['응답 코드', code],
      ['TGT 응답 코드', blocked || virtual ? '미호출' : unknown ? '응답 없음' : code],
      ['재시도', '0회']
    ],
    sections: [
      ...(diagnosis ? [diagnosis] : []),
      {
        title: '호출 정보',
        fields: fields(
          ['Method · 호출 URL', `${method} https://api.jag.corp.local:8443${concrete}?channel=WEB`],
          ['거래', `${apiId} · ${api?.[1] || meta?.[2] || '미확인'}`],
          ['거래 구분', virtual ? '가상 · 정해 둔 응답을 돌려줌(개발·테스트 전용)' : '실제'],
          // 목록·검색·내려받기와 같은 '기록 당시 인증된 호출 Client'를 쓴다(의견서 UI-12: 목록과 상세가 다르던 문제). 허용 Client 목록에서 추정하지 않는다.
          ['Client', recordedClient(id) === '—' ? '— (Client 인증 없는 수신)' : recordedClient(id)],
          ['호출 IP', pick(id, ['10.10.30.21', '10.10.40.11'])],
          ['SRC 통신 설정', `${meta?.[3] || 'ADH-0001 · 내부 업무 수신'} · 포트 ${srcPort} (HTTPS)`],
          ['적용 설정 버전', `거래 r25 · ${parseChannelRef(meta?.[3] || 'ADH-0001').adapter} r25${tgtAdapter ? ` · ${tgtAdapter} r25` : ''}`],
          ['수신 인스턴스', node],
          ['요청 크기', `${fmt(bodyBytes(requestBody(id, method)))} B`],
          ['상세 로그', `${detailLogStateLabel[logState]}${logState === 'STORED' ? ' · 평문' : ''}`]
        )
      },
      {
        title: '송신 정보',
        fields: blocked
          ? fields(['TGT 송신', '송신하지 않음 (인가 거부)'])
          : virtual
          ? fields(['TGT 송신', '송신하지 않음 (가상 응답)'], ['적용 규칙', '기본 응답 · 거래 상세의 [가상 응답]에서 관리'])
          : fields(
              ['TGT 통신 설정', `${tgt} (${tgtName})`],
              ['실제 대상 서버', `${tgtHost}${tgtServers.length > 1 ? ` (설정 안 ${tgtServers.length}대 중 분배)` : ''}`],
              ['송신 URL', `${method} https://${tgtHost}${(api?.[3] || '').split(' ')[1]?.replace('{id}', concrete.split('/').pop() || '') || concrete}`],
              ['TGT 응답', unknown ? `응답 없음 (${tgtTimeout} 제한 시간 초과 · 결과 미확인)` : `${code} · ${fmt(num(id, 90, 2400))} B`],
              ['응답 매핑', code === '200' ? 'RSP-ORD-001 (201 → 200)' : unknown ? 'RSP-COM-001 (→ 504)' : '적용 안 함 (원본 응답 전달)']
            )
      },
      {title: '처리 단계', table: {columns: ['단계', '시작', '소요', '결과'], rows: steps}},
      ...(logState === 'STORED'
        ? messages(id, method, concrete, api?.[3] || '', tgtHost, code, blocked, unknown, req, res, node, virtual)
        : [
            {
              title: `전문 (Header·Body) · ${detailLogStateLabel[logState]}`,
              fields: fields(
                ['상태', detailLogStateLabel[logState]],
                ['설명', detailLogStateHelp[logState]],
                ['보존 정책', `상세 로그 ${initialDbLog.retentionDays}일 · 최소 거래 이력 ${initialDbLog.historyRetentionDays === null ? '무기한' : initialDbLog.historyRetentionDays + '일'} (로그 설정 관리 · LOG-DEFAULT)`]
              ),
              noteTone: 'muted' as const,
              note: '미수집 · 저장 안 함 · 조회 권한 없음과 다른 상태입니다. 상세가 필요하면 보존 기간을 늘려도 이미 지워진 기록은 되살아나지 않습니다.'
            }
          ])
    ],
    links: [
      ...txLinks(apiId, meta?.[3] || null, virtual ? null : tgt),
      {label: 'Client 관리', route: 'clients'},
      {label: '인증 이력', route: 'auth-history'}
    ]
  };
}

/** 거래 표본 주문번호(전문 1~4구간 공통). */
const orderNoOf = (id: string) => `20261213${String(num(id, 1000, 9999))}`;
/** 수신 요청 Body. 호출 정보의 요청 크기와 전문 1구간 크기가 같은 원천을 쓴다(UTF-8 바이트). */
function requestBody(id: string, method: string): string {
  return method === 'GET' || method === 'DELETE'
    ? '(본문 없음)'
    : JSON.stringify(
        {
          orderNo: orderNoOf(id),
          channel: 'WEB',
          customer: {name: '홍*동', phone: '010-****-5821'},
          items: [
            {sku: 'SKU-100231', qty: 2, price: 12900},
            {sku: 'SKU-200118', qty: 1, price: 45000}
          ],
          payment: {method: 'CARD', amount: 70800}
        },
        null,
        2
      );
}
const bodyBytes = (body: string) => (body === '(본문 없음)' ? 0 : new TextEncoder().encode(body).length);

/** 거래 4구간 전문(수신 요청 → 송신 요청 → 원본 응답 → 최종 응답). 개인정보·인증값은 저장 시 마스킹된 형태. */
function messages(
  id: string,
  method: string,
  uri: string,
  tgtSpec: string,
  tgtHost: string,
  code: string,
  blocked: boolean,
  unknown: boolean,
  req: string,
  res: string,
  node: string,
  virtual: boolean
): DetailSection[] {
  const orderNo = orderNoOf(id);
  const reqBody = requestBody(id, method);
  const tgtPath = (tgtSpec.split(' ')[1] || uri).replace('{id}', uri.split('/').pop() || '');
  const okBody = JSON.stringify({resultCode: '0000', resultMessage: '정상 처리', data: {orderNo, status: 'ACCEPTED', acceptedAt: `2026-12-13T${res}+09:00`}}, null, 2);
  const finalBody = blocked
    ? JSON.stringify({code: '403', message: '허용되지 않은 호출', traceId: id}, null, 2)
    : unknown
      ? JSON.stringify({code: '504', message: '대상 응답 시간 초과', traceId: id}, null, 2)
      : JSON.stringify({code: '200', message: '정상 처리', data: {orderNo, status: 'ACCEPTED'}}, null, 2);
  const hdr = (lines: string[]) => lines.join('\n');
  const sections: DetailSection[] = [
    {
      title: '1. 수신 요청 · Client → JAG',
      accent: 'in',
      caption: `${req} · ${fmt(bodyBytes(reqBody))} B`,
      blocks: [
        {
          label: 'Header',
          content: hdr([
            `${method} ${uri}?channel=WEB HTTP/1.1`,
            'Host: api.jag.corp.local:8443',
            'Content-Type: application/json; charset=UTF-8',
            'Authorization: Bearer ****(마스킹)',
            `X-Request-ID: ${id}`,
            'X-Channel-Code: WEB',
            'User-Agent: shop-order-client/3.4.1'
          ])
        },
        {label: 'Body', caption: 'application/json', content: reqBody}
      ]
    }
  ];
  if (!blocked && !virtual)
    sections.push(
      {
        title: '2. 송신 요청 · JAG → TGT',
        accent: 'out',
        caption: `${req} · 요청 값 설정 FWD-COM-001 적용`,
        blocks: [
          {
            label: 'Header',
            content: hdr([
              `${method} ${tgtPath} HTTP/1.1`,
              `Host: ${tgtHost}`,
              'Content-Type: application/json; charset=UTF-8',
              `X-Trace-ID: ${id}`,
              `X-Gateway: ${node}`
            ])
          },
          {label: 'Body', caption: '수신 Body와 동일(변환 없음)', content: reqBody}
        ]
      },
      {
        title: '3. 원본 응답 · TGT → JAG',
        accent: 'out',
        caption: unknown ? '응답 없음' : `${res} · ${code === '200' ? '201 Created' : code}`,
        blocks: unknown
          ? [{label: '결과', content: '8초 제한 시간 내 응답을 받지 못했습니다.\n송신 여부: 송신 완료 · 처리 결과: 결과 불명 (자동 재시도하지 않음)'}]
          : [
              {label: 'Header', content: hdr(['HTTP/1.1 201 Created', 'Content-Type: application/json; charset=UTF-8', `Content-Length: ${okBody.length}`])},
              {label: 'Body', content: okBody}
            ]
      }
    );
  sections.push({
    title: `${blocked || virtual ? '2' : '4'}. 최종 응답 · JAG → Client`,
    accent: 'result',
    caption: `${res} · ${code}${virtual ? ' (가상 응답)' : code === '200' ? ' (응답 매핑 RSP-ORD-001 201 → 200)' : ''}`,
    blocks: [
      {
        label: 'Header',
        content: hdr([
          `HTTP/1.1 ${code} ${code === '200' ? 'OK' : code === '403' ? 'Forbidden' : 'Gateway Timeout'}`,
          'Content-Type: application/json; charset=UTF-8',
          `X-Request-ID: ${id}`,
          ...(virtual ? ['X-JAG-Virtual-Response: true', 'Cache-Control: no-store'] : [])
        ])
      },
      {label: 'Body', content: finalBody}
    ],
    note: '보존 30일 · 개인정보·인증값은 마스킹 저장',
    noteTone: 'muted'
  });
  return sections;
}

function instance(r: Row, d: Record<string, string[][]>, baseline: number): DetailView {
  const [id, addr, state, version, sync, level, role, mode = '개발', virtual = '차단'] = r;
  const adminOnly = role === '관리 전용';
  return {
    title: `${id} · ${addr}`,
    subtitle: `JAG 1.0.0 · Java 25 · Tomcat 11 · ${role}`,
    badges: [{label: state}, {label: sync}],
    metrics: [
      ['CPU', `${num(id, 18, 64)}%`],
      ['Heap 사용', `${num(id + 'h', 1, 3)}.${num(id, 0, 9)} / 4 GB`],
      ['활성 연결', `${num(id + 'c', 40, 220)}개`],
      adminOnly ? ['관리 세션', `${num(id + 's', 2, 9)}개`] : ['처리 중 거래', `${num(id + 't', 2, 40)}건`]
    ],
    sections: [
      // 이 인스턴스 설정 맞추기(04 U88 A): 지금 상태와 할 일을 맨 위에 둔다. 버튼은 상세 아래 같은 이름의 조치 묶음에 있다.
      {
        title: '이 인스턴스 설정 맞추기',
        fields: fields(
          [
            '지금 상태',
            adminOnly
              ? '해당 없음 · 관리 전용 인스턴스는 거래 실행 설정을 메모리에 올리지 않습니다'
              : sync === '일치'
              ? `일치 · 운영 설정 버전 ${baseline}과 같습니다. 할 일이 없습니다.`
              : `불일치 · 운영 설정 버전 ${baseline}, 이 인스턴스 ${version} → [재적재]로 맞춥니다(재시작 불필요).`
          ],
          ['승인된 변경 반영', '[적용 대기 보기] → 전체 인스턴스에 함께 적용합니다. 인스턴스 하나만 새 버전으로 올리지 않습니다.'],
          ['적용 실패·되돌리기', '[적용 이력 보기] → 그 회차 상세에서 [실패 인스턴스만 재적용] 또는 [롤백 요청].'],
          ['재기동과의 차이', '재기동하면 현재 운영 버전을 다시 읽을 뿐, 승인만 된 변경은 반영되지 않습니다(재기동 ≠ 적용).']
        )
      },
      {
        title: '서버 정보',
        fields: fields(
          ['호스트명', `jag-${id.slice(-2)}.corp.local`],
          ['주소', adminOnly ? `${addr} (관리 9443 · 업무 포트 닫힘)` : role === '게이트웨이 전용' ? `${addr} (업무 8443 · 관리 포트 닫힘)` : `${addr} (관리 9443 · 업무 8443)`],
          ['기동일시', '2026-12-01 02:10:33'],
          ['기동 회차', '1'],
          [
            '실행 역할',
            adminOnly
              ? '관리 전용 · 관리 화면·관리 API만 엽니다. 업무 수신 포트를 열지 않고 거래 실행 설정·Adapter 연결을 만들지 않아 업무 처리에 부하를 주지 않습니다.'
              : role === '게이트웨이 전용'
              ? '게이트웨이 전용 · 업무 거래만 처리합니다. 관리 화면·관리 API 경로는 열지 않습니다(접속 시 404).'
              : '게이트웨이·관리 겸용 · 서버를 나눌 수 없는 환경에서 한 인스턴스가 업무 거래와 관리 화면을 함께 처리합니다.'
          ],
          ['운영 모드', `${mode} · 배포 설정(jag.environment)과 서버 실행 환경이 일치하는지 기동 시 확인합니다. 화면·관리 API로 바꿀 수 없습니다.`],
          [
            '가상 응답',
            adminOnly
              ? '해당 없음 · 관리 전용 인스턴스는 업무 거래를 처리하지 않습니다.'
              : mode === '운영'
              ? '강제 차단 · 운영 모드에서는 권한과 관계없이 켤 수 없습니다.'
              : `${virtual} · 서버군 허용은 [운영 조치] 탭 '서버군 가상 응답 보호'에서 승인 후 적용합니다(기본 차단).`
          ],
          ['역할 변경 방법', '기동 설정 jag.node.roles(GATEWAY · ADMIN)를 바꾼 뒤 [Drain] → 재기동 → [복귀] 순서로 한 대씩 전환합니다. 화면에서는 바꾸지 않습니다.'],
          ['적용 설정 버전', adminOnly ? '해당 없음 · 관리 전용은 거래 실행 설정을 메모리에 올리지 않습니다' : `${version} · 2026-12-13 00:29:03 적용`],
          [
            '설정 일치',
            adminOnly
              ? '해당 없음 · 설정 적용 완료 판정(인스턴스 적용 확인) 대상에서 제외됩니다'
              : sync === '일치'
              ? '일치 · 메모리 설정이 DB 운영 기준(활성 버전)과 같습니다'
              : `불일치 · 운영 기준 버전 ${baseline}, 이 인스턴스 ${version} — [재적재]로 맞춥니다(재시작 불필요)`
          ],
          [
            '기동 시 적재',
            adminOnly
              ? '해당 없음 · 거래 실행 설정을 적재하지 않습니다'
              : `현재 운영 버전 ${baseline}을(를) 적재하고 일치를 확인한 뒤 거래를 받습니다. 승인만 된(적용 전) 변경은 재기동해도 반영되지 않습니다(재기동 ≠ 적용, 04 U86)`
          ],
          ['로그 레벨', level]
        )
      },
      // 관리 통신·동기화(04 U57): 관리 화면은 인스턴스를 직접 호출하지 않는다. 지시·결과는 DB 행, 변경 신호는 힌트, 인스턴스가 스스로 가져간다.
      {
        title: '관리 통신·적용',
        fields: fields(
          [
            '통신 방식',
            adminOnly
              ? 'DB 중개 · 적용 지시를 DB에 기록하고 결과(적용 확인)를 DB에서 읽습니다. 게이트웨이 인스턴스를 직접 호출하지 않습니다.'
              : 'DB 중개(혼합) · 변경 신호를 받으면 DB 운영 기준을 가져와 적용하고, 신호가 없어도 10초마다 스스로 대조합니다. 관리 수신 포트를 열지 않습니다.'
          ],
          ['마지막 상태 보고', `2026-12-13 00:31:0${num(id, 0, 9)} · 5초 주기(15초 이상 없으면 '응답 없음')`],
          ...(adminOnly
            ? []
            : ([
                ['변경 신호', '수신 정상 · 마지막 신호 2026-12-13 00:29:01'],
                ['마지막 대조', `2026-12-13 00:31:0${num(id + 'r', 0, 9)} · 운영 기준 버전 ${baseline}`],
                [
                  '최근 적용 결과',
                  sync === '일치'
                    ? `성공 · 버전 ${baseline} 준비 0.8초 · 원자 교체 완료(처리 중 거래는 시작 시점 설정으로 종료)`
                    : `실패 · 버전 ${baseline} 준비 중 키 KEY-SIG-002를 읽지 못함 → 버전 ${version}로 계속 처리, 자동 재시도 3회 후 중지. 원인 확인 뒤 [재적재]`
                ],
                ['운영 명령', '대기 없음 · 긴급 차단·Drain·로그 레벨은 2초 안에 수행하고 결과를 기록합니다']
              ] as [string, string][]))
        )
      },
      // 거래 기록 적재(04 U59): 기록은 인스턴스 저널에 먼저 내구 저장되고 묶음으로 DB에 적재된다. DB가 멈춰도 유실 없이 지연만 생긴다.
      ...(adminOnly
        ? []
        : [
            {
              title: '거래 기록 적재',
              fields: fields(
                ['상태', sync === '일치' ? '정상 · 적재 지연 없음' : '지연 · DB 응답이 느려 적재가 늦어지고 있습니다(기록은 저널에 보존 중)'],
                ['미적재 기록', sync === '일치' ? `${num(id + 'b', 20, 380)}건` : '48,210건'],
                ['가장 오래된 미적재', sync === '일치' ? `${num(id + 'a', 1, 4)}초 전 (정상 범위: 적재 주기 5초 × 3)` : '2분 14초 전 · 경보 기준 60초 초과'],
                ['마지막 적재', sync === '일치' ? `2026-12-13 00:31:0${num(id + 'l', 0, 9)} · ${num(id + 'n', 200, 900)}건` : '2026-12-13 00:29:07 · 재시도 중(다음 시도 8초 후)'],
                ['저널 저장소', `${sync === '일치' ? num(id + 'u', 3, 12) : 31}% 사용 · 경고 70% / 위험 85%(위험 시 신규 거래 거절, 기록은 버리지 않음)`],
                ['안내', '적재 주기·경보·임계는 [로그 설정 관리] > DB 공통 정책에서 바꿉니다. 지연이 계속되면 DB 상태와 [거래 로그 조회] 최신 시각을 확인하세요.']
              )
            }
          ]),
      ...(adminOnly
        ? [{title: 'Adapter 상태', fields: fields(['업무 Adapter', '열지 않음 · 관리 전용 인스턴스는 업무 수신·송신 연결을 만들지 않습니다'])}]
        : []),
      ...(adminOnly ? [] : [{
        title: 'Adapter 상태',
        caption: '최근 5분',
        table: {
          // 통신 설정 단위로 보인다(같은 Adapter의 Server·Client가 각각 한 행, 04 U79).
          columns: ['통신 설정', '역할', '연결', '처리량(TPS)', '오류', '상태'],
          rows: (d['adapter-channels'] || [])
            .filter(c => ['ADH-0001', 'ADH-0010', 'ADH-0012', 'ADT-0001'].includes(c[1]))
            .slice(0, 6)
            .map(c => [
              c[0],
              c[5] === '수신' ? `${c[4]} · SRC` : `${c[4]} · TGT`,
              `${num(id + c[0], 4, 90)}개`,
              String(num(id + c[0], 5, 140)),
              c[1] === 'ADH-0012' ? '64' : '0',
              c[1] === 'ADH-0012' ? '장애' : c[8]
            ])
        }
      }])
    ],
    // 적용 이력·적용 대기 이동은 아래 '이 인스턴스 설정 맞추기' 조치 묶음에 있다(04 U88 A).
    links: [{label: '서비스 통제 관리', route: 'service-controls'}]
  };
}

function serviceControl(r: Row): DetailView {
  const [id, target, kind, start, end, state] = r;
  return {
    title: `${target} ${kind} · ${id}`,
    subtitle: `${full(start)} ~ ${full(end)}`,
    badges: [{label: state}],
    sections: [
      {
        title: '통제 내용',
        fields: fields(
          ['대상', target],
          ['유형', kind],
          ['통제 기간', `${full(start)} ~ ${full(end)} (${kind === '점검 제한' ? '10분' : '5분'})`],
          ['통제 중 응답', '503 · 서비스 점검 중입니다. 잠시 후 다시 이용해 주세요.'],
          ['사유', kind === '점검 제한' ? '주문 시스템 정기 점검(CHG-2612-118)' : '결제 대상 연결 장애로 일시 차단(INC-2612-052)'],
          ['요청자 · 승인자', '김도현 · 정하은']
        )
      },
      {
        title: '영향 거래',
        table: {
          columns: ['거래 코드', '거래 이름', '최근 1시간 호출'],
          rows: target.includes('PAY')
            ? [['TRX-PAY-0001', '결제 승인', '1,284건'], ['TRX-PAY-0002', '결제 조회', '3,906건'], ['TRX-PAY-0003', '결제 취소', '87건']]
            : [['TRX-ORD-0002', '주문 조회', '5,412건']]
        }
      }
    ],
    // 통제 대상·통제 구간의 거래 로그. 대상이 거래면 거래 코드, 통신 설정·Adapter면 TGT 조건으로 연다.
    links: [
      {
        label: '통제 구간의 거래 로그',
        route: 'transaction-logs',
        conditions: [
          {label: '기간', value: `${full(start).replace(' ', 'T')}~${full(end).replace(' ', 'T')}`},
          target.startsWith('TRX-') ? {label: '거래 코드', value: target.split(' · ')[0]} : {label: 'TGT 통신 설정', value: target.split(' · ')[0]}
        ]
      }
    ]
  };
}

/**
 * 정책 상세와 수정 양식이 같은 예시 규칙을 쓰도록 하는 단일 시드.
 * 상세 표와 편집기 입력값이 어긋나면 운영자가 "저장된 값"을 오해하므로, 둘 다 이 함수의 결과만 사용한다.
 * 실제 제품에서는 서버가 돌려주는 정책 원본이 이 역할을 대신한다(검토용 예시 데이터).
 */
/** 검증 규칙 한 줄 요약(상세 표). 길이 단위(문자·byte)를 반드시 함께 보인다. */
function validationSummary(x: Record<string, string>): string {
  switch (x.condition) {
    case '허용값': return `허용값 ${x.allowed}`;
    case '데이터 타입': return `타입 ${x.dataType}`;
    case '정확한 길이': return `길이 = ${x.exact} ${x.unit}`;
    case '길이 범위': return `길이 ${x.min}~${x.max} ${x.unit}`;
    case '정규식': return `정규식 ${x.regex}`;
    case '복합': return `복합(${x.logic.startsWith('하나') ? 'OR' : 'AND'}) ` + x.terms.split('\n').map(t => t.split('\t').join(' ')).join(' / ');
    default: return x.condition;
  }
}
export function policySeed(screen: string, r: Row): {description: string; rules: Record<string, string>[]; fields?: Record<string, string>} | undefined {
  const id = r[0];
  const base = {encoding: 'UTF-8', namespace: '', offset: '0', length: '1', unit: '문자', delimiter: ',', index: '1', escape: '', quote: ''};
  switch (screen) {
    case 'value-extraction': {
      // TCP 전문 표본(ADT-0001: 'JAG1' + 명령코드 4 + 계좌 12 + 금액 8, EUC-KR 고정길이)의 위치 정의.
      const tcpFixed: Record<string, [string, string, string]> = {TCP_CMD: ['4', '4', '명령코드'], ACCT_NO: ['8', '12', '계좌번호'], TX_AMOUNT: ['20', '8', '거래 금액']};
      if (tcpFixed[id]) {
        const [offset, length] = tcpFixed[id];
        return {
          description: `${r[1]}(${id})를 TCP 요청 전문 본문의 ${offset}번째 byte부터 ${length}byte에서 읽습니다(EUC-KR).`,
          rules: [{...base, source: '고정길이', selector: '', offset, length, unit: 'byte', encoding: 'EUC-KR', missing: '오류', multiple: '오류'}]
        };
      }
      const lower = id.toLowerCase();
      const candidates = [
        {source: 'Header', selector: `X-${id.replace(/_/g, '-')}`},
        {source: 'JSON', selector: `$.header.${lower}`},
        {source: 'JSON', selector: `$.data.${lower}`},
        {source: 'XML', selector: `/Envelope/Header/${id}`},
        {source: 'Header', selector: `X-${id}`}
      ];
      const count = Math.max(1, Math.min(5, Number(r[3]) || 1));
      return {
        description: `${r[1]}(${id})를 ${r[2]} 전문에서 찾습니다. 위 위치부터 차례로 찾고 처음 찾은 값을 사용합니다.`,
        rules: candidates.slice(0, count).map((c, i) => ({
          ...base,
          ...c,
          missing: i === count - 1 ? '오류' : '다음 후보',
          multiple: '오류'
        }))
      };
    }
    case 'value-validation': {
      const rule = (x: Record<string, string>) => ({
        commands: '', allowed: '', dataType: '문자열', exact: '', min: '0', max: '80', unit: '문자', regex: '', logic: '모두 만족 (AND)', terms: '',
        whenItem: '', whenOp: '같음', whenValue: '', expression: '', ...x
      });
      if (id === 'VAL-COR-001')
        return {
          description: `${r[1]} · TCP 전문의 명령코드(TCP_CMD)에 따라 계좌번호·금액을 다르게 확인합니다.`,
          fields: {commandItem: 'TCP_CMD', sampleProtocol: 'TCP', cost: '1000'},
          rules: [
            rule({commands: '0101,0102', item: 'ACCT_NO', condition: '필수', errorCode: 'E-3001', message: '계좌번호 누락'}),
            rule({commands: '0101,0102', item: 'ACCT_NO', condition: '정확한 길이', exact: '12', unit: 'byte', errorCode: 'E-3002', message: '계좌번호 길이 오류'}),
            rule({commands: '0102', item: 'TX_AMOUNT', condition: '데이터 타입', dataType: '숫자 문자열', errorCode: 'E-3003', message: '금액 형식 오류'}),
            rule({commands: '0102', item: 'ACCT_NO', condition: '복합', logic: '하나 이상 만족 (OR)', terms: 'ACCT_NO\t시작\t3021\nACCT_NO\t시작\t1002', errorCode: 'E-3004', message: '지원하지 않는 계좌 종류'})
          ]
        };
      return {
        description: `${r[1]} · 업무 시스템 호출 전에 필수값과 형식을 확인합니다.`,
        rules: [
          rule({item: 'CHANNEL_CODE', condition: '허용값', allowed: 'WEB,APP,BATCH', errorCode: 'E-1001', message: '채널 코드 오류'}),
          rule({item: 'TRANSACTION_ID', condition: '정규식', regex: '^[A-Za-z0-9-]{20,36}$', errorCode: 'E-1002', message: '거래 ID 형식 오류'}),
          rule({item: 'ORDER_ID', condition: '정확한 길이', exact: '12', unit: '문자', errorCode: 'E-2001', message: '주문 번호 길이 오류'})
        ]
      };
    }
    case 'value-assignment':
      return {
        description: `${r[1]} · 대상 시스템으로 보내기 전에 ${r[3]} 값을 설정합니다.`,
        rules: [
          id === 'FWD-COM-001'
            ? {destination: 'HTTP Header', selector: 'X-Trace-ID', action: 'SET', source: '대표 거래 ID', item: '', fixed: '', condition: '항상', conflict: '명시 변경'}
            : {destination: 'JSON Body', selector: '$.header.systemCode', action: 'SET', source: '등록 항목', item: 'SYSTEM_CODE', fixed: '', condition: '항상', conflict: '기존 값 유지'}
        ]
      };
    case 'response-mapping': {
      const jag = r[2].startsWith('JAG.');
      return {
        description: `${r[1]} · ${jag ? 'JAG 자체 판정' : '대상 시스템 응답'} 코드를 호출자에게 표준 코드로 돌려줍니다.`,
        rules: [{stage: jag ? 'JAG 자체 오류' : '대상 응답', original: r[2], final: r[3], internal: `${id}-01`, message: r[4], headers: 'Content-Type: application/json'}],
        fields: {status: r[3]}
      };
    }
    case 'traffic-control':
      return {
        description: `${r[1]} · 초당 ${r[3]}건을 넘으면 ${r[4]}합니다.`,
        rules: [],
        fields: {scope: r[2] === '시스템' ? '시스템' : 'TGT', target: r[2] === '시스템' ? '' : r[2], rate: r[3], minute: String(Number(r[3]) * 60), burst: r[3], queue: '200', wait: '2000'}
      };
    default:
      return undefined;
  }
}

function policyTable(screen: string, r: Row): DetailSection[] {
  const id = r[0];
  switch (screen) {
    case 'value-extraction': {
      const rules = policySeed(screen, r)?.rules || [];
      return [
        {
          title: '추출 위치',
          caption: `${rules.length}개 · 위에서부터 먼저 찾은 값을 사용`,
          table: {
            columns: ['순서', '출처', '추출 위치', '누락 처리', '다중값 처리'],
            rows: rules.map((x, i) => [String(i + 1), x.source, x.selector, x.missing, x.multiple])
          }
        }
      ];
    }
    case 'value-validation': {
      const rules = policySeed(screen, r)?.rules || [];
      return [
        {
          title: '검증 규칙',
          table: {
            columns: ['적용 명령코드', '항목', '검사', '실패 시 오류'],
            rows: rules.map(x => [x.commands || '전체', x.item, validationSummary(x), `${x.errorCode} ${x.message}`])
          }
        }
      ];
    }
    case 'value-assignment': {
      const rules = policySeed(screen, r)?.rules || [];
      return [
        {
          title: '설정 규칙',
          table: {
            columns: ['대상 위치', '키', '동작', '값 출처', '충돌 처리'],
            rows: rules.map(x => [x.destination, x.selector, x.action, x.source === '등록 항목' ? `추출 항목 ${x.item}` : x.source, x.conflict])
          }
        }
      ];
    }
    case 'response-mapping':
      return [
        {
          title: '응답 변환',
          fields: fields(['원본 코드', r[2]], ['최종 코드', r[3]], ['최종 메시지', r[4]], ['응답 Body', `{"code":"${r[3]}","message":"${r[4]}"}`])
        }
      ];
    case 'traffic-control':
      return [
        {
          title: '처리 한도',
          fields: fields(
            ['적용 범위', r[2]],
            ['초당 처리 한도', `${r[3]} TPS`],
            ['동시 처리 한도', `${Math.round(Number(r[3]) / 5)}건`],
            ['대기 큐', '최대 200건 · 대기 2초'],
            ['초과 시 처리', `${r[4]} (429 · 잠시 후 다시 시도하세요)`]
          )
        },
        {
          title: '최근 초과 이벤트',
          caption: '최근 24시간',
          table: {columns: ['발생일시', '최대 TPS', '제한 건수'], rows: [['2026-12-12 21:04:10', String(Number(r[3]) + 42), '318건']]}
        }
      ];
    default:
      return [];
  }
}

/** 권한 그룹의 허용·거부 키. */
export type GrantReader = (group: string) => {keys: readonly string[]; denies: readonly string[]} | null;
/**
 * 메뉴·버튼 권한 요약(메뉴마다 허용된 버튼 묶음). 어디서 매칭되는지(권한 그룹)와 함께 보인다(04 U52·U85).
 * 거부(DENY)는 다른 그룹을 함께 받아도 우선한다.
 */
function grantSection(title: string, caption: string, g: ReturnType<GrantReader>, group: string): DetailSection {
  const keys = new Set(g?.keys || []),
    denies = new Set(g?.denies || []);
  const rows = permissionMenus()
    .map(m => {
      const allowed = m.actions.filter(a => keys.has(m.id + ':' + a) && !denies.has(m.id + ':' + a)).map(permLabel);
      const denied = m.actions.filter(a => denies.has(m.id + ':' + a)).map(permLabel);
      return allowed.length || denied.length ? [m.id, m.title, allowed.join(' · ') || '—', denied.join(' · ') || '—'] : null;
    })
    .filter((x): x is string[] => !!x);
  return {
    title,
    caption: g ? `${caption} · 메뉴 ${rows.length}개` : caption,
    table: {columns: ['메뉴 ID', '메뉴', '허용 버튼', '명시 거부'], rows: rows.map(x => x)},
    note: g ? `계정별 개별 권한은 없습니다. 바꾸려면 [권한 그룹 관리] → ${group} 상세의 [메뉴·버튼 권한] 표에서 허용을 바꾸고 저장하세요(즉시 반영).` : '권한 정보를 확인하지 못했습니다.',
    noteTone: 'muted'
  };
}
function account(r: Row, d: Record<string, string[][]>, sec?: AccountSecurity | null, grants?: GrantReader): DetailView {
  const [id, name, group, state, last] = r;
  // 최근 작업은 최신순(발생일시 내림차순) 5건만 보여 준다. 전체는 관리자 작업 이력에서 조회한다.
  const acts = (d['admin-audit'] || [])
    .filter(a => a[2] === id)
    .sort((a, b) => String(b[1]).localeCompare(String(a[1])))
    .slice(0, 5);
  const groupName = (d['role-groups'] || []).find(g => g[0] === group)?.[1] || group;
  const lockedText = sec?.locked ? `잠김 · 로그인 실패 ${sec.failures}회 (5회 연속 실패 시 잠금)` : '해제';
  return {
    title: `${name} · ${id}`,
    subtitle: `${sec?.department || pick(id, teams)} · 권한 그룹 ${groupName}`,
    badges: [
      {label: state === '중지' ? '사용 중지' : state, tone: state === '사용' ? 'good' : state === '잠금' ? 'danger' : 'warning'},
      ...(sec?.mustChangePassword ? [{label: '비밀번호 설정 대기', tone: 'warning' as const}] : []),
      ...(sec && /재등록|미등록/.test(sec.mfa) ? [{label: 'MFA 등록 필요', tone: 'warning' as const}] : [])
    ],
    sections: [
      {
        title: '계정 정보',
        fields: fields(
          ['로그인 ID', id],
          ['직원명', name],
          ['사번', sec ? sec.employeeNo.replace(/\d{3}$/, '***') : '보호'],
          ['부서', sec?.department || pick(id, teams)],
          ['이메일', sec?.email || `${id.slice(0, 2)}****@utililabs.example`],
          ['휴대폰', sec?.phone || '미등록'],
          ['권한 그룹', `${groupName} (${group})`],
          ['권한 유효기간', sec ? `${sec.validFrom} ~ ${sec.validTo || '종료일 없음'}` : '종료일 없음']
        )
      },
      {
        title: '로그인·보안 상태',
        fields: fields(
          ['최근 로그인', /\d/.test(last) ? `${full(last)} · 10.10.5.${num(id, 10, 90)}` : last],
          ['잠금 여부', lockedText],
          ['로그인 세션', sec ? (sec.sessions ? `${sec.sessions}개 사용 중` : '없음') : '없음'],
          [
            '비밀번호',
            sec?.mustChangePassword
              ? '초기화됨 · 다음 로그인 때 새로 설정'
              : sec
                ? `${sec.passwordChangedAt} 변경 · ${sec.passwordExpiresAt} 만료 예정 (90일 정책)`
                : '2026-10-02 변경'
          ],
          ['다중 인증(MFA)', sec?.mfa || 'OTP 앱 등록']
        )
      },
      grantSection('쓸 수 있는 메뉴·버튼', `권한 그룹 ${groupName}(${group})에서 받음`, grants?.(group) || null, group),
      {
        title: '최근 작업',
        caption: '최신순 5건',
        table: {columns: ['발생일시', '행위', '대상', '결과'], rows: acts.map(a => [full(a[1]).replace(/^(\d{2}-)/, '2026-$1'), a[3], a[4], a[5]])}
      }
    ],
    // '이 계정이 한 작업'(행위자)과 '이 계정에 한 작업'(대상 ID)을 나눈다.
    links: [
      {label: `${group} 권한 그룹`, route: 'role-groups', openId: group},
      {label: '이 계정이 한 작업', route: 'admin-audit', conditions: [{label: '기간', value: '2026-12-12T00:31:00~2026-12-13T00:31:00'}, {label: '행위자', value: id}]},
      {label: '이 계정에 한 작업', route: 'admin-audit', conditions: [{label: '기간', value: '2026-12-12T00:31:00~2026-12-13T00:31:00'}, {label: '대상 ID', value: id}]}
    ]
  };
}

function roleGroup(r: Row, d: Record<string, string[][]>, grants?: GrantReader): DetailView {
  const [id, name, count] = r;
  return {
    title: `${name} · ${id}`,
    subtitle: `소속 계정 ${count}명 · 이 그룹의 계정은 아래 메뉴·버튼만 쓸 수 있습니다`,
    badges: [{label: r[3]}],
    sections: [
      {
        title: '권한이 정해지는 방식',
        fields: fields(
          ['연결', '관리자 계정 → 권한 그룹(이 화면) → 메뉴·버튼 권한(메뉴 ID:행위)'],
          ['계정 지정', '[관리자 계정 관리]에서 계정마다 권한 그룹을 고릅니다'],
          ['버튼 권한 변경', '바로 아래 [메뉴·버튼 권한] 표에서 칸을 눌러 허용·해제하고 변경 사유와 함께 저장(로그인 중인 계정에도 즉시 반영)'],
          ['메뉴 보이기', '조회 권한이 없는 메뉴는 메뉴 목록에서 숨기고, 서버도 같은 권한으로 다시 막습니다']
        )
      },
      {
        title: '소속 계정',
        table: {
          columns: ['로그인 ID', '직원명', '계정 상태'],
          rows: (d['admin-accounts'] || []).filter(a => a[2] === id).slice(0, 8).map(a => [a[0], a[1], a[3]])
        }
      }
    ],
    links: [{label: '이 그룹의 계정', route: 'admin-accounts', conditions: [{label: '권한 그룹', value: id}]}, {label: '메뉴 관리', route: 'menu-management'}]
  };
}

function transfer(r: Row): DetailView {
  const [id, from, to, at, state] = r;
  const fail = state === '검증 실패';
  return {
    title: `${from} → ${to} 이관 · ${id}`,
    subtitle: `${full(at)} 생성 · 김도현`,
    badges: [{label: state}],
    metrics: [['포함 설정', '42건'], ['신규', '6건'], ['변경', '35건'], ['폐기', '1건']],
    sections: [
      {
        title: '포함 설정',
        table: {
          columns: ['구분', '건수', '주요 항목'],
          rows: [
            ['거래', '18건', 'TRX-ORD-0001 외 17개'],
            ['Adapter', '4건', 'ADH-0010, ADH-0012 외 2개'],
            ['호출량·부하 관리', '6건', 'TRF-ORD-001 외 5개'],
            ['응답 코드 관리', '14건', 'RSP-ORD-001 외 13개']
          ]
        }
      },
      {
        title: '검증 결과',
        table: {
          columns: ['항목', '내용', '결과'],
          rows: fail
            ? [
                ['환경 고유 값', 'TGT ADH-0012 서버 주소가 검증 환경 값(10.20.22.11)으로 포함됨', '실패'],
                ['참조 무결성', '모든 참조 대상 존재', '성공'],
                ['인증서', `${to} 환경에 CRT-PAY-002 미등록`, '실패']
              ]
            : [['참조 무결성', '모든 참조 대상 존재', '성공'], ['환경 고유 값', '검증 대기', '처리 대기']]
        }
      }
    ],
    links: [{label: '설정 적용 이력', route: 'deployment-history'}]
  };
}

function auditEvent(r: Row, d: Record<string, string[][]>): DetailView {
  const [id, at, actorId, action, target, result] = r;
  // 목록과 같은 '이름 (로그인 ID)' 표기(공통 규칙). 기록 당시 행위자이며 현재 계정 정보와 다를 수 있다.
  const account = (d['admin-accounts'] || []).find(a => a[0] === actorId || a[1] === actorId);
  const actor = /\(.+\)$/.test(actorId) ? actorId : actorId === 'SYSTEM' ? '시스템 자동 (SYSTEM)' : account ? `${account[1]} (${account[0]})` : actorId;
  return {
    title: `${action} · ${id}`,
    subtitle: `${actor} · ${full(at)}`,
    badges: [{label: result}],
    sections: [
      {
        title: '작업 정보',
        fields: fields(
          ['발생일시', full(at).replace(/^(\d{2}-)/, '2026-$1')],
          ['행위자', `${actor} · 기록 당시 행위자`],
          ['접속 IP', `10.10.5.${num(actorId, 10, 90)}`],
          ['행위', action],
          ['대상', target],
          ['결과', result],
          ['요청 ID', `req-${hex(id, 4).replace(/:/g, '').toLowerCase()}`]
        )
      },
      ...(action.includes('저장') || action.includes('변경')
        ? [{title: '변경 내용', table: {columns: ['항목', '변경 전', '변경 후'], rows: [['제한 시간', '5초', '8초'], ['사용 상태', '사용', '사용']]}}]
        : [])
    ],
    // AUD-05 대상 상세: 기록 당시 원천 ID 유형으로 원천 화면을 연다(이동한 화면이 조회 권한을 다시 확인).
    links: auditTarget(target)
  };
}
/** 감사 대상 ID → 원천 메뉴(유형별 명칭). 알 수 없는 유형은 링크를 두지 않는다. */
function auditTarget(target: string): {label: string; route: string; openId?: string}[] {
  const rules: [RegExp, string, string][] = [
    [/^REQ-/, '거래 신청 내역', 'api-requests'],
    [/^DEP-/, '설정 적용 이력', 'deployment-history'],
    [/^TRX-/, '거래 등록 관리', 'apis'],
    [/^(ATH|TKN)-/, '인증 정책 관리', 'auth-policies'],
    [/^(KEY|CRT|SEC)-/, '키·인증서 관리', 'keys-certificates'],
    [/^VAL-/, '값 검증 관리', 'value-validation'],
    [/^FWD-/, '값 설정 관리', 'value-assignment'],
    [/^RSP-/, '응답 코드 관리', 'response-mapping'],
    [/^TRF-/, '호출량·부하 관리', 'traffic-control'],
    [/^(TMO|HLC|ASY)-/, '통신·비동기 관리', 'communication-policies'],
    [/^CLI-/, 'Client 관리', 'clients'],
    [/^ALT-/, '알림 설정 관리', 'notifications'],
    [/^CTL-/, '서비스 통제 관리', 'service-controls'],

    [/^SCH-/, '스케줄 관리', 'schedules'],
    [/^CAL-/, '영업일 캘린더 관리', 'calendars'],
    [/^RUN-/, '실행 현황 조회', 'executions'],
    [/^JAG-/, '인스턴스 관리', 'instances'],
    [/^AD[HTKRSLJ]-/, 'Adapter 관리', 'adapters']
  ];
  const hit = rules.find(([re]) => re.test(target));
  // '대상 상세'는 한 건을 연다: 기록 당시 객체 ID로 단건을 찾고, 없거나 권한 밖이면 이동한 화면이 이유를 보인다(다른 건을 대신 열지 않음).
  const id = target.trim().split(/\s+/)[0];
  return hit ? [{label: `대상 상세 · ${hit[1]}`, route: hit[2], openId: id}] : [];
}

/**
 * 정책 사용처(04 U83): 표본 상수가 아니라 등록 거래의 참조 정책(02 B 원천표 420)과 Adapter의 호출량 정책에서 계산한다.
 * 거래·Adapter를 누르면 그 상세가 열린다. 사용처가 없으면 없다고 보인다(사용 중지·폐기 판단 근거).
 */
function policyUsage(id: string, d: Readonly<Record<string, readonly Row[]>>): DetailSection[] {
  const name = (screen: string, x: string) => (d[screen] || []).find(r => r[0] === x)?.[1] || '미등록';
  const trades = apiReferenceTables[1]
    .slice(1)
    .filter(r => String(r[1]).split(',').map(v => v.trim()).includes(id))
    .map(r => [String(r[0]), name('apis', String(r[0]))]);
  // 호출량·부하 정책은 Adapter 단위로도 쓴다: 같은 Adapter를 대상으로 한 정책이 있으면 그것, 없으면 공통 정책(TRF-COM-001).
  const own = new Map((d['traffic-control'] || []).filter(r => /^AD[A-Z]-\d{4}$/.test(String(r[2]))).map(r => [String(r[2]), String(r[0])]));
  const adapters = id.startsWith('TRF-')
    ? (d.adapters || []).filter(r => (own.get(String(r[0])) || 'TRF-COM-001') === id).map(r => [String(r[0]), String(r[1])])
    : [];
  // 값 추출 항목은 값 검증·값 설정 규칙이 등록 항목으로 참조한다(규칙의 item·terms에 항목 ID).
  const rulesUsing = (['value-validation', 'value-assignment'] as const)
    .flatMap(screen => (d[screen] || []).map(r => [screen, r] as const))
    .filter(([screen, r]) => (policySeed(screen, r)?.rules || []).some(x => x.item === id || String(x.terms || '').split(/\s|\n/).includes(id)))
    .map(([screen, r]) => [String(r[0]), String(r[1]), screen === 'value-validation' ? '값 검증 관리' : '값 설정 관리']);
  const out: DetailSection[] = [
    ...(rulesUsing.length
      ? [
          {
            title: '이 항목을 쓰는 규칙',
            caption: `${rulesUsing.length}건`,
            table: {columns: ['정책 ID', '정책 이름', '메뉴'], rows: rulesUsing}
          }
        ]
      : []),
    {
      title: '사용 거래',
      caption: `${trades.length}건 · 거래 코드를 누르면 거래 상세`,
      ...(trades.length
        ? {table: {columns: ['거래 코드', '거래 이름'], rows: trades, open: {route: 'apis', column: 0}}}
        : {note: '이 정책을 직접 참조하는 거래가 없습니다.', noteTone: 'muted' as const})
    }
  ];
  if (adapters.length)
    out.push({
      title: '사용 Adapter',
      caption: `${adapters.length}개 · 이 Adapter로 가는 거래에 호출 한도가 적용됩니다`,
      table: {columns: ['Adapter ID', 'Adapter 이름'], rows: adapters, open: {route: 'adapters', column: 0}}
    });
  return out;
}

function genericPolicy(screen: string, r: Row, title: string, d: Readonly<Record<string, readonly Row[]>>): DetailView {
  const head = [r[0], r[1]];
  return {
    title: `${head[1]} · ${head[0]}`,
    subtitle: title,
    badges: r.filter(v => /^(사용|미사용|적용 완료|적용 대기|검증됨)$/.test(v)).map(v => ({label: v})),
    sections: [...policyTable(screen, r), ...policyUsage(String(r[0]), d)]
  };
}

/**
 * Scope 상세: 이 Scope로 호출할 수 있는 거래와 이 Scope를 받은 Client를 잇는다(관계는 등록 화면 기본값과 같은 규칙:
 * Scope 접두어 = 거래 코드의 시스템 코드 = Client 연계 시스템). 사용 거래 수는 목록의 '사용 거래 수'와 같다.
 */
function scopeDetail(r: Row, d: Readonly<Record<string, readonly Row[]>>): DetailView {
  const [id, name, issuer, count, use, state] = r;
  const sys = String(id).split('.')[0];
  const trades = (d.apis || []).filter(a => String(a[0]).includes('-' + sys.toUpperCase() + '-')).slice(0, Number(count) || 0);
  const holders = (d.clients || []).filter(c => String(c[2]).toLowerCase().slice(0, 3) === sys);
  return {
    title: `${name} · ${id}`,
    subtitle: `Scope 관리 · 인증 서버 ${issuer}`,
    badges: [{label: use, tone: use === '사용' ? undefined : 'neutral'}, ...(state ? [{label: state, tone: 'neutral' as const}] : [])],
    metrics: [
      ['사용 거래', `${trades.length}개`],
      ['이 Scope를 받은 Client', `${holders.length}개`]
    ],
    sections: [
      {title: '기본 정보', fields: fields(['Scope ID', id], ['Scope 이름', name], ['인증 서버', issuer], ['사용 여부', use], ['적용 상태', state])},
      {
        title: '사용 거래',
        caption: '이 Scope가 있는 토큰으로 호출할 수 있는 거래입니다. 거래 코드를 누르면 거래 상세로 이동합니다.',
        table: {columns: ['거래 코드', '거래 이름', 'SRC Endpoint'], rows: trades.map(a => [String(a[0]), String(a[1]), String(a[2])]), open: {route: 'apis', column: 0}}
      },
      {
        title: '이 Scope를 받은 Client',
        caption: 'Scope를 사용 중지하면 이 Client들의 토큰으로는 위 거래를 호출할 수 없습니다.',
        table: {columns: ['Client ID', 'Client 이름', '연계 시스템'], rows: holders.map(c => [String(c[0]), String(c[1]), String(c[2])]), open: {route: 'clients', column: 0}}
      }
    ]
  };
}
const titles: Record<string, string> = {
  'value-extraction': '값 추출 관리',
  'value-validation': '값 검증 관리',
  'value-assignment': '값 설정 관리',
  'response-mapping': '응답 코드 관리',
  'traffic-control': '호출량·부하 관리'
};

export function createDetailReader(
  rows: Rows,
  accountSecurity?: (id: string) => AccountSecurity | null,
  /** 등록 화면의 저장값(목록 열에 없는 값 포함). 상세 문장(발송 조건·보존 기간)에 쓴다. */
  values?: (screen: string, id: string) => Promise<Readonly<Record<string, string>> | null>,
  /** 권한 그룹별 허용·거부(계정·권한 그룹 상세의 권한 요약). */
  grants?: GrantReader
) {
  return async (screen: string, id: string): Promise<DetailView | null> => {
    const d = rows();
    if (screen === 'notification-recipients') {
      const g = recipientRows.find(x => x[0] === id);
      return g ? recipientDetail(g, d.notifications || []) : null;
    }
    const r = (d[screen] || []).find(x => x[0] === id);
    if (!r) return null;
    switch (screen) {
      case 'log-settings-file':
        return fileLogDetail(r, (await values?.(screen, id)) || null, d);
      case 'notifications':
        return notificationRuleDetail(r, (await values?.(screen, id)) || null);
      case 'clients':
        return clients(r, d);
      case 'keys-certificates':
        return certificates(r);
      case 'tokens':
        return tokens(r);
      case 'auth-history':
        return authEvent(r);
      case 'transaction-logs':
        return transaction(r, d);
      case 'instances':
        // 운영 기준 버전 = 적용 이력에서 실제로 적용된 최신 버전(예약·취소 제외).
        return instance(r, d, latestAppliedVersion(d['deployment-history'] || []));
      case 'service-controls':
        return serviceControl(r);
      case 'scopes':
        return scopeDetail(r, d);
      case 'admin-accounts':
        return account(r, d, accountSecurity?.(id), grants);
      case 'role-groups':
        return roleGroup(r, d, grants);
      case 'config-transfer':
        return transfer(r);
      case 'admin-audit':
        return auditEvent(r, d);
      // 거래 실행 관리(04 U69): 처리 단계 거래 ↔ 스케줄 ↔ 캘린더 ↔ 실행 건을 서로 잇는다.
      case 'jobs':
        return jobDetail(r, d);
      case 'schedules':
        return scheduleDetail(r, d);
      case 'calendars':
        return calendarDetail(r);
      case 'executions':
        return executionDetail(r, d);
      default:
        return titles[screen] ? genericPolicy(screen, r, titles[screen], d) : null;
    }
  };
}
