import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {DetailTable} from '../../../shared/ui/pages/DetailTable';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {Section} from '../../../shared/ui/pages/Section';
import {accountTime, type AccountProfile, type AccountSession} from '../model/account';

interface Props {
  profile: AccountProfile;
  sessions: readonly AccountSession[];
  onEdit: () => void;
  onPassword: () => void;
  onMfa: () => void;
  onReload: () => void;
  onLogout: () => void;
  onEnd: (session: AccountSession) => void;
}

/** 내 계정 조회. 본인 정보이므로 이름·사번·연락처를 가리지 않는다(04 U124). 기기 이름은 참고 정보이며 서버가 줄 때만 열을 둔다. */
export function AccountOverview({profile: p, sessions, onEdit, onPassword, onMfa, onReload, onLogout, onEnd}: Props) {
  const device = sessions.some(item => item.device);
  return (
    <RecordFrame
      label="내 계정"
      recordId={p.id}
      title={p.displayName ? `${p.displayName} · ${p.id}` : p.id}
      actions={
        <>
          <button onClick={onPassword}>비밀번호 변경</button>
          <button onClick={onMfa}>{p.mfaEnabled ? '추가 인증 교체' : '추가 인증 등록'}</button>
          <button className="primary" onClick={onEdit}>
            정보 수정
          </button>
        </>
      }
    >
      <Section title="기본 정보">
        <DetailFields
          fields={[
            ['계정 ID', p.id],
            ['직원명', p.displayName || '미등록'],
            ['사번', p.employeeNo],
            ['부서', p.organization],
            ['이메일', p.email],
            ['휴대폰', p.phone],
            ['권한 그룹', p.role],
            ['상태', {status: p.status}]
          ]}
        />
      </Section>
      <Section title="로그인 · 비밀번호">
        <DetailFields
          fields={[
            ['마지막 로그인', accountTime(p.lastLogin)],
            ['MFA 상태', p.mfaEnabled ? '등록' : '미등록'],
            ['비밀번호 변경일', accountTime(p.passwordChanged)],
            ['만료 예정일', accountTime(p.passwordExpires)]
          ]}
        />
      </Section>
      <Section title="접속 세션" caption={`${sessions.length}개`} action={<button onClick={onReload}>새로고침</button>}>
        <DetailTable
          label="접속 세션"
          columns={[...(device ? ['기기'] : []), '접속 시각', '마지막 활동', '상태', '관리']}
          rows={sessions.map(item => [
            ...(device ? [item.device || '—'] : []),
            accountTime(item.connectedAt),
            accountTime(item.lastActive),
            {status: item.current ? '현재 세션' : '접속 중', tone: item.current ? 'good' : 'neutral'} as const,
            <button key={item.id} onClick={() => (item.current ? onLogout() : onEnd(item))}>
              {item.current ? '로그아웃' : '세션 종료'}
            </button>
          ])}
          empty="접속 세션이 없습니다."
        />
      </Section>
    </RecordFrame>
  );
}
