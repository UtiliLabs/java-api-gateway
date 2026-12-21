import type {Row} from '../src/shared/api/ui-port';
import {RecordPortError, type RecordPort, type RecordResult} from '../src/shared/api/record-port';
import {recordSpecs} from '../src/app/router/record-specs';
import {idError} from '../src/shared/config/id-standards';
import {Lists, Values, optionsOf, reasonMessage, validateValues} from '../src/shared/ui/forms/record-spec';
import {recipientRows} from './notification-recipients';
import {reviewEvents} from './review-events';
import type {CodeBook} from '../src/shared/codes/code-book';

/**
 * 명세 기반 등록·조치 검토 대역(운영 번들 제외). 목록 원천(fixtures 행)을 그대로 고치고, 목록 열에 없는 입력값은
 * 화면별 보조 저장소에 둔다. 승인 대상 메뉴는 저장 시 '변경 후보'로 표시하고 설정 동기화 관리 후보로 등록하며,
 * 동기화가 끝나야 '적용 완료'가 된다. 실제 권한·승인·암호화·외부 송신은 하지 않는다.
 */
import {actionPermission, PermAction, permActions, permKey, permLabel} from '../src/app/router/permissions';
import {screen as screenOf} from '../src/app/router/catalog';
const screenTitle = (id: string) => screenOf(id).title;
export function createRecordStore(
  rows: () => Record<string, string[][]>,
  user: () => string,
  verify: (password: string) => boolean,
  /** 실효 권한 판정(04 U52). 서버처럼 저장·조치 직전에 다시 확인한다(화면 비활성은 안내일 뿐). */
  can: (key: string) => boolean = () => true,
  /** 권한 그룹의 허용·거부 키(권한 미리보기용). */
  grantsOf: (group: string) => {keys: readonly string[]; denies: readonly string[]} = () => ({keys: [], denies: []}),
  /** 시스템 관리자 자격(04 AP01·U54): 즉시 승인 허용 여부. */
  selfApproval: () => boolean = () => false,
  /** 활성 공통 코드(04 U61). 서버도 화면과 같은 코드 그룹으로 입력 값을 다시 검증한다. */
  activeCodes: () => Promise<CodeBook> = async () => ({})
): RecordPort {
  const forbid = (screen: string, a: PermAction) => {
    if (!can(permKey(screen, a))) throw new RecordPortError(403, `권한이 없습니다(${permLabel(a)}). [권한 그룹 관리]에서 부여받으세요.`);
  };
  const extra = new Map<string, Values>();
  const revision = new Map<string, number>();
  const k = (screen: string, id: string) => screen + '|' + id;
  const lists = (): Lists => ({...rows(), 'notification-recipients': recipientRows});
  const table = (screen: string) => {
    const t = screen === 'notification-recipients' ? recipientRows : rows()[screen];
    if (!t) throw new RecordPortError(503, '이 메뉴는 등록·조치 API가 정의되지 않았습니다.');
    return t;
  };
  const session = () => {
    if (!user()) throw new RecordPortError(403, '로그인이 필요합니다.');
  };
  const spec = (screen: string) => {
    const s = recordSpecs[screen];
    if (!s) throw new RecordPortError(503, '이 메뉴는 등록·조치 API가 정의되지 않았습니다.');
    return s;
  };
  /** 목록 행에서 양식 값을 만든다(열 위치가 정해진 필드 + 행에서 유추한 값 + 보조 저장값). */
  const valuesOf = (screen: string, r: Row): Values => {
    const v: Values = {};
    const l = lists();
    for (const f of spec(screen).form || []) {
      if (f.column !== undefined) v[f.key] = r[f.column] || '';
      else if (f.initial !== undefined) v[f.key] = typeof f.initial === 'function' ? f.initial(l) : f.initial;
    }
    const enabled = r.find(c => c === '사용' || c === '미사용');
    if (enabled) v.enabled = enabled;
    if (screen === 'clients') {
      v.ips = r[4].split(/,\s*/).join('\n');
      const prefix = r[2].toLowerCase().slice(0, 3);
      const owned = (l.scopes || []).map(x => x[0]).filter(x => x.startsWith(prefix));
      v.scopes = (owned.length ? owned : ['ord.read']).join(', ');
    }
    if (screen === 'communication-policies') {
      const n = (r[3].match(/\d+/) || [''])[0];
      if (r[2] === '타임아웃') v.timeout = n;
      if (r[2] === 'Health') v.interval = n;
    }
    if (screen === 'auth-policies' && r[2] === '인증 서버') v.signKey = (r[3].match(/KEY-[A-Z]+-\d+/) || ['KEY-JWT-001'])[0];
    if (screen === 'scopes') {
      const apis = (l.apis || []).map(x => x[0]).filter(x => x.includes('-' + r[0].split('.')[0].toUpperCase() + '-'));
      v.apis = apis.slice(0, Number(r[3]) || 0).join(', ');
    }
    if (screen === 'notifications') v.group = r[3];
    if (screen === 'notification-recipients') v.channels = r[3].split(' · ')[0];
    if (screen === 'role-groups') {
      v.envs = r[0] === 'DEV' ? '개발, 검증' : '개발, 검증, 운영';
    }
    const merged = {...v, ...(extra.get(k(screen, r[0])) || {})};
    // 사용 여부는 목록 행이 최신이다(사용 중지·재개가 동기화되면 행만 바뀐다).
    if (enabled) merged.enabled = enabled;
    return merged;
  };
  const find = (screen: string, id: string) => {
    const r = table(screen).find(x => x[0] === id);
    if (!r) throw new RecordPortError(409, '대상을 찾을 수 없습니다. 다른 관리자가 삭제했을 수 있습니다. 목록을 새로 고치세요.');
    return r;
  };
  /** 목록 맨 끝 열이 적용 상태인 승인 대상 메뉴(Client 목록은 적용 상태 열이 없어 상세의 변경·적용 처리로 보인다). */
  const statusColumn = new Set(['scopes', 'auth-policies', 'communication-policies', 'notifications', 'notification-recipients']);
  /** 승인 대상 메뉴의 목록 상태 열(맨 끝). */
  const markCandidate = (r: string[]) => {
    r[r.length - 1] = '변경 후보';
  };
  /** 양식 값을 목록 행으로 옮긴다(열 위치 필드 + 메뉴별 요약 열). */
  const toRow = (screen: string, v: Values, before?: string[]): string[] => {
    const s = spec(screen);
    const r = before ? [...before] : new Array(table(screen)[0]?.length || 6).fill('');
    for (const f of s.form || []) if (f.column !== undefined && v[f.key] !== undefined) r[f.column] = v[f.key];
    if (screen === 'clients') r[4] = v.ips.split('\n').map(x => x.trim()).filter(Boolean).join(', ');
    if (screen === 'scopes') {
      r[3] = String(v.apis ? v.apis.split(', ').length : 0);
      r[4] = v.enabled;
    }
    if (screen === 'auth-policies') {
      r[3] = v.type === '인증 서버' ? `${v.signKey ? 'RS256 / ' + v.signKey : ''}` : `Access ${v.ttl}초`;
      r[4] = v.enabled;
    }
    if (screen === 'communication-policies') {
      r[3] = v.type === '타임아웃' ? `${v.timeout}초` : v.type === 'Health' ? `주기 ${v.interval}초` : `대기 ${v.queue}건 · 동시 ${v.concurrency}`;
      r[4] = v.enabled;
    }
    if (screen === 'notifications') r[4] = v.enabled;
    if (screen === 'notification-recipients') {
      r[3] = `${v.channels.split(', ')[0]} · ${v.channels.split(', ').length}개`;
      r[4] = v.enabled;
    }
    if (screen === 'keys-certificates') {
      r[4] = r[4] || '2027-12-18';
      r[5] = r[5] || '유효';
    }
    if (screen === 'service-controls') {
      const target = v.target;
      const label = [...(rows().apis || []), ...(rows()['adapters-tgt'] || [])].find(x => x[0] === target)?.[1];
      r[1] = label ? `${target} · ${label}` : target;
      r[2] = v.type;
      const now = new Date(Date.now() + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ');
      r[3] = v.type === '긴급 차단' ? now : (v.start || '').slice(5).replace('T', ' ');
      r[4] = v.type === '긴급 차단' ? '해제 시까지' : (v.end || '').slice(5).replace('T', ' ');
      r[5] = v.type === '긴급 차단' ? '진행 중' : '예약';
    }
    if (screen === 'config-transfer') {
      r[1] = v.direction === '내보내기' ? v.from : '파일 (' + (v.file || '') + ')';
      r[2] = v.to;
      r[3] = new Date(Date.now() + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ');
      r[4] = '검증 완료';
    }
    if (screen === 'role-groups') {
      // 계정 매핑은 복사하지 않는다(RBAC-COPY). 권한 그룹은 저장 즉시 권위 반영되므로 적용 상태는 곧바로 '적용 완료'.
      if (!before) r[2] = '0';
      r[4] = '적용 완료';
    }
    if (statusColumn.has(screen)) markCandidate(r);
    return r;
  };
  const nextAuto = (screen: string, prefix: string) => {
    const nums = table(screen)
      .map(r => Number((r[0].match(new RegExp('^' + prefix + '-(\\d+)$')) || [])[1]))
      .filter(Number.isFinite);
    return `${prefix}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
  };
  const secret = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(24)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[b % 57]).join('');

  return {
    async lists() {
      session();
      return lists();
    },
    async ids(screen) {
      session();
      return table(screen).map(r => r[0]);
    },
    async read(screen, id) {
      session();
      return {values: valuesOf(screen, find(screen, id)), revision: revision.get(k(screen, id)) || 1};
    },
    async save(screen, previous, values, rev, followUp): Promise<RecordResult> {
      session();
      forbid(screen, 'edit');
      // 이어 처리 권한은 저장 전에 확인한다(저장만 되고 승인이 거절되는 반쪽 처리를 막음).
      if (followUp === 'request') forbid(screen, 'request');
      if (followUp === 'instant') {
        forbid(screen, 'approve');
        if (!selfApproval()) throw new RecordPortError(403, '즉시 승인은 시스템 관리자만 할 수 있습니다. [저장 후 승인 신청]을 쓰세요.');
      }
      const s = spec(screen);
      const creating = previous === null;
      const errors = validateValues(screen, s.form || [], values, creating);
      const first = Object.values(errors)[0];
      if (first) throw new RecordPortError(422, first);
      // 선택지 밖의 값(조작된 요청)은 서버가 거부한다.
      const l = lists();
      const codes = await activeCodes();
      for (const f of s.form || [])
        if ((f.kind === 'select' || f.kind === 'multi') && values[f.key]) {
          const allowed = optionsOf(f, l, codes);
          if (values[f.key].split(', ').some(x => !allowed.includes(x))) throw new RecordPortError(422, `${f.label}: 허용되지 않은 값입니다.`);
        }
      if (screen === 'notification-recipients')
        for (const [ch, key] of [['Slack', 'slack'], ['Mattermost', 'mattermost']] as const)
          if (values.channels.includes(ch) && !values[key] && !(extra.get(k(screen, previous || ''))?.[key + 'Set']))
            throw new RecordPortError(422, `${ch} Webhook URL을 입력하세요.`);
          else if (values[key] && !/^https:\/\/[^\s]+$/.test(values[key])) throw new RecordPortError(422, `${ch} Webhook URL은 https:// 주소여야 합니다.`);
      const t = table(screen);
      let id = values.id;
      if (creating) {
        if (!id) id = screen === 'service-controls' ? nextAuto(screen, 'CTL') : screen === 'config-transfer' ? nextAuto(screen, 'PKG') : '';
        if (s.form?.some(f => f.kind === 'id')) {
          // ID 유형 코드가 다른 입력값으로 정해지는 화면(인증 정책·키·통신 정책 등)은 서버에서도 앞 세 글자를 확인한다.
          const idSpec = s.form.find(f => f.kind === 'id');
          const err = idError(screen, id, idSpec?.typeCode?.(values) || undefined);
          if (err) throw new RecordPortError(422, err);
        }
        if (t.some(r => r[0] === id)) throw new RecordPortError(409, `${id}는 이미 사용 중인 ID입니다.`);
        const row = toRow(screen, {...values, id});
        row[0] = id;
        t.unshift(row);
      } else {
        const before = find(screen, previous!);
        if ((revision.get(k(screen, previous!)) || 1) !== rev)
          throw new RecordPortError(409, '다른 관리자가 먼저 변경했습니다. 최신 내용을 다시 불러온 뒤 수정하세요.');
        t[t.indexOf(before)] = toRow(screen, {...values, id: previous!}, before);
        id = previous!;
      }
      // 비밀값(Webhook·Secret·파일 비밀번호)은 저장·재표시하지 않는다. 등록 여부만 남긴다.
      const kept: Values = {...values, id};
      for (const f of s.form || [])
        if (f.kind === 'secret') {
          if (kept[f.key]) kept[f.key + 'Set'] = 'Y';
          kept[f.key] = '';
        }
      extra.set(k(screen, id), {...(extra.get(k(screen, id)) || {}), ...kept});
      revision.set(k(screen, id), (revision.get(k(screen, id)) || 1) + (creating ? 0 : 1));
      if (s.approval) {
        const follow = followUp ? {mode: followUp, user: user()} : undefined;
        const next = reviewEvents.stage?.(screen, id, values.name || id, creating, follow, values.enabled === undefined ? undefined : values.enabled === '사용');
        if (follow && next) return {message: `${id} 저장 · ${next}`};
        return {
          message: `${id} 변경 후보를 저장했습니다. 운영 설정은 아직 바뀌지 않았습니다 — 상세 [승인 신청] 또는 [설정 동기화 관리]에서 반영하세요.`
        };
      }
      if (screen === 'service-controls')
        return {
          message:
            values.type === '긴급 차단'
              ? `${id} 긴급 차단을 모든 인스턴스에 적용했습니다. 해제는 상세 [해제·복구]로 합니다.`
              : `${id} 점검을 예약했습니다. 시작 시각에 자동 적용되고 종료 시각에 자동 해제됩니다.`,
          tone: values.type === '긴급 차단' ? 'warning' : 'success'
        };
      if (screen === 'config-transfer')
        return {message: `${id} 패키지를 만들고 검증했습니다. 상세에서 [충돌 비교] 후 [변경 후보 저장]으로 대상 환경에 반영합니다.`};
      return {message: `${id}을(를) 저장했습니다.`};
    },
    async act(screen, id, action, input, reason, password): Promise<RecordResult> {
      session();
      const s = spec(screen);
      const a = s.actions?.find(x => x.id === action);
      if (!a) throw new RecordPortError(403, '허용되지 않은 조치입니다.');
      forbid(screen, actionPermission(screen, a));
      const r = find(screen, id);
      if (a.appliesTo && !a.appliesTo(r)) throw new RecordPortError(422, '이 대상에는 해당하지 않는 조치입니다.');
      const blocked = a.blockedBy?.(r, lists());
      if (blocked) throw new RecordPortError(409, blocked);
      if (a.reason !== false) {
        const m = reasonMessage(reason);
        if (m) throw new RecordPortError(422, m);
      }
      if (a.reauth && !verify(password)) throw new RecordPortError(403, '본인 확인 비밀번호가 맞지 않습니다.');
      const errors = validateValues(screen, a.fields || [], input, true);
      const first = Object.values(errors)[0];
      if (first) throw new RecordPortError(422, first);
      const last = r.length - 1;
      switch (screen + ':' + action) {
        case 'clients:issue-secret':
          return {
            message: `${id} 새 Client Secret을 발급했습니다. 기존 Secret은 ${input.grace.replace('T', ' ')}까지 함께 사용할 수 있습니다.`,
            oneTime: {label: '새 Client Secret', value: secret()},
            tone: 'warning'
          };
        case 'clients:auth-test':
          return {
            message: '인증 시험 통과 · 실제 토큰은 발급하지 않았습니다.',
            result: [
              ['Grant', 'client_credentials'],
              ['요청 Scope', input.scope],
              ['실효 Scope', input.scope],
              ['Access 유효 시간', '900초 (TKN-COM-001 상속)'],
              ['허용 IP 일치', r[4].split(', ')[0] + ' 포함']
            ]
          };
        case 'clients:block':
          return {message: `${id}를 차단했습니다. 모든 인스턴스에서 토큰 발급·API 호출이 거부되고 발급된 토큰 3건을 폐기했습니다.`, tone: 'warning'};
        case 'auth-policies:jwks':
        case 'keys-certificates:jwks':
          return {
            message: '공개 JWKS를 확인했습니다.',
            result: [
              ['kid', screen === 'keys-certificates' ? id : 'KEY-JWT-001'],
              ['알고리즘', 'RS256'],
              ['공개 여부', '공개 중'],
              ['만료일', screen === 'keys-certificates' ? r[4] : '2027-12-01']
            ]
          };
        case 'auth-policies:token-test':
          return {
            message: '토큰 정책 시험 결과입니다(실제 발급 없음).',
            result: [
              ['iss', 'https://auth.jag.corp.local'],
              ['sub', input.client],
              ['aud', 'jag-api'],
              ['exp', '발급 후 900초'],
              ['서명', 'RS256 · KEY-JWT-001']
            ]
          };
        case 'keys-certificates:verify':
          return {
            message: r[5] === '유효' ? '검증 통과' : `검증 결과: ${r[5]}`,
            tone: r[5] === '유효' ? 'success' : 'warning',
            result: [
              ['체인', '루트 CA까지 확인'],
              ['키 쌍 일치', '일치'],
              ['만료일', r[4]],
              ['남은 기간', r[5] === '유효' ? '1년 이상' : r[5]]
            ]
          };
        case 'keys-certificates:rotate':
          r[5] = '교체 예약';
          return {message: `${id} 키 교체를 ${input.switchAt.replace('T', ' ')}에 예약했습니다. 그때까지 기존 키도 검증에 사용됩니다.`};
        case 'keys-certificates:revoke':
          r[5] = '폐기';
          return {message: `${id}를 폐기했습니다. 공개 JWKS에서 제거됩니다.`, tone: 'warning'};
        case 'tokens:revoke':
          r[last] = '폐기';
          return {message: `${id} 토큰을 폐기했습니다. 모든 인스턴스에서 즉시 거부됩니다.`, tone: 'warning'};
        case 'tokens:revoke-client': {
          const all = table(screen).filter(x => x[1] === r[1] && x[last] !== '폐기');
          all.forEach(x => (x[last] = '폐기'));
          return {message: `${r[1]}의 유효 토큰 ${all.length}건을 폐기했습니다.`, tone: 'warning'};
        }
        case 'tokens:verify':
          return {
            message: '검증 결과입니다. 입력한 토큰은 저장하지 않았습니다.',
            result: [
              ['서명', input.token.split('.').length === 3 ? '유효' : '형식 오류 (JWT 아님)'],
              ['issuer', input.issuer],
              ['만료', r[4]],
              ['Scope', 'ord.read']
            ],
            tone: input.token.split('.').length === 3 ? 'success' : 'warning'
          };
        case 'communication-policies:callback-test':
          return {message: 'Callback 모의 전송 성공', result: [['응답', '200 OK'], ['소요', '84ms'], ['전달 ID', 'CB-TEST-' + Date.now().toString(36).toUpperCase()]]};
        case 'communication-policies:validate':
          return {message: '정책 검증 통과', result: [['참조 API', '3건'], ['상한 충돌', '없음'], ['재시도와 결과 불명', '재시도 0회 · 안전']]};
        case 'notifications:condition-test': {
          const hit = Number(input.sample) >= 3;
          return {message: hit ? '조건 충족 · 발송 대상입니다(실제 발송 없음).' : '조건 미충족 · 발송하지 않습니다.', tone: hit ? 'warning' : 'success'};
        }
        case 'notifications:send-test':
          return {message: `${r[3]} 채널로 시험 메시지를 보냈습니다.`, result: [['채널', 'Slack #jag-ops'], ['결과', '전송 성공'], ['소요', '312ms']]};
        case 'notification-recipients:send-test':
          return {message: `${r[1]} 채널로 시험 메시지를 보냈습니다.`, result: [['채널', r[3]], ['결과', '전송 성공'], ['소요', '298ms']]};
        case 'notification-recipients:retire': {
          const used = table('notifications').filter(x => x[3] === r[1]).map(x => x[0]);
          if (used.length) throw new RecordPortError(409, `발송 규칙 ${used.join(', ')}이(가) 이 그룹을 참조합니다. 규칙의 수신 그룹을 먼저 바꾸세요.`);
          table(screen).splice(table(screen).indexOf(r), 1);
          return {message: `${id} 수신 그룹을 폐기했습니다.`, tone: 'warning', removed: true};
        }
        case 'notifications:resend':
          return {message: '최근 실패 0건 · 재발송할 알림이 없습니다.'};
        case 'service-controls:release':
          r[last] = '종료';
          r[4] = new Date(Date.now() + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ');
          return {message: `${id} 통제를 해제했습니다. 모든 인스턴스가 정상 호출을 다시 받습니다.`};
        case 'service-controls:reschedule':
          r[3] = input.start.slice(5).replace('T', ' ');
          r[4] = input.end.slice(5).replace('T', ' ');
          return {message: `${id} 예약을 ${r[3]} ~ ${r[4]}로 바꿨습니다.`};
        case 'service-controls:cancel':
          r[last] = '취소';
          return {message: `${id} 예약을 취소했습니다.`};
        case 'transaction-logs:reveal':
          return {
            message: `원문을 이 화면에서만 일시 표시합니다. 조회 기록(${input.purpose})이 감사 이력에 남습니다.`,
            tone: 'warning',
            result: [
              ['Authorization', 'Bearer eyJhbGciOiJSUzI1NiIsImtpZCI6IktFWS0wMSJ9.…(원문 일부)'],
              ['고객명', '김민준'],
              ['휴대폰', '010-4821-7730'],
              ['배송지', '서울특별시 송파구 올림픽로 300']
            ]
          };
        case 'transaction-logs:confirm-unknown':
          return {message: `확인 결과(${input.result})와 근거를 거래에 기록했습니다. 원 거래 상태는 그대로 보존합니다.`};
        case 'transaction-logs:reprocess':
          return {message: `재처리 신청 REQ-RP-${id.slice(-4)}을 만들었습니다. [승인 관리]에서 승인되면 같은 거래 ID로 실행됩니다.`};
        case 'transaction-logs:resend-callback':
          return {message: 'Callback을 1회 재전송했습니다(같은 전달 ID 사용 · 중복 수신 방지).'};
        case 'instances:resync': {
          const target = String(Math.max(...table(screen).map(x => Number(x[3]) || 0)));
          r[3] = target;
          r[4] = '일치';
          return {message: `${id}에 운영 설정 버전 ${target}을 다시 적재했습니다. 재시작 없이 적용됐고 다른 인스턴스에는 영향이 없습니다.`};
        }
        case 'instances:drain': {
          // 관리 전용 인스턴스는 업무 거래를 받지 않으므로 최소 정상 수(업무 처리 가능 대수) 계산에서 뺀다.
          const normal = table(screen).filter(x => x[2] === '정상' && x[6] !== '관리 전용').length;
          if (normal - 1 < 2) throw new RecordPortError(409, `정상 인스턴스를 최소 2대 유지해야 합니다(현재 정상 ${normal}대). 다른 인스턴스를 먼저 복귀시키세요.`);
          r[2] = 'Drain';
          return {message: `${id}가 새 거래 접수를 멈췄습니다. 처리 중 거래는 ${input.wait}초 안에 마칩니다.`, tone: 'warning'};
        }
        case 'instances:rejoin':
          r[2] = '정상';
          return {message: `${id}가 준비 상태 확인 후 거래 처리에 다시 합류했습니다.`};
        case 'instances:diagnose':
          if (input.from >= input.to) throw new RecordPortError(422, '수집 종료는 시작보다 뒤여야 합니다.');
          return {message: `진단 번들 ${id}-diag.zip을 만들었습니다(업무 원문·토큰·비밀 제외).`, result: [['수집 항목', input.items], ['기간', `${input.from.replace('T', ' ')} ~ ${input.to.replace('T', ' ')}`], ['크기', '2.4 MB']]};
        case 'api-requests:withdraw':
          for (const t of [table('api-requests'), rows().approvals || []]) {
            const x = t.find(y => y[0] === id);
            if (x) x[8] = '철회';
          }
          return {message: `${id} 신청을 취소했습니다. 신청 기록은 보존되고 설정 후보는 초안으로 돌아갔습니다. 운영 설정은 바뀌지 않았습니다.`, tone: 'warning'};
        case 'api-requests:resubmit': {
          const next = nextAuto('api-requests', 'REQ');
          const copy = [...r];
          copy[0] = next;
          copy[7] = new Date(Date.now() + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ');
          copy[8] = '승인 대기';
          table('api-requests').unshift(copy);
          rows().approvals?.unshift([...copy]);
          return {message: `${next}로 다시 신청했습니다. 반려된 ${id} 기록은 그대로 남습니다. [승인 관리]에서 승인되면 설정 동기화로 반영됩니다.`};
        }
        case 'api-requests:delete-draft':
          table(screen).splice(table(screen).indexOf(r), 1);
          return {message: `${id} 초안을 삭제했습니다.`, tone: 'warning', removed: true};
        case 'deployment-history:rollback': {
          const latest = Math.max(...table(screen).map(x => Number(x[1]) || 0));
          if (Number(r[1]) >= latest) throw new RecordPortError(409, `현재 운영 중인 버전(${r[1]})입니다. 되돌릴 이전 버전을 선택하세요.`);
          return {
            message: `버전 ${r[1]}의 설정으로 되돌리는 새 적용(버전 ${latest + 1}) 신청 REQ-RB-${r[1]}을 만들었습니다. [승인 관리]에서 승인되면 재시작 없이 모든 인스턴스에 적용됩니다. 기존 이력은 바뀌지 않습니다.`,
            result: [
              ['되돌릴 기준', `버전 ${r[1]} (${id})`],
              ['새 적용 버전', String(latest + 1)],
              ['함께 되돌아가는 적용', `${latest - Number(r[1])}건 (버전 ${Number(r[1]) + 1}~${latest})`],
              ['호환 검사', '통과 · 삭제된 참조 없음']
            ]
          };
        }
        case 'deployment-history:cancel':
          r[last] = '취소';
          return {message: `${id} 예약 적용을 취소했습니다.`};
        case 'role-groups:preview': {
          // 이 그룹 하나만 받았을 때의 실효 권한을 행위별로 요약한다(계정이 여러 그룹이면 서버가 합친 뒤 거부를 뺀다).
          const g = grantsOf(r[0]);
          const deny = new Set(g.denies);
          const keys = g.keys.filter(x => !deny.has(x));
          return {
            message: `${r[1]} 그룹의 실효 권한입니다(거부 우선). 칸별 내용은 아래 [메뉴·버튼 권한] 표에서 봅니다.`,
            result: permActions.map(x => {
              const menus = keys.filter(k => k.endsWith(':' + x.id)).map(k => screenTitle(k.split(':')[0]));
              return [x.label, menus.length ? `${menus.length}개 메뉴 · ${menus.slice(0, 4).join(', ')}${menus.length > 4 ? ' 외' : ''}` : '없음'] as [string, string];
            })
          };
        }
        case 'role-groups:apply-status':
          return {
            message: '마지막 권한 변경이 모든 인스턴스에 반영됐습니다.',
            result: [
              ['권한 세대', '41'],
              ['JAG-01 · JAG-02 · JAG-03', '반영 완료 (다음 요청부터 새 권한 확인)'],
              ['JAG-ADM-01', '반영 완료 · 관리 세션 즉시 재확인']
            ]
          };
        case 'role-groups:disable':
          r[3] = '미사용';
          return {message: `${id} 그룹을 사용 중지했습니다. 모든 인스턴스에서 즉시 권한을 회수했습니다.`, tone: 'warning'};
        case 'role-groups:enable':
          r[3] = '사용';
          return {message: `${id} 그룹을 다시 사용합니다.`};
        case 'role-groups:delete':
          table(screen).splice(table(screen).indexOf(r), 1);
          return {message: `${id} 그룹을 삭제했습니다. 과거 작업 이력은 그대로 남습니다.`, tone: 'warning', removed: true};
        case 'config-transfer:revalidate':
          r[last] = '검증 완료';
          return {message: '다시 검증했습니다. 충돌 0건.'};
        case 'config-transfer:diff':
          return {message: '충돌 비교 결과', result: [['추가', '3건'], ['변경', '5건'], ['충돌', r[last] === '검증 실패' ? '2건 (API-ORD-0003 경로 중복 등)' : '0건'], ['비밀값', '포함 안 됨 · 대상 환경에서 등록 필요']]};
        case 'config-transfer:stage':
          r[last] = '후보 저장';
          return {message: `${id} 패키지를 ${r[2]} 환경의 변경 후보로 저장했습니다. 승인·동기화 후 반영됩니다.`};
      }
      throw new RecordPortError(503, '이 조치는 아직 연결되지 않았습니다.');
    }
  };
}
/** 동기화 완료 이벤트를 목록에 반영한다(사용 여부 열, 승인 대상 메뉴의 마지막 적용 상태 열). */
export function bindAppliedStatus(rows: () => Record<string, string[][]>) {
  const handler = (route: string, id: string, enabled: boolean) => {
    const use = screenOf(route).columns.indexOf('사용 여부');
    const row = (route === 'notification-recipients' ? recipientRows : rows()[route])?.find(x => x[0] === id);
    if (row && use > 0) row[use] = enabled ? '사용' : '미사용';
    if (!['scopes', 'auth-policies', 'communication-policies', 'notifications', 'notification-recipients'].includes(route)) return;
    const r = (route === 'notification-recipients' ? recipientRows : rows()[route])?.find(x => x[0] === id);
    if (r) r[r.length - 1] = '적용 완료';
  };
  reviewEvents.applied.add(handler);
  return () => reviewEvents.applied.delete(handler);
}
