import {DetailFields} from '../../../shared/ui/pages/DetailFields';
import {accountTime, validateReason, type AccountSession} from '../model/account';
import {AccountFormFrame, AccountInput, useAccountForm, type AccountFormHooks} from './AccountFormFrame';

interface Props extends AccountFormHooks {
  target: AccountSession;
  onEnd: (reason: string, password: string) => Promise<void>;
}

/** 다른 곳에 남은 본인 접속을 끝내는 팝업. 지금 쓰는 접속은 로그아웃으로 끝내므로 대상이 아니다. */
export function SessionEndForm({target, onEnd, ...hooks}: Props) {
  const form = useAccountForm(['reason', 'current'] as const, hooks);
  const submit = () => {
    const found = {...validateReason(form.values.reason), ...(form.values.current ? {} : {current: '현재 비밀번호를 입력하세요.'})};
    if (Object.keys(found).length) form.reject(found);
    else void form.run(['current'], () => onEnd(form.values.reason.trim(), form.values.current));
  };
  return (
    <AccountFormFrame title="접속 세션 종료" submit="세션 종료" form={form} onSubmit={submit} onCancel={hooks.onCancel}>
      <DetailFields
        fields={[
          ...(target.device ? [['기기', target.device] as const] : []),
          ['접속 시각', accountTime(target.connectedAt)],
          ['마지막 활동', accountTime(target.lastActive)]
        ]}
      />
      <div className="form-grid">
        <AccountInput form={form} name="reason" label="종료 사유" maxLength={500} wide />
        <AccountInput form={form} name="current" label="현재 비밀번호" type="password" wide />
      </div>
      <p className="section-note">종료한 접속은 바로 로그아웃됩니다. 지금 쓰는 접속은 그대로입니다.</p>
    </AccountFormFrame>
  );
}
