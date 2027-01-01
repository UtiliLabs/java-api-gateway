import {validatePassword, type PasswordChange} from '../model/account';
import {AccountFormFrame, AccountInput, useAccountForm, type AccountFormHooks} from './AccountFormFrame';

const names = ['current', 'next', 'confirmation'] as const;

/**
 * 비밀번호 변경 팝업. 새 비밀번호와 확인을 나란히 두고, 서로 다르면 입력하는 동안 바로 알린다.
 * 성공하면 모든 접속이 끝나므로 페이지가 로그인 화면으로 보낸다. 강도·재사용 규칙은 서버가 판정한다.
 */
export function PasswordForm({onChange, ...hooks}: AccountFormHooks & {onChange: (change: PasswordChange) => Promise<void>}) {
  const form = useAccountForm(names, hooks);
  const {next, confirmation} = form.values;
  const submit = () => {
    const found = validatePassword(form.values);
    if (Object.keys(found).length) form.reject(found);
    else void form.run(names, () => onChange(form.values));
  };
  return (
    <AccountFormFrame title="비밀번호 변경" submit="비밀번호 변경" form={form} onSubmit={submit} onCancel={hooks.onCancel}>
      <div className="form-grid">
        <AccountInput form={form} name="current" label="현재 비밀번호" type="password" wide />
        <AccountInput form={form} name="next" label="새 비밀번호" type="password" />
        <AccountInput
          form={form}
          name="confirmation"
          label="새 비밀번호 확인"
          type="password"
          // 아직 치는 중인 앞부분은 틀렸다고 하지 않고, 어긋난 글자부터 알린다.
          warning={confirmation && !next.startsWith(confirmation) ? '새 비밀번호와 다릅니다.' : undefined}
        />
      </div>
      <p className="section-note">바꾸면 모든 접속 세션이 종료되고 새 비밀번호로 다시 로그인합니다.</p>
    </AccountFormFrame>
  );
}
