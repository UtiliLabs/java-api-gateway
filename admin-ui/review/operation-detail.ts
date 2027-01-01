/**
 * 운영·관리 메뉴 상세 읽기 모델(검토 대역): 인스턴스 · 서비스 통제 · 관리자 계정 · 권한 그룹 · 설정 이관 · 관리자 작업 이력.
 * 상태와 값만 보인다. 용어 설명·사용 순서는 화면 도움말(screen-help)이, 승인·적용 이력은 각 조회 메뉴가 맡는다.
 */
import type {AccountSecurity} from '../src/features/admin-accounts/model/admin-account-contract';
import {permissionMenus, permLabel} from '../src/app/router/permissions';
import type {DetailField, DetailSection, DetailView} from '../src/shared/ui/pages/detail-view';
import type {Values} from '../src/shared/ui/forms/record-spec';
import {fmt, full, hex, nameOf, num, specSections, tradeSection, type Row, type Rows} from './detail-parts';

/* ── 인스턴스 ─────────────────────────────────────────────── */

/** @param baseline 운영 설정 버전(적용 이력에서 실제로 적용된 최신 버전). */
export function instanceDetail(r: Row, d: Rows, baseline: number): DetailView {
  const [id, address, state, version, sync, level, role, mode = '개발', virtual = '차단'] = r;
  // 관리 전용 인스턴스는 거래를 처리하지 않아 설정 적용·거래 기록·Adapter 상태가 없다.
  const gateway = role !== '관리 전용';
  const matched = sync === '일치';
  const now = (key: string) => `2026-12-13 00:31:0${num(id + key, 0, 9)}`;
  const sections: DetailSection[] = [
    {
      title: '기본 정보',
      fields: [
        ['인스턴스 ID', id],
        ['운영 상태', {status: state}],
        ['서버 주소', address],
        ['호스트명', `jag-${id.slice(-2)}.corp.local`],
        ['실행 역할', role],
        ['운영 모드', mode],
        ...(gateway ? [['가상 응답', mode === '운영' ? '차단 (운영 서버)' : virtual] as DetailField] : []),
        ['로그 레벨', level],
        ['버전', 'JAG 1.0.0 · Java 25 · Tomcat 11'],
        ['기동일시', '2026-12-01 02:10:33'],
        ['마지막 상태 보고 일시', now('')]
      ]
    },
    {
      title: '자원 사용',
      fields: [
        ['CPU', `${num(id, 18, 64)}%`],
        ['Heap', `${num(id + 'h', 1, 3)}.${num(id, 0, 9)} / 4 GB`],
        ['활성 연결', `${num(id + 'c', 40, 220)}개`],
        gateway ? ['처리 중 거래', `${num(id + 't', 2, 40)}건`] : ['관리 세션', `${num(id + 's', 2, 9)}개`]
      ]
    }
  ];
  if (gateway)
    sections.push(
      {
        title: '설정 상태',
        fields: [
          ['설정 일치', {status: sync}],
          ['운영 설정 버전', String(baseline)],
          ['이 인스턴스 설정 버전', version],
          ['최근 적용 결과', matched ? '성공' : `실패 · 버전 ${baseline}의 키 KEY-SIG-002를 읽지 못해 버전 ${version}으로 계속 처리하고 있습니다.`],
          ['마지막 대조 일시', now('r')]
        ]
      },
      {
        title: '거래 기록 적재',
        fields: [
          ['적재 상태', {status: matched ? '정상' : '지연'}],
          ['상태 설명', matched ? '적재 지연 없음' : 'DB 응답이 느려 적재가 늦어지고 있습니다. 기록은 저널에 보관되며 DB가 회복되면 자동으로 따라잡습니다.'],
          ['미적재 기록', matched ? `${num(id + 'b', 20, 380)}건` : '48,210건'],
          ['가장 오래된 미적재', matched ? `${num(id + 'a', 1, 4)}초 전` : '2분 14초 전'],
          ['마지막 적재 일시', matched ? now('l') : '2026-12-13 00:29:07'],
          ['저널 사용률', `${matched ? num(id + 'u', 3, 12) : 31}%`],
          ['저장소 위험 임계', '85% · 넘으면 새 거래를 거절합니다(기록은 버리지 않음)']
        ]
      },
      {
        title: 'Adapter 상태',
        caption: '최근 5분',
        table: {
          columns: ['통신 설정', '역할', '연결 수', 'TPS', '오류 건수', '상태'],
          rows: (d['adapter-channels'] || [])
            .filter(c => ['ADH-0001', 'ADH-0010', 'ADH-0012', 'ADT-0001'].includes(c[1]))
            .map(c => {
              const down = c[1] === 'ADH-0012';
              return [c[0], c[5] === '수신' ? 'SRC' : 'TGT', String(num(id + c[0], 4, 90)), String(num(id + c[0], 5, 140)), down ? '64' : '0', down ? '장애' : c[8]];
            })
        }
      }
    );
  return {title: `${id} · ${address}`, sections};
}

/* ── 서비스 통제 ──────────────────────────────────────────── */

export function serviceControlDetail(r: Row, d: Rows, v: Values): DetailView {
  const [id, target, kind, start, end, state] = r;
  const planned = kind === '점검 제한';
  // 대상이 거래면 그 거래, 통신 설정이면 그 설정으로 보내는 거래 전부가 영향을 받는다.
  const ref = target.split(' · ')[0];
  const trades = (d.apis || []).filter(a => a[0] === ref || a[3].startsWith(ref)).map(a => a[0]);
  return {
    title: `${target} ${kind} · ${id}`,
    sections: [
      {
        title: '기본 정보',
        fields: [
          ['통제 ID', id],
          ['상태', {status: state}],
          ['대상', target],
          ['유형', kind],
          ['시작일시', full(start)],
          ['종료일시', full(end)],
          ['통제 중 응답', v.response === '직접 설정' ? `${v.status} · ${v.message}` : '503 · 서비스 점검 중입니다. 잠시 후 다시 이용해 주세요.'],
          ['사유', v.reason || (planned ? '주문 시스템 정기 점검 (CHG-2612-118)' : '결제 대상 연결 장애로 일시 차단 (INC-2612-052)')],
          ['요청자', '김도현'],
          ['승인자', '정하은']
        ]
      },
      tradeSection('영향 거래', trades, d)
    ]
  };
}

/* ── 관리자 계정 · 권한 그룹 ──────────────────────────────── */

/** 권한 그룹의 허용·거부 키. */
export type GrantReader = (group: string) => {keys: readonly string[]; denies: readonly string[]} | null;
/** 권한 그룹이 허용하는 메뉴와 버튼. 거부(DENY)는 다른 그룹의 허용보다 우선하므로 있을 때만 열을 더해 보인다. */
function grantSection(g: ReturnType<GrantReader>): DetailSection {
  const keys = new Set(g?.keys || []),
    denies = new Set(g?.denies || []);
  const rows = permissionMenus()
    .map(m => [
      m.title,
      m.actions.filter(a => keys.has(`${m.id}:${a}`) && !denies.has(`${m.id}:${a}`)).map(permLabel).join(' · '),
      m.actions.filter(a => denies.has(`${m.id}:${a}`)).map(permLabel).join(' · ')
    ])
    .filter(x => x[1] || x[2]);
  const denied = rows.some(x => x[2]);
  return {
    title: '쓸 수 있는 메뉴·버튼',
    caption: `메뉴 ${rows.length}개`,
    table: {columns: ['메뉴 이름', '쓸 수 있는 버튼', ...(denied ? ['거부한 버튼'] : [])], rows: rows.map(x => [x[0], x[1] || '—', ...(denied ? [x[2] || '—'] : [])])}
  };
}
export function accountDetail(r: Row, d: Rows, sec: AccountSecurity | null, grants?: GrantReader): DetailView {
  const [id, name, group, state, last] = r;
  return {
    title: `${name} · ${id}`,
    sections: [
      {
        title: '기본 정보',
        fields: [
          ['로그인 ID', id],
          ['직원명', name],
          ['사번', sec ? sec.employeeNo.replace(/\d{3}$/, '***') : '—'],
          ['부서', sec?.department || '—'],
          ['이메일', sec?.email || '—'],
          ['휴대폰', sec?.phone || '미등록']
        ]
      },
      {
        title: '권한',
        fields: [
          ['권한 그룹', {text: `${group} (${nameOf(d, 'role-groups', group) || '미등록'})`, route: 'role-groups', openId: group}],
          ['사용 여부', {status: (sec ? sec.enabled : state !== '중지') ? '사용' : '미사용'}],
          ['권한 시작일', sec?.validFrom || '—'],
          ['권한 종료일', sec?.validTo || '없음']
        ]
      },
      {
        title: '로그인·보안',
        fields: [
          ['계정 상태', {status: state}],
          ['최근 로그인', /\d/.test(last) ? `${full(last)} (10.10.5.${num(id, 10, 90)})` : last],
          ['계정 잠금', sec?.locked ? `잠김 (로그인 실패 ${sec.failures}회)` : '해제'],
          ['로그인 세션', sec?.sessions ? `${sec.sessions}개` : '없음'],
          ['비밀번호', sec?.mustChangePassword ? '초기화됨 (다음 로그인 때 새로 설정)' : sec ? `${sec.passwordChangedAt} 변경 · ${sec.passwordExpiresAt} 만료` : '—'],
          ['다중 인증(MFA)', sec?.mfa || '미등록']
        ]
      },
      grantSection(grants?.(group) || null)
    ]
  };
}
/** 메뉴·버튼 권한 표는 화면이 이 상세 아래에 편집 가능한 표(PermissionMatrix)로 그린다. */
export function roleGroupDetail(r: Row, d: Rows, v: Values): DetailView {
  const accounts = (d['admin-accounts'] || []).filter(a => a[2] === r[0]);
  return {
    title: `${r[1]} · ${r[0]}`,
    sections: [
      ...specSections('role-groups', v),
      {
        title: '소속 계정',
        caption: `${accounts.length}명`,
        table: {columns: ['로그인 ID', '직원명', '계정 상태'], rows: accounts.map(a => [a[0], a[1], a[3]]), open: {route: 'admin-accounts', column: 0}}
      }
    ]
  };
}

/* ── 설정 이관 · 관리자 작업 이력 ─────────────────────────── */

export function transferDetail(r: Row): DetailView {
  const [id, from, to, at, state] = r;
  const failed = state === '검증 실패';
  return {
    title: `${from} → ${to} 이관 · ${id}`,
    sections: [
      {
        title: '기본 정보',
        fields: [
          ['패키지 ID', id],
          ['검증 상태', {status: state}],
          ['원본 환경', from],
          ['대상 환경', to],
          ['생성일시', full(at)],
          ['생성자', '김도현'],
          ['포함 설정', '42건 (신규 6 · 변경 35 · 폐기 1)']
        ]
      },
      {
        title: '포함 설정',
        table: {
          columns: ['구분', '건수', '주요 항목'],
          rows: [
            ['거래', '18', 'TRX-ORD-0001 외 17건'],
            ['Adapter', '4', 'ADH-0010 외 3건'],
            ['호출량·부하 정책', '6', 'TRF-ORD-001 외 5건'],
            ['응답 코드 정책', '14', 'RSP-ORD-001 외 13건']
          ]
        }
      },
      {
        title: '검증 결과',
        table: {
          columns: ['검사 항목', '내용', '결과'],
          rows: failed
            ? [
                ['참조 관계', '참조하는 설정이 모두 있습니다.', '성공'],
                ['환경마다 다른 값', `ADH-0012의 서버 주소가 ${from} 환경 값(10.20.22.11)입니다.`, '실패'],
                ['인증서', `${to} 환경에 CRT-PAY-002가 없습니다.`, '실패']
              ]
            : [
                ['참조 관계', '참조하는 설정이 모두 있습니다.', '성공'],
                ['환경마다 다른 값', '검증을 기다리고 있습니다.', '대기']
              ]
        }
      }
    ]
  };
}
/** 기록 당시 행위자를 그대로 보인다(현재 계정 정보와 다를 수 있다). */
/**
 * 감사 사건의 '변경 내용'(검토 표본). 실제 제품은 감사 기록에 저장한 변경 전·후 값을 그대로 보인다.
 * 대상 종류에 맞는 대표 항목만 보이고, 값을 바꾸지 않는 사건(조회·신청·적용)은 표를 두지 않는다.
 */
function changed(target: string, action: string): string[][] | null {
  if (!/저장|변경/.test(action)) return null;
  if (target.startsWith('ADH-')) return [['연결 제한 시간', `${fmt(3)}초`, `${fmt(5)}초`]];
  if (target.startsWith('TRX-')) return [['응답 제한 시간', `${fmt(5)}초`, `${fmt(8)}초`]];
  if (target === 'LOG-DEFAULT') return [['상세 로그 보존', '14일', '30일']];
  return null;
}
export function auditEventDetail(r: Row, d: Rows): DetailView {
  const [id, at, actor, action, target, result] = r;
  const account = (d['admin-accounts'] || []).find(a => a[0] === actor || a[1] === actor);
  const who = /\(.+\)$/.test(actor) ? actor : actor === 'SYSTEM' ? '시스템 자동 (SYSTEM)' : account ? `${account[1]} (${account[0]})` : actor;
  return {
    title: `${action} · ${id}`,
    sections: [
      {
        title: '기본 정보',
        fields: [
          ['감사 ID', id],
          ['결과', {status: result}],
          ['발생일시', full(at)],
          ['행위자', who],
          ['행위', action],
          ['대상 ID', target],
          ['접속 IP', `10.10.5.${num(actor, 10, 90)}`],
          ['요청 ID', `req-${hex(id, 4).replace(/:/g, '').toLowerCase()}`]
        ]
      },
      ...(changed(target, action) ? [{title: '변경 내용', table: {columns: ['항목', '변경 전', '변경 후'], rows: changed(target, action)!}}] : [])
    ]
  };
}
