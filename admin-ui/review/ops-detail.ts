/**
 * 운영 관리 상세(검토 대역): 파일 로그 · 알림 발송 규칙 · 알림 수신 그룹.
 * 각 상세는 '무엇을 · 누구에게/어디에 · 어디서 바꾸고 어디서 결과를 보는지'를 한 화면에서 잇는다(화면 간 연결고리, 04 U85).
 * 값은 서버가 권한·마스킹을 적용해 준다고 가정한다(Webhook 주소·비밀은 '등록됨'만 보인다).
 */
import type {DetailView} from '../src/shared/ui/pages/detail-view';
import {deliveryRows, recipientAccounts, recipientRows} from './notification-recipients';

type Row = readonly string[];
type Values = Readonly<Record<string, string>>;
const fields = (...f: [string, string][]) => f;

/** 파일 로그 상세. 환경 공통은 보존·정리와 인스턴스별 적용을, 대상별 지정은 상속 관계와 대상 화면을 보인다. */
export function fileLogDetail(r: Row, v: Values | null, d: Readonly<Record<string, readonly Row[]>>): DetailView {
  const [id, kind, level, effective, source, state] = r;
  const common = kind === '환경 공통';
  const until = v?.until ? v.until.replace('T', ' ') : '';
  const nodes = (d.instances || []).slice(0, 3).map(x => String(x[0]));
  const targetRoute = kind === 'Adapter' ? 'adapters' : kind === '처리 단계 거래' ? 'jobs' : kind === '인스턴스' ? 'instances' : '';
  return {
    title: `${id} · 파일 로그`,
    subtitle: common ? '환경 공통 · 모든 대상의 기본 수준과 파일 보존·정리' : `${kind} 지정 · 지정하지 않은 대상은 환경 공통을 따름`,
    badges: [{label: state || '적용 완료', tone: 'good'}],
    metrics: [
      ['설정 레벨', level],
      ['적용 레벨', effective],
      ['출처', source],
      ['반영', '즉시 · 재시작 없음']
    ],
    sections: [
      {
        title: '로그 수준',
        fields: fields(
          ['대상', `${kind} · ${id}`],
          ['설정 레벨 / 적용 레벨', `${level} / ${effective}`],
          ['DEBUG 자동 복귀', until ? `${until}에 이전 수준으로 복귀` : ['DEBUG', 'TRACE'].includes(level) ? '종료 시각 없음 · [즉시 복귀]로 되돌림' : '해당 없음'],
          ['반영 방식', '저장하면 모든 인스턴스에 바로 반영(보안 즉시 반영 경로 · 승인 없음)']
        )
      },
      common
        ? {
            title: '보존 · 정리',
            caption: '모든 인스턴스 공통 · 인스턴스마다 자기 로그 폴더를 정리',
            fields: fields(
              ['파일 보존 기간', `${v?.retentionDays || '30'}일 (지난 파일 · 압축본 포함)`],
              ['총 용량 상한', `인스턴스별 ${v?.totalGb || '20'} GB · 넘으면 오래된 파일부터 정리`],
              ['지난 파일 압축', v?.compress || '사용'],
              ['정리 시간', `매일 ${v?.cleanupTime || '03:00'} (KST) · 일자 회전(자정)과 별개`],
              ['지우지 않는 파일', '지금 쓰는 파일 · 내려받기 중인 파일']
            ),
            note: '파일 내용은 관리 화면에서 열지 않습니다. 필요한 파일은 [인스턴스 관리] 상세의 [로그 파일 내려받기]로 받습니다(최대 7일 · 100 MB, 재인증·감사).',
            noteTone: 'muted'
          }
        : {
            title: '보존 · 정리',
            fields: fields(['보존 · 정리', '환경 공통(JAG-GATEWAY)을 따릅니다. 대상별로 따로 정하지 않습니다.'])
          },
      ...(common
        ? [
            {
              title: '인스턴스별 적용',
              caption: '검토 대역의 관측값',
              table: {
                columns: ['인스턴스', '로그 수준', '최근 정리', '로그 폴더 사용'],
                rows: (nodes.length ? nodes : ['JAG-01', 'JAG-02']).map((n, i) => [n, `${effective} 적용 완료`, `12-13 03:00 · 파일 ${3 + i}개 정리`, `${(4.2 + i * 1.3).toFixed(1)} GB / ${v?.totalGb || '20'} GB`]),
                open: {route: 'instances', column: 0}
              }
            }
          ]
        : [])
    ],
    links: [
      ...(targetRoute ? [{label: `${kind} 상세`, route: targetRoute, openId: id}] : []),
      {label: '인스턴스 관리 (로그 파일 내려받기)', route: 'instances'},
      {label: 'DB 로그 (거래 상세 로그 저장 방식·보존)', route: 'log-settings'}
    ]
  };
}

const recipientOf = (name: string) => recipientRows.find(g => g[1] === name);
const people = (g: Row | undefined) => (g ? g[3].split(' · ').filter(Boolean) : []);

/** 사건 조건을 사람이 읽는 문장으로(이벤트별 단위). */
function condition(event: string, v: Values | null): string {
  const t = v?.threshold || '3',
    p = v?.period || '5';
  switch (event) {
    case 'Health 연속 실패':
      return `대상 서버 Health가 ${t}회 연속 실패하면`;
    case '인증 실패 임계치':
      return `${p}분 동안 인증 실패가 ${t}건을 넘으면`;
    case '응답 지연':
      return `${p}분 평균 응답이 ${t} ms를 넘으면`;
    case '오류율 초과':
      return `${p}분 오류율이 ${t}%를 넘으면`;
    case 'DB 저장 용량 임계':
      return `DB 저장 공간 사용률이 ${t}%를 넘으면`;
    case '실행 시간 초과':
      return `실행이 ${t}분을 넘으면`;
    case '레코드 오류 집계':
      return `레코드 오류가 ${t}건을 넘으면`;
    default:
      return `'${event}' 사건이 생기면`;
  }
}

/** 알림 발송 규칙 상세: 언제 · 누구에게 · 어떻게 · 최근 발송 · 적용 경로. */
export function notificationRuleDetail(r: Row, v: Values | null): DetailView {
  const [id, name, event, groupName, use, state] = r;
  const g = recipientOf(groupName);
  const members = people(g);
  const channels = g ? g[4] : '미확인';
  const sent = deliveryRows.filter(x => x[1] === id);
  const target = v?.target || '전체 서버군';
  const when = `${target}에서 ${condition(event, v)}`;
  return {
    title: `${name} · ${id}`,
    subtitle: `발송 규칙 · ${event}`,
    badges: [
      {label: use, tone: use === '사용' ? 'good' : 'neutral'},
      {label: state, tone: 'neutral'},
      {label: v?.severity || '주의', tone: 'warning'}
    ],
    metrics: [
      ['받는 사람', `${members.length}명 + 그룹 채널`],
      ['전달 채널', channels],
      ['최근 발송', sent.length ? sent[0][0] : '없음'],
      ['최근 실패', `${sent.filter(x => x[6].startsWith('실패')).length}건`]
    ],
    sections: [
      {
        title: '이 규칙이 하는 일',
        accent: 'result',
        fields: fields(
          ['언제', when],
          ['누구에게', g ? `${g[1]}(${g[2]}) · ${members.join(', ')}` : `${groupName} (수신 그룹을 찾을 수 없음)`],
          ['어떻게', `${channels}로 즉시 알림 · 계속되면 ${v?.cycle || '60'}초마다 다시 · 같은 사건은 ${v?.suppress || '30'}분 동안 한 번만`],
          ['복구 시', (v?.recovery || '사용') === '사용' ? '정상으로 돌아오면 복구 알림을 보냄' : '복구 알림 없음']
        )
      },
      {
        title: '받는 사람',
        caption: '수신 그룹 이름을 누르면 그룹 상세로 이동합니다(수신자·채널은 그룹에서 바꿈).',
        table: {
          columns: ['수신 그룹', '담당 부서', '수신자', '받는 방법'],
          rows: g
            ? [
                [g[0], g[2], '—', '그룹 채널 · ' + g[4].split(' · ').filter(c => c !== '관리자 화면').join(', ')],
                ...members.map(m => [g[0], g[2], `${m} (${recipientAccounts[m] || '계정 확인 필요'})`, '관리자 화면 알림' + (g[4].includes('Email') ? ' · 계정 메일' : '')])
              ]
            : [],
          open: {route: 'notification-recipients', column: 0}
        }
      },
      {
        title: '최근 발송',
        caption: sent.length ? `최근 ${sent.length}건 · 실패 건은 [최근 실패 재발송]으로 다시 보냅니다.` : '최근 발송이 없습니다.',
        table: {columns: ['발송 일시', '대상', '채널', '결과'], rows: sent.map(x => [x[0], x[3], x[5], x[6]])}
      },
      {
        title: '변경과 적용',
        fields: fields(
          ['현재 상태', state],
          ['바꾸는 순서', '[수정] → 승인 관리(설정 변경 승인) → 설정 적용 관리(적용 대기) → 적용 이력에서 결과 확인'],
          ['시험', '[조건 시험]은 발송 없이 판정만, [시험 발송]은 실제 채널로 시험 메시지를 보냄']
        )
      }
    ],
    links: [
      {label: '수신 그룹 상세', route: 'notification-recipients', openId: g?.[0]},
      {label: '설정 적용 관리', route: 'sync-management'},
      {label: '관리자 작업 이력 (이 규칙)', route: 'admin-audit', conditions: [{label: '대상 ID', value: id}]}
    ]
  };
}

/** 알림 수신 그룹 상세: 누가 · 어떤 채널로 · 어떤 알림을 받는지. */
export function recipientDetail(r: Row, rules: readonly Row[]): DetailView {
  const [id, name, dept, , channels, use, state] = r;
  const members = people(r);
  const mine = rules.filter(x => x[3] === name);
  const sent = deliveryRows.filter(x => x[4] === name);
  const groupChannels = channels.split(' · ').filter(c => c !== '관리자 화면');
  return {
    title: `${name} · ${id}`,
    subtitle: `수신 그룹 · ${dept}`,
    badges: [
      {label: use, tone: use === '사용' ? 'good' : 'neutral'},
      {label: state, tone: 'neutral'}
    ],
    metrics: [
      ['수신자', `${members.length}명`],
      ['받는 알림 규칙', `${mine.length}개`],
      ['전달 채널', channels],
      ['최근 실패', `${sent.filter(x => x[6].startsWith('실패')).length}건`]
    ],
    sections: [
      {
        title: '누가 받나',
        caption: '수신자는 [관리자 계정 관리]의 계정입니다. 계정 ID를 누르면 계정 상세로 이동합니다.',
        table: {
          columns: ['계정 ID', '이름', '담당 부서', '받는 방법'],
          rows: members.map(m => [recipientAccounts[m] || '—', m, dept, '관리자 화면 알림' + (channels.includes('Email') ? ' · 계정 메일' : '')]),
          open: {route: 'admin-accounts', column: 0}
        }
      },
      {
        title: '그룹 채널',
        fields: groupChannels.length
          ? groupChannels.map(c => [c, c === 'Email' ? '수신자 계정 메일 + 추가 수신 주소 · SMTP 계정은 [키·인증서 관리]' : '등록됨 (주소는 보안상 다시 표시하지 않음)'] as [string, string])
          : fields(['그룹 채널', '없음 · 수신자 관리자 화면으로만 받음'])
      },
      {
        title: '받는 알림',
        caption: '이 그룹으로 보내는 발송 규칙입니다. 규칙 ID를 누르면 발송 조건을 봅니다.',
        table: {columns: ['규칙 ID', '규칙 이름', '이벤트', '사용 여부'], rows: mine.map(x => [x[0], x[1], x[2], x[4]]), open: {route: 'notifications', column: 0}},
        note: mine.length ? undefined : '이 그룹으로 보내는 규칙이 없습니다. [발송 규칙] 탭에서 규칙을 등록하세요.',
        noteTone: 'warning'
      },
      {
        title: '최근 발송',
        table: {columns: ['발송 일시', '규칙 ID', '이벤트', '채널', '결과'], rows: sent.map(x => [x[0], x[1], x[2], x[5], x[6]])}
      }
    ],
    links: [
      {label: '발송 규칙 (이 그룹)', route: 'notifications', conditions: [{label: '수신 그룹', value: name}]},
      {label: '설정 적용 관리', route: 'sync-management'}
    ]
  };
}
