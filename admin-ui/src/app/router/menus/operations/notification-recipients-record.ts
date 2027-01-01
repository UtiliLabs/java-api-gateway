import {ScreenSpec} from '../../../../shared/ui/forms/record-spec';
import {secretsOf, useField, nameField} from '../common-fields';

/** 알림 수신 대상의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const recipients: ScreenSpec = {
  approval: true,
  editable: true,
  description: '알림 수신 그룹과 전달 채널을 등록합니다. Webhook 주소는 다시 표시되지 않습니다.',
  form: [
    {key: 'id', label: '그룹 ID', kind: 'id', column: 0},
    nameField('그룹 이름'),
    {key: 'owner', label: '담당 부서', kind: 'text', required: true, maxLength: 80, column: 2, placeholder: 'IT운영팀', hint: '알림을 받아 조치할 책임 부서입니다.'},
    useField,
    {key: 'channels', label: '전달 채널', kind: 'multi', required: true, codeGroup: 'ALERT_CHANNEL', column: 4, section: '채널', hint: "'관리자 화면'은 수신자 본인 화면의 알림입니다. Slack·Mattermost·Webhook은 그룹 공용 채널로 보냅니다."},
    {key: 'slack', label: 'Slack Webhook URL', kind: 'secret', keepOnEdit: true, when: v => (v.channels || '').includes('Slack'), placeholder: 'https://hooks.slack.com/services/…', hint: '인터넷이 없는 곳은 메일·사내 메신저 Webhook을 씁니다.', section: '채널'},
    {key: 'mattermost', label: 'Mattermost Webhook URL', kind: 'secret', keepOnEdit: true, when: v => (v.channels || '').includes('Mattermost'), placeholder: 'https://mattermost.corp.local/hooks/…', section: '채널'},
    {key: 'emails', label: '수신 메일 주소', kind: 'textarea', required: true, maxLength: 2000, when: v => (v.channels || '').includes('Email'), placeholder: 'ops@corp.local\nbatch@corp.local', hint: '한 줄에 하나씩, 최대 20개. 메일은 공통 발송 실행기로 보내며 실패해도 거래를 막지 않습니다.', section: '채널'},
    {key: 'smtpKey', label: 'SMTP 계정', kind: 'select', required: true, when: v => (v.channels || '').includes('Email'), options: l => secretsOf(l, 'SMTP 계정'), hint: '[키·인증서 관리]에 등록한 SMTP 계정 비밀(SEC)을 고릅니다. 서버 주소·포트·TLS는 그 비밀에 함께 저장됩니다.', section: '채널'},
    {key: 'webhook', label: 'Webhook URL', kind: 'secret', keepOnEdit: true, when: v => (v.channels || '').includes('Webhook'), placeholder: 'https://hooks.partner.local/jag', hint: 'https 주소만 허용합니다.', section: '채널'},
    {key: 'webhookSign', label: '본문 서명(HMAC-SHA256)', kind: 'select', required: true, codeGroup: 'USE_YN', initial: '사용', when: v => (v.channels || '').includes('Webhook'), hint: '받는 쪽이 X-JAG-Signature 헤더로 위조를 확인합니다.', section: '채널'},
    {key: 'webhookKey', label: '서명 비밀', kind: 'select', required: true, when: v => (v.channels || '').includes('Webhook') && v.webhookSign === '사용', options: l => secretsOf(l, '서명 비밀'), hint: '[키·인증서 관리]의 비밀(SEC) 중 용도가 서명 비밀인 항목입니다.', section: '채널'},
    {
      key: 'members',
      label: '수신자',
      kind: 'multi',
      required: true,
      column: 3,
      section: '수신자',
      options: l => (l['admin-accounts'] || []).filter(a => a[3] === '사용').map(a => a[1]),
      hint: '[사용자 관리]의 계정입니다. 관리자 화면 알림(종 모양)으로 받고, Email 채널이면 계정 메일로도 받습니다.'
    }
  ],
  actions: [
    {id: 'send-test', label: '시험 발송', group: '점검', reason: false, help: '이 그룹의 채널로 시험 메시지를 보냅니다(업무 데이터 없음).', effect: '채널별 전송 결과를 보여 줍니다.'},
    {
      id: 'retire',
      label: '폐기',
      group: '폐기',
      danger: true,
      help: '더 이상 쓰지 않는 수신 그룹을 폐기합니다. 발송 규칙이 참조 중이면 폐기할 수 없습니다.',
      effect: '그룹과 등록된 Webhook을 폐기합니다. 되돌릴 수 없습니다.',
      blockedBy: r => (r[4] === '사용' ? '사용 중인 그룹입니다. 먼저 [수정]에서 사용 여부를 미사용으로 바꾸고, 참조하는 발송 규칙을 정리하세요.' : '')
    }
  ]
};
