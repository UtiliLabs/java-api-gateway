import type {AccountSecurity} from '../src/features/admin-accounts/model/admin-account-contract';
import {apiReferenceTables} from './api-references';
import type {DetailSection, DetailView} from '../src/shared/ui/pages/detail-view';
import {approvedTransactionRows, virtualTransactions} from './history-periods';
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
  // Client가 호출하는 API: API별 허용 Client 표(api-references)에서 이 Client가 들어 있는 API.
  const apis = (d.apis || []).filter(a => apiReferenceTables[0].some(x => x[0] === a[0] && x[1].includes(id)) || h(id + a[0]) % 9 === 0).slice(0, 5);
  // 사용하지 않는 Client는 최근 24시간 호출이 없다.
  const calls = active ? num(id, 1800, 64000) : 0;
  const errors = active ? num(id + 'e', 0, 40) : 0;
  return {
    title: `${name} · ${id}`,
    subtitle: `${system} 시스템 · ${channel} 채널 · ${pick(id, teams)}`,
    badges: [{label: active ? '사용' : '미사용', tone: active ? undefined : 'neutral'}, {label: mtls ? 'OAuth + mTLS' : 'OAuth', tone: 'neutral'}],
    metrics: [
      ['사용 API', `${apis.length}개`],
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
          ['설명', `${name} 서비스에서 JAG API를 호출하는 운영 Client`]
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
          columns: ['API ID', 'API 이름', 'Method / 수신 URI', 'Scope', '허용 기간'],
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
    links: [
      {label: '토큰 관리', route: 'tokens'},
      {label: '인증 이력', route: 'auth-history'},
      {label: '거래 로그 조회', route: 'transaction-logs'}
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
  const usedBy: Record<string, string[][]> = {
    'JWT 서명': [['OAuth 토큰 서명', 'ATH-COM-001', '자체 인증 서버']],
    'TLS 서버': [['SRC Adapter · 서버 인증서', `SAH-${sys}-${num3}`, name.replace(' 인증서', '')]],
    'TLS Client': [['TGT Adapter · 송신 인증서', `TAH-${sys}-${num3}`, name.replace(' 송신 인증서', '')]],
    '호출자 신뢰 CA': [['SRC Adapter · 호출자 확인', 'SAH-FIN-001', '금융 기관 연계'], ['SRC Adapter · 호출자 확인', 'SAH-GOV-001', '공공 기관 연계']],
    '호출자 인증서': [['Client · 연결 인증서', 'CLI-ERP-001', 'ERP 주문 연계']],
    '대상 신뢰 CA': [['TGT Adapter · 서버 확인', 'TAH-ORD-001', '주문 시스템'], ['TGT Adapter · 서버 확인', 'TAH-PAY-001', '결제 시스템']]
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
        ? [{label: 'Client 관리', route: 'clients'}, {label: 'SRC Adapter', route: 'adapters'}]
        : use === 'TLS Client' || use === '대상 신뢰 CA'
          ? [{label: 'TGT Adapter', route: 'adapters-tgt'}]
          : use === 'JWT 서명'
            ? [{label: '인증 정책 관리', route: 'auth-policies'}]
            : [{label: 'SRC Adapter', route: 'adapters'}]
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
    links: [{label: 'Client 관리', route: 'clients'}, {label: '인증 이력', route: 'auth-history'}]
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
          ['대상 API', tls ? '해당 없음 (API를 찾기 전 연결 단계)' : pick(id, ['API-ORD-0001 주문 등록', 'API-ORD-0002 주문 조회', 'API-ERP-0002 전표 조회'])],
          ['요청 Scope', tls ? '해당 없음' : denied ? 'ord.write' : 'ord.read'],
          ['결과', result],
          ['거부 사유', tls && denied ? '등록되지 않은 호출자 인증서 · 지문 ' + hex(id + 'fp', 8) : denied ? 'Client에 허용되지 않은 Scope(ord.write)' : '해당 없음 (성공)'],
          ['처리 인스턴스', pick(id, ['JAG-01', 'JAG-02'])],
          ['연관 거래 ID', tls ? `없음 · 연결 추적 번호 TLS-${hex(id, 4).replace(/:/g, '')}` : `ORD20261213${String(num(id, 1, 9999)).padStart(4, '0')}`]
        )
      }
    ],
    links: [{label: 'Client 관리', route: 'clients'}, {label: '거래 로그 조회', route: 'transaction-logs'}]
  };
}

function transaction(r: Row, d: Record<string, string[][]>): DetailView {
  const [id, apiId, date, req, res, elapsed, codeState] = r;
  const [code, state] = codeState.split(' / ');
  const meta = approvedTransactionRows.find(x => x[0] === id);
  const api = (d.apis || []).find(a => a[0] === apiId);
  const [method, uri] = (api?.[2] || 'GET /').split(' ');
  const tgt = meta?.[4] ?? null;
  const tgtRow = tgt ? (d['adapters-tgt'] || []).find(t => t[0] === tgt) : undefined;
  const concrete = uri.replace('{id}', String(num(id, 100000, 999999)));
  const blocked = code === '403';
  // 가상 응답(개발·테스트 전용): 인증·정책은 그대로 거치고 TGT만 호출하지 않는다.
  const virtual = virtualTransactions.has(id);
  const unknown = state === '결과 불명';
  // 비동기 접수(202) 후 업무는 완료됐지만 결과 Callback 전달에 실패한 거래.
  const callbackFailed = codeState.includes('전달 실패');
  const node = meta?.[1] || 'JAG-01';
  const tgtHost = tgtRow?.[2] || '10.10.20.11:8443';
  const tgtTimeout = tgtRow?.[4] || '8초';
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
          ['조치', '① Client 관리에서 해당 Client의 Scope에 ord.write 부여 신청 → ② 승인·동기화 후 호출 측에 재호출 안내'],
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
            ['확인 위치', `대시보드(${tgt} 응답시간 추이) · TGT Adapter ${tgt} 연결 서버 상태`]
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
          ['API', `${apiId} · ${api?.[1] || meta?.[2] || '미확인'}`],
          ['거래 구분', virtual ? '가상 · 정해 둔 응답을 돌려줌(개발·테스트 전용)' : '실제'],
          ['Client', pick(id, ['CLI-SHOP-001', 'CLI-ERP-001'])],
          ['호출 IP', pick(id, ['10.10.30.21', '10.10.40.11'])],
          ['SRC Adapter', `${meta?.[3] || 'SAH-INT-001'} · 포트 8443 (HTTPS)`],
          ['수신 인스턴스', node],
          ['요청 크기', `${fmt(bodyBytes(requestBody(id, method)))} B`]
        )
      },
      {
        title: '송신 정보',
        fields: blocked
          ? fields(['TGT 송신', '송신하지 않음 (인가 거부)'])
          : virtual
          ? fields(['TGT 송신', '송신하지 않음 (가상 응답)'], ['적용 규칙', '기본 응답 · API 상세의 [가상 응답]에서 관리'])
          : fields(
              ['TGT Adapter', `${tgt} · ${tgtRow?.[1] || ''}`],
              ['송신 URL', `${method} https://${tgtRow?.[2] || '10.10.20.11:8443'}${(api?.[3] || '').split(' ')[1]?.replace('{id}', concrete.split('/').pop() || '') || concrete}`],
              ['TGT 응답', unknown ? `응답 없음 (${tgtTimeout} 제한 시간 초과 · 결과 미확인)` : `${code} · ${fmt(num(id, 90, 2400))} B`],
              ['응답 매핑', code === '200' ? 'RSP-ORD-001 (201 → 200)' : unknown ? 'RSP-COM-001 (→ 504)' : '적용 안 함 (원본 응답 전달)']
            )
      },
      {title: '처리 단계', table: {columns: ['단계', '시작', '소요', '결과'], rows: steps}},
      ...messages(id, method, concrete, api?.[3] || '', tgtHost, code, blocked, unknown, req, res, node, virtual)
    ],
    links: [
      {label: 'API 등록 관리', route: 'apis'},
      {label: 'TGT Adapter', route: 'adapters-tgt'},
      {label: 'Client 관리', route: 'clients'},
      {label: '인증 이력', route: 'auth-history'},
      {label: '대시보드', route: 'dashboard'}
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

function instance(r: Row, d: Record<string, string[][]>): DetailView {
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
              : `${virtual} · 서버군 허용은 [운영 조치] 탭 '서버군 가상 응답 보호'에서 승인 후 동기화합니다(기본 차단).`
          ],
          ['역할 변경 방법', '기동 설정 jag.node.roles(GATEWAY · ADMIN)를 바꾼 뒤 [Drain] → 재기동 → [복귀] 순서로 한 대씩 전환합니다. 화면에서는 바꾸지 않습니다.'],
          ['적용 설정 버전', adminOnly ? '해당 없음 · 관리 전용은 거래 실행 설정을 메모리에 올리지 않습니다' : `${version} · 2026-12-13 00:29:03 적용`],
          [
            '설정 일치',
            adminOnly
              ? '해당 없음 · 설정 동기화 완료 판정(인스턴스 적용 확인) 대상에서 제외됩니다'
              : sync === '일치'
              ? '일치 · 메모리 설정이 DB 운영 기준(활성 버전)과 같습니다'
              : `불일치 · 운영 기준 버전 25, 이 인스턴스 ${version} — [재적재]로 맞춥니다(재시작 불필요)`
          ],
          ['로그 레벨', level]
        )
      },
      // 관리 통신·동기화(04 U57): 관리 화면은 인스턴스를 직접 호출하지 않는다. 지시·결과는 DB 행, 변경 신호는 힌트, 인스턴스가 스스로 가져간다.
      {
        title: '관리 통신·동기화',
        fields: fields(
          [
            '통신 방식',
            adminOnly
              ? 'DB 중개 · 동기화 지시를 DB에 기록하고 결과(적용 확인)를 DB에서 읽습니다. 게이트웨이 인스턴스를 직접 호출하지 않습니다.'
              : 'DB 중개(혼합) · 변경 신호를 받으면 DB 운영 기준을 가져와 적용하고, 신호가 없어도 10초마다 스스로 대조합니다. 관리 수신 포트를 열지 않습니다.'
          ],
          ['마지막 상태 보고', `2026-12-13 00:31:0${num(id, 0, 9)} · 5초 주기(15초 이상 없으면 '응답 없음')`],
          ...(adminOnly
            ? []
            : ([
                ['변경 신호', '수신 정상 · 마지막 신호 2026-12-13 00:29:01'],
                ['마지막 대조', `2026-12-13 00:31:0${num(id + 'r', 0, 9)} · 운영 기준 버전 25`],
                [
                  '최근 적용 결과',
                  sync === '일치'
                    ? '성공 · 버전 25 준비 0.8초 · 원자 교체 완료(처리 중 거래는 시작 시점 설정으로 종료)'
                    : `실패 · 버전 25 준비 중 키 KEY-SIG-002를 읽지 못함 → 버전 ${version}로 계속 처리, 자동 재시도 3회 후 중지. 원인 확인 뒤 [재적재]`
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
          columns: ['Adapter', '구분', '연결', '처리량(TPS)', '오류', '상태'],
          rows: [
            ...(d.adapters || []).slice(0, 2).map(a => [a[0], 'SRC', `${num(id + a[0], 20, 90)}개`, String(num(id + a[0], 10, 140)), '0', '정상']),
            ...(d['adapters-tgt'] || []).slice(0, 3).map(a => [
              a[0],
              'TGT',
              `${num(id + a[0], 4, 30)}개`,
              String(num(id + a[0], 5, 90)),
              a[0] === 'TAH-PAY-001' ? '64' : '0',
              a[0] === 'TAH-PAY-001' ? '장애' : '정상'
            ])
          ]
        }
      }])
    ],
    links: [{label: '설정 적용 이력', route: 'deployment-history'}, {label: '서비스 통제 관리', route: 'service-controls'}]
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
        title: '영향 API',
        table: {
          columns: ['API ID', 'API 이름', '최근 1시간 호출'],
          rows: target.includes('PAY')
            ? [['API-PAY-0001', '결제 승인', '1,284건'], ['API-PAY-0002', '결제 조회', '3,906건'], ['API-PAY-0003', '결제 취소', '87건']]
            : [['API-ORD-0002', '주문 조회', '5,412건']]
        }
      }
    ],
    links: [{label: '거래 로그 조회', route: 'transaction-logs'}]
  };
}

/**
 * 정책 상세와 수정 양식이 같은 예시 규칙을 쓰도록 하는 단일 시드.
 * 상세 표와 편집기 입력값이 어긋나면 운영자가 "저장된 값"을 오해하므로, 둘 다 이 함수의 결과만 사용한다.
 * 실제 제품에서는 서버가 돌려주는 정책 원본이 이 역할을 대신한다(검토용 예시 데이터).
 */
export function policySeed(screen: string, r: Row): {description: string; rules: Record<string, string>[]; fields?: Record<string, string>} | undefined {
  const id = r[0];
  const base = {encoding: 'UTF-8', namespace: '', offset: '0', length: '1', unit: '문자', delimiter: ',', index: '1', escape: '', quote: ''};
  switch (screen) {
    case 'value-extraction': {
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
    case 'value-validation':
      return {
        description: `${r[1]} · 업무 시스템 호출 전에 필수값과 형식을 확인합니다.`,
        rules: [
          {item: 'CHANNEL_CODE', condition: '복합', expression: "CHANNEL_CODE in ['WEB','APP','BATCH']", errorCode: 'E-1001', message: '채널 코드 오류', min: '0', max: '80', unit: '문자', regex: ''},
          {item: 'TRANSACTION_ID', condition: '정규식', expression: "TRANSACTION_ID.matches('^[A-Za-z0-9-]{20,36}$')", errorCode: 'E-1002', message: '거래 ID 형식 오류', min: '20', max: '36', unit: '문자', regex: '^[A-Za-z0-9-]{20,36}$'},
          {item: 'ORDER_ID', condition: '정규식', expression: "ORDER_ID.matches('^[0-9]{12}$')", errorCode: 'E-2001', message: '주문 번호 형식 오류', min: '12', max: '12', unit: '문자', regex: '^[0-9]{12}$'}
        ]
      };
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
            columns: ['항목', '조건', '실패 시 응답'],
            rows: rules.map(x => [x.item, x.expression, `400 · ${x.errorCode} ${x.message}`])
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

function account(r: Row, d: Record<string, string[][]>, sec?: AccountSecurity | null): DetailView {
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
      {
        title: '최근 작업',
        caption: '최신순 5건',
        table: {columns: ['발생일시', '행위', '대상', '결과'], rows: acts.map(a => [full(a[1]).replace(/^(\d{2}-)/, '2026-$1'), a[3], a[4], a[5]])}
      }
    ],
    links: [{label: '권한 그룹 관리', route: 'role-groups'}, {label: '관리자 작업 이력', route: 'admin-audit'}]
  };
}

function roleGroup(r: Row, d: Record<string, string[][]>): DetailView {
  const [id, name, count] = r;
  return {
    title: `${name} · ${id}`,
    subtitle: `소속 계정 ${count}명`,
    badges: [{label: r[3]}],
    sections: [
      {
        title: '소속 계정',
        table: {
          columns: ['로그인 ID', '직원명', '계정 상태'],
          rows: (d['admin-accounts'] || []).filter(a => a[2] === id).slice(0, 8).map(a => [a[0], a[1], a[3]])
        }
      }
    ],
    links: [{label: '관리자 계정 관리', route: 'admin-accounts'}, {label: '메뉴 관리', route: 'menu-management'}]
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
            ['API', '18건', 'API-ORD-0001 외 17개'],
            ['TGT Adapter', '4건', 'TAH-ORD-001, TAH-PAY-001 외 2개'],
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
                ['환경 고유 값', 'TGT TAH-PAY-001 서버 주소가 검증 환경 값(10.20.22.11)으로 포함됨', '실패'],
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

function auditEvent(r: Row): DetailView {
  const [id, at, actor, action, target, result] = r;
  return {
    title: `${action} · ${id}`,
    subtitle: `${actor} · ${full(at)}`,
    badges: [{label: result}],
    sections: [
      {
        title: '작업 정보',
        fields: fields(
          ['발생일시', full(at).replace(/^(\d{2}-)/, '2026-$1')],
          ['행위자', actor],
          ['접속 IP', `10.10.5.${num(actor, 10, 90)}`],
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
function auditTarget(target: string): {label: string; route: string}[] {
  const rules: [RegExp, string, string][] = [
    [/^REQ-/, 'API 신청 내역', 'api-requests'],
    [/^DEP-/, '설정 적용 이력', 'deployment-history'],
    [/^API-/, 'API 등록 관리', 'apis'],
    [/^SA[HKR]-/, 'SRC Adapter 관리', 'adapters'],
    [/^(ATH|TKN)-/, '인증 정책 관리', 'auth-policies'],
    [/^(KEY|CRT)-/, '키·인증서 관리', 'keys-certificates'],
    [/^VAL-/, '값 검증 관리', 'value-validation'],
    [/^FWD-/, '값 설정 관리', 'value-assignment'],
    [/^RSP-/, '응답 코드 관리', 'response-mapping'],
    [/^TRF-/, '호출량·부하 관리', 'traffic-control'],
    [/^(TMO|HLC|ASY)-/, '통신·비동기 관리', 'communication-policies'],
    [/^CLI-/, 'Client 관리', 'clients'],
    [/^ALT-/, '알림 설정 관리', 'notifications'],
    [/^CTL-/, '서비스 통제 관리', 'service-controls'],
    [/^JAG-/, '인스턴스 관리', 'instances'],
    [/^TA[HKR]-/, 'TGT Adapter 관리', 'adapters-tgt']
  ];
  const hit = rules.find(([re]) => re.test(target));
  return hit ? [{label: `대상 상세 · ${hit[1]}`, route: hit[2]}] : [];
}

function genericPolicy(screen: string, r: Row, title: string): DetailView {
  const head = [r[0], r[1]];
  return {
    title: `${head[1]} · ${head[0]}`,
    subtitle: title,
    badges: r.filter(v => /^(사용|미사용|적용 완료|적용 대기|검증됨)$/.test(v)).map(v => ({label: v})),
    sections: [
      ...policyTable(screen, r),
      {
        title: '사용처',
        table: {
          columns: ['구분', '대상 ID', '이름'],
          rows: [['API', 'API-ORD-0001', '주문 등록'], ['API', 'API-ORD-0002', '주문 조회'], ['SRC Adapter', 'SAH-INT-001', '내부 업무 연계']].slice(0, num(r[0], 1, 3))
        }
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

export function createDetailReader(rows: Rows, accountSecurity?: (id: string) => AccountSecurity | null) {
  return async (screen: string, id: string): Promise<DetailView | null> => {
    const d = rows();
    const r = (d[screen] || []).find(x => x[0] === id);
    if (!r) return null;
    switch (screen) {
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
        return instance(r, d);
      case 'service-controls':
        return serviceControl(r);
      case 'admin-accounts':
        return account(r, d, accountSecurity?.(id));
      case 'role-groups':
        return roleGroup(r, d);
      case 'config-transfer':
        return transfer(r);
      case 'admin-audit':
        return auditEvent(r);
      default:
        return titles[screen] ? genericPolicy(screen, r, titles[screen]) : null;
    }
  };
}
