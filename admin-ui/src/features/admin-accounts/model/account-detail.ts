import type {AccountSecurity} from '../../../shared/api/contracts/admin-account';
import type {DetailView} from '../../../shared/ui/pages/detail-view';

/** 가린 계정 정보와 인증 상태만 상세에 넣는다. 재인증 후 받은 원문은 조치 화면의 수명 안에서만 사용한다. */
export function accountDetail(s: AccountSecurity, environment: string): DetailView {
  return {
    title: s.name ? `${s.name} · ${s.loginId}` : s.loginId,
    sections: [
      {title: '기본 정보', fields: [
        ['로그인 ID', s.loginId], ['직원명', s.name || '—'], ['사번', s.employeeNo || '—'],
        ['부서', s.department || '—'], ['이메일', s.email || '—'], ['휴대폰', s.phone || '—'],
        ['관리 환경', environment]
      ]},
      {title: '권한', fields: [
        ['권한 그룹', s.group
          ? {text: `${s.groupName} (${s.group})`, route: 'role-groups', openId: s.group} : '—'],
        ['사용 여부', {status: s.enabled ? '사용' : '미사용'}],
        ['권한 시작일', s.validFrom || '—'], ['권한 종료일', s.validTo || '없음']
      ]},
      {title: '인증 상태', fields: [
        ['계정 상태', {status: !s.enabled ? '중지' : s.locked ? '잠금' : '사용', group: 'ACCOUNT'}],
        ['로그인 실패 횟수', String(s.failures)], ['MFA 상태', s.mfa],
        ['접속 세션 수', String(s.sessions)], ['최근 로그인', s.lastLogin],
        ['비밀번호 변경일시', s.passwordChangedAt], ['비밀번호 만료일시', s.passwordExpiresAt],
        ['비밀번호 변경 필요', s.mustChangePassword ? '예' : '아니요']
      ]}
    ]
  };
}
