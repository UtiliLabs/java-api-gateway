/**
 * 인증·보안 관리 상세 읽기 모델(검토 대역): Client · 인증 정책 · Scope · 키·인증서 · 토큰 · 인증 이력.
 * 등록 양식이 있는 메뉴는 specSections로 등록 화면과 같은 이름·순서를 쓰고, 이 메뉴에서 알아야 하는 관계(누가 쓰는가)만 표로 더한다.
 * 호출량·오류율은 [거래 통계], 토큰 발급 기록은 [토큰 관리]·[인증 이력 조회]가 맡으므로 여기에 옮겨 싣지 않는다.
 */
import {channelRef} from '../src/shared/config/adapter-channels';
import type {DetailField, DetailSection, DetailValue, DetailView} from '../src/shared/ui/pages/detail-view';
import type {Values} from '../src/shared/ui/forms/record-spec';
import {adapterSamples, legacyAdapterRefs} from './adapter-catalog';
import {clientScopes, tradeClients, tradeScope, tradesWhere} from './api-references';
import {full, hex, nameOf, num, pick, specSections, tradeSection, type Row, type Rows, type ValueReader} from './detail-parts';
import {recordedClient} from './history-periods';

/** 표본 기준일(남은 기간 계산용). */
const today = Date.parse('2026-12-13');
const titleOf = (r: Row) => `${r[1]} · ${r[0]}`;
/** 조건에 맞는 Client 표. 인증 정책·Scope 상세가 함께 쓴다. */
const clientSection = (title: string, d: Rows, values: ValueReader, test: (v: Values) => boolean): DetailSection => {
  const rows = (d.clients || []).filter(c => test(values('clients', c[0]) || {}));
  return {title, caption: `${rows.length}건`, table: {columns: ['Client ID', 'Client 이름', '호출 시스템'], rows: rows.map(c => [c[0], c[1], c[2]])}};
};

export const clientDetail = (r: Row, d: Rows, v: Values): DetailView => ({
  title: titleOf(r),
  sections: [
    ...specSections('clients', v, {
      // 인증 방식에 따라 Client Secret의 의미가 다르다. 쓰지 않는 방식이면 그 사실을 적어 [Secret 발급·교체]가 없는 이유를 보인다.
      extra: {인증: [['Client Secret', (v.authMethod || 'client_secret_basic').startsWith('client_secret') ? '등록됨 (2027-03-01 만료)' : v.authMethod === 'tls_client_auth' ? '사용하지 않음 (인증서로 확인)' : '사용하지 않음 (서명 키로 확인)']]}
    }),
    tradeSection('호출할 수 있는 거래', tradesWhere(t => tradeClients(t).includes(r[0])), d, true)
  ]
});

export function authPolicyDetail(r: Row, d: Rows, v: Values, values: ValueReader): DetailView {
  // 정책 유형마다 Client가 참조하는 항목이 다르다: 인증 서버 · Access 정책 · 업무 IdP.
  const key = ({ATH: 'authServer', TKN: 'accessPolicy', IDP: 'idp'} as Readonly<Record<string, string>>)[r[0].slice(0, 3)] || 'authServer';
  return {title: titleOf(r), sections: [...specSections('auth-policies', v), clientSection('이 정책을 쓰는 Client', d, values, c => (c[key] || '').includes(r[0]))]};
}

export const scopeDetail = (r: Row, d: Rows, v: Values, values: ValueReader): DetailView => ({
  title: titleOf(r),
  sections: [
    ...specSections('scopes', v, {omit: ['apis']}),
    tradeSection('허용 거래', (v.apis || '').split(', ').filter(Boolean), d),
    clientSection('이 Scope를 받은 Client', d, values, c => (c.scopes || '').split(', ').includes(r[0]))
  ]
});

/** 통신 설정이 이 키를 어디에 쓰는지(표의 '구분'). */
const keyRole: Readonly<Record<string, string>> = {
  'DB 접속 계정': 'JDBC 접속',
  'SSH 키': 'SFTP 접속',
  '파일 서버 계정': '파일 서버 접속',
  '송신 인증 비밀': '송신 인증',
  '브로커 접속 계정': '브로커 접속',
  'TLS 서버': '서버 인증서',
  'TLS Client': '송신 Client 인증서'
};
/** 키를 참조하는 설정 [구분, 대상 ID, 이름]. 실제 제품은 설정 문서의 참조를 역으로 조회한다. */
function keyUsages(id: string, use: string): DetailValue[][] {
  const [, sys, no] = id.split('-');
  const role = keyRole[use] || use;
  // 통신 설정 문서가 ID로 참조하는 곳.
  const direct = adapterSamples.flatMap(a =>
    a.channels.filter(c => JSON.stringify(c).includes(`"${id}"`)).map(c => [role, channelRef(a.id, c.name), a.name])
  );
  // 표본 HTTP 설정은 인증서 ID를 따로 갖지 않아 인증서의 시스템 코드로 짝을 찾는다.
  const legacy = legacyAdapterRefs[`${use === 'TLS 서버' ? 'SAH' : 'TAH'}-${sys}-${no}`];
  const paired = legacy && (use === 'TLS 서버' || use === 'TLS Client') ? [[role, channelRef(legacy.id, legacy.channel), adapterSamples.find(a => a.id === legacy.id)?.name || '']] : [];
  const fixed: Readonly<Record<string, DetailValue[][]>> = {
    'JWT 서명': [['토큰 서명', 'ATH-COM-001', '자체 인증 서버']],
    '호출자 인증서': [['Client 연결 인증서', 'CLI-ERP-001', 'ERP 주문 연계']],
    '호출자 신뢰 CA': [
      ['호출자 확인', 'ADH-0005 · 금융 기관 수신', '금융 기관 연계'],
      ['호출자 확인', 'ADH-0009 · 공공 기관 수신', '공공 기관 연계']
    ],
    '대상 신뢰 CA': [
      ['대상 서버 확인', 'ADH-0010 · 운영 서버군', '주문 시스템'],
      ['대상 서버 확인', 'ADH-0012 · 운영 서버군', '결제 시스템']
    ],
    'SMTP 계정': [['알림 메일 발송', {text: 'NTF-BAT', route: 'notification-recipients', openId: 'NTF-BAT'}, '배치 운영 담당']],
    '서명 비밀': [['Webhook 본문 서명', {text: 'NTF-BAT', route: 'notification-recipients', openId: 'NTF-BAT'}, '배치 운영 담당']]
  };
  return [...direct, ...paired.filter(p => !direct.some(x => x[1] === p[1])), ...(fixed[use] || [])];
}
/** 개인키·비밀 원문은 어디에도 두지 않는다. 인증서는 공개 정보(주체·지문·유효 기간)만 보인다. */
export function keyDetail(r: Row, v: Values): DetailView {
  const [id, , use, , expiry, state] = r;
  const certificate = id.startsWith('CRT-');
  const publicOnly = ['호출자 신뢰 CA', '호출자 인증서', '대상 신뢰 CA'].includes(use);
  const days = Math.round((Date.parse(expiry) - today) / 86400000);
  const usages = keyUsages(id, use);
  const observed: DetailField[] = [
    ['남은 기간', days < 0 ? '지남' : `${days}일`],
    ...(certificate || id.startsWith('KEY-') || use === 'SSH 키' ? [['개인키', publicOnly ? '없음 (공개 인증서만 보관)' : '암호화 보관 (다시 볼 수 없음)'] as DetailField] : [])
  ];
  return {
    title: titleOf(r),
    sections: [
      ...specSections('keys-certificates', v, {lead: [['상태', {status: state}]], omit: ['privateKey', 'passphrase'], extra: {'기본 정보': observed}}),
      ...(certificate
        ? [
            {
              title: '인증서 내용',
              fields: [
                ['Subject', `CN=${id.toLowerCase()}.jag.corp.local, O=UtiliLabs`],
                ['SAN', `DNS:${id.toLowerCase()}.jag.corp.local, DNS:jag.corp.local`],
                ['발급자', 'CN=UtiliLabs Internal CA G2, O=UtiliLabs'],
                ['일련번호', hex(id, 8)],
                ['SHA-256 지문', hex(id + 'fp', 16)],
                ['유효 기간', `${Number(expiry.slice(0, 4)) - 1}${expiry.slice(4)} ~ ${expiry}`],
                ['체인 검증', '통과 (루트 포함 3단계)']
              ] as DetailField[]
            }
          ]
        : []),
      {title: '사용처', caption: `${usages.length}건`, table: {columns: ['구분', '대상 ID', '이름'], rows: usages}}
    ]
  };
}

export function tokenDetail(r: Row): DetailView {
  const [id, client, kind, issued, expires, state] = r;
  // 발급 당일 만료하는 토큰은 목록에 시각만, 장기 토큰은 날짜까지 들어 있다.
  const at = (t: string) => (t.length > 8 ? t : `2026-12-13 ${t}`);
  return {
    title: `${kind} 토큰 · ${id}`,
    sections: [
      {
        title: '기본 정보',
        fields: [
          ['토큰 ID', id],
          ['상태', {status: state}],
          ['Client ID', client],
          ['유형', kind],
          ['발급시간', at(issued)],
          ['만료시간', at(expires)],
          ['Scope', clientScopes(client).join(', ') || '없음'],
          ['토큰 형식', kind === 'Refresh' ? '불투명 (원문 미보관)' : 'JWT (RS256, KEY-JWT-001)'],
          ['발급 요청 IP', pick(id, ['10.10.30.21', '10.10.40.11'])],
          ['발급 인스턴스', pick(id, ['JAG-01', 'JAG-02'])]
        ]
      }
    ]
  };
}

export function authEventDetail(r: Row, d: Rows): DetailView {
  const [id, time, client, action, ip, result] = r;
  const denied = result !== '성공';
  // 거래를 찾기 전 단계(TLS 연결·토큰 발급)는 거래 항목이 없다. 거래 인가 사건만 거래를 잇는다.
  const tls = action === 'TLS 연결';
  const onTrade = !tls && action !== '토큰 발급';
  const tx = onTrade ? (d['transaction-logs'] || []).find(t => recordedClient(t[0]) === client && /403/.test(t[6]) === denied) : undefined;
  return {
    title: `${action} ${result} · ${id}`,
    sections: [
      {
        title: '기본 정보',
        fields: [
          ['이력 ID', id],
          ['결과', {status: result}],
          ['발생일시', full(`12-13 ${time}`)],
          ['Client ID', client],
          ['행위', action],
          ['호출 IP', ip],
          ...(denied ? [['거부 사유', tls ? `등록되지 않은 호출자 인증서 (지문 ${hex(id + 'fp', 8)})` : 'Client에 허용되지 않은 Scope'] as DetailField] : []),
          ...(onTrade && tx ? [['요청 Scope', tradeScope(tx[1]) || '—'] as DetailField] : []),
          ...(tx
            ? ([
                ['거래 코드', tx[1]],
                ['거래 이름', nameOf(d, 'apis', tx[1]) || '—'],
                ['거래 ID', {text: tx[0], route: 'transaction-logs', openId: tx[0]}]
              ] as DetailField[])
            : []),
          ...(tls ? [['연결 추적 번호', `TLS-${hex(id, 4).replace(/:/g, '')}`] as DetailField] : []),
          ['처리 인스턴스', `JAG-0${num(id, 1, 2)}`]
        ]
      }
    ]
  };
}
