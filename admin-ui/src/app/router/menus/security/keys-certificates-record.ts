import {ScreenSpec, Values} from '../../../../shared/ui/forms/record-spec';
import {nameField, state} from '../common-fields';

/** 인증서·키 파일이 아니라 접속 계정·비밀 값을 보관하는 용도(ID 유형 SEC). SSH 키만 키 파일을 함께 받는다. */
const secretUsages = ['DB 접속 계정', 'SSH 키', '파일 서버 계정', '송신 인증 비밀', '브로커 접속 계정', 'SMTP 계정', '서명 비밀'];
const isSecret = (v: Values) => secretUsages.includes(v.usage);
const keyFile = (v: Values) => !isSecret(v) || v.usage === 'SSH 키';

/** 키·인증서 관리의 입력·조치 명세. 실행 권한과 대상 상태는 저장 시 서버에서 다시 확인한다. */
export const keys: ScreenSpec = {
  editable: true,
  description: '토큰 서명 키·TLS 인증서와 업무 DB·파일 서버·메일 접속 비밀을 등록합니다. 개인키·비밀번호 원문은 저장 후 다시 볼 수 없습니다.',
  form: [
    {key: 'id', label: '키 ID', kind: 'id', column: 0, typeCode: v => (!v.usage ? '' : isSecret(v) ? 'SEC' : v.usage === 'JWT 서명' ? 'KEY' : 'CRT')},
    nameField('인증서 이름'),
    {key: 'usage', label: '용도', kind: 'select', required: true, column: 2, fixedOnEdit: true, codeGroup: 'KEY_USAGE'},
    {key: 'algorithm', label: '알고리즘', kind: 'select', required: true, column: 3, codeGroup: 'KEY_ALGORITHM', when: keyFile},
    {key: 'privateKey', label: '개인키', kind: 'readonly', initial: '받지 않음 · 공개 인증서만 등록', when: v => ['호출자 신뢰 CA', '호출자 인증서', '대상 신뢰 CA'].includes(v.usage)},
    {key: 'file', label: '인증서·키 파일', kind: 'file', required: true, keepOnEdit: true, when: keyFile, hint: 'PEM 또는 PKCS#12(.p12). SSH 키는 OpenSSH 개인키. 개인키 원문은 암호화 저장되고 화면에 다시 표시되지 않습니다.'},
    {key: 'passphrase', label: '파일 비밀번호', kind: 'secret', when: keyFile, hint: 'PKCS#12·암호화된 SSH 키만 입력합니다. 저장하지 않습니다.'},
    {key: 'login', label: '접속 계정', kind: 'text', required: true, maxLength: 128, when: v => ['DB 접속 계정', '파일 서버 계정', '브로커 접속 계정', 'SMTP 계정', 'SSH 키'].includes(v.usage), section: '비밀'},
    {key: 'secretValue', label: '비밀번호·비밀 값', kind: 'secret', required: true, keepOnEdit: true, when: v => isSecret(v) && v.usage !== 'SSH 키', hint: '암호화 저장하고 다시 표시하지 않습니다. 교체는 [키 교체]로 합니다.', section: '비밀'},
    {key: 'smtpHost', label: 'SMTP 서버', kind: 'text', required: true, maxLength: 253, when: v => v.usage === 'SMTP 계정', placeholder: 'smtp.corp.local', section: '비밀'},
    {key: 'smtpPort', label: 'SMTP 포트', kind: 'number', required: true, min: 1, max: 65535, initial: '587', when: v => v.usage === 'SMTP 계정', hint: 'STARTTLS(587) 또는 TLS(465)만 씁니다. 평문 25는 거절합니다.', check: v => (v.smtpPort === '25' ? '평문 SMTP(25)는 쓸 수 없습니다. 587 또는 465를 쓰세요.' : ''), section: '비밀'},
    {key: 'expires', label: '만료일', kind: 'readonly', column: 4, when: keyFile, hint: '파일에서 자동으로 읽습니다.'},
    {key: 'rotateBy', label: '교체 기한', kind: 'date', column: 4, when: isSecret, hint: '이 날짜가 다가오면 [알림 설정 관리]의 만료 임박 알림이 갑니다.'}
  ],
  actions: [
    {id: 'verify', label: '검증', group: '점검', reason: false, help: '인증서 체인·만료·키 쌍 일치를 확인합니다.', effect: '검증 결과와 남은 유효 기간을 보여 줍니다.'},
    {id: 'jwks', label: 'JWKS 확인', group: '점검', reason: false, help: '이 서명 키가 공개 JWKS에 어떻게 노출되는지 확인합니다.', effect: 'kid·알고리즘·공개 여부를 보여 줍니다.', appliesTo: r => r[2] === 'JWT 서명'},
    {
      id: 'rotate',
      label: '키 교체',
      group: '교체·폐기',
      reauth: true,
      blockedBy: r => (state(r) === '폐기' ? '폐기된 키는 교체할 수 없습니다. 새 키로 등록하세요.' : ''),
      help: '만료 전 새 인증서·키로 바꿉니다. 전환 시각까지 기존 키도 함께 검증에 사용됩니다.',
      effect: '새 키를 등록하고 전환 시각에 서명 키를 바꿉니다.',
      fields: [
        {key: 'file', label: '새 인증서·키 파일', kind: 'file', required: true},
        {key: 'switchAt', label: '전환 시각', kind: 'datetime', required: true, hint: '토큰 최대 유효 시간 이상 겹치게 둡니다.'}
      ]
    },
    {id: 'revoke', label: '폐기', group: '교체·폐기', danger: true, reauth: true, help: '유출·만료된 키를 폐기합니다. 참조 중인 Adapter·정책이 있으면 폐기할 수 없습니다.', effect: '키를 사용할 수 없게 하고 공개 JWKS에서 제거합니다.', blockedBy: r =>
        state(r) === '폐기'
          ? '이미 폐기된 키입니다.'
          : r[2] === 'JWT 서명' && state(r) === '유효'
            ? '토큰 서명에 사용 중인 키입니다. 먼저 [키 교체]로 새 키로 바꾼 뒤 폐기하세요.'
            : ''
    }
  ]
};
