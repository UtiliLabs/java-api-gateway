import * as React from 'react';
import {ReadDialog} from '../../../shared/ui/dialogs/ReadDialog';
import {MfaEnrollmentInfo} from '../../../shared/ui/forms/MfaEnrollmentInfo';
import {RecoveryCodeList} from '../../../shared/ui/forms/RecoveryCodeList';
import type {AccountPort, FieldErrors, MfaEnrollment} from '../model/account';
import {AccountFormFrame, AccountInput, useAccountForm, type AccountFormHooks} from './AccountFormFrame';

interface Props extends AccountFormHooks {
  enrolled: boolean;
  port: Pick<AccountPort, 'prepareMfa' | 'confirmMfa'>;
  /** 복구 코드까지 보관했다. 모든 접속이 끝났으므로 로그인 화면으로 간다. */
  onDone: () => void;
}
const secrets = ['current', 'code'] as const;

/**
 * 추가 인증 교체 팝업: 본인 확인(비밀번호와 지금 쓰는 코드) → 새 기기 등록과 코드 확인 → 새 복구 코드 보관.
 * 새 코드를 확인하기 전에 그만두면 지금 쓰는 인증 수단이 그대로 유효하다.
 */
export function MfaReplaceForm({port, enrolled, onDone, ...hooks}: Props) {
  const form = useAccountForm(secrets, hooks);
  const [recovery, setRecovery] = React.useState(false);
  const [prepared, setPrepared] = React.useState<{enrollment: MfaEnrollment; pending: string}>();
  const [codes, setCodes] = React.useState<readonly string[]>();
  const submit = () => {
    const {current, code} = form.values;
    const found: FieldErrors = {};
    if (!prepared && !current) found.current = '현재 비밀번호를 입력하세요.';
    if ((prepared || enrolled) && (!prepared && recovery ? !code.trim() : !/^\d{6}$/.test(code.trim())))
      found.code = !prepared && recovery ? '보관한 복구 코드를 입력하세요.' : '인증 앱에 표시된 6자리 숫자를 입력하세요.';
    if (Object.keys(found).length) return form.reject(found);
    void form.run(secrets, async () => {
      if (prepared) {
        setCodes(await port.confirmMfa(prepared.pending, code.trim()));
        // 복구 코드는 여기서만 볼 수 있다. 보관했다고 확인할 때까지 화면을 떠나지 않게 한다.
        hooks.onGuard(true, true);
      } else {
        setPrepared(await port.prepareMfa(current, code.trim(), recovery));
        hooks.onGuard(true, false);
      }
    });
  };
  if (codes)
    return (
      <ReadDialog title="새 복구 코드 보관" form locked onClose={onDone}>
        <p className="section-note">복구 코드는 지금 한 번만 보입니다. 인증 앱을 쓸 수 없을 때 로그인에 씁니다.</p>
        <RecoveryCodeList codes={codes}>
          {kept => (
            <div className="action-buttons end">
              <button type="button" className="primary" disabled={!kept} onClick={onDone}>
                다시 로그인
              </button>
            </div>
          )}
        </RecoveryCodeList>
      </ReadDialog>
    );
  return (
    <AccountFormFrame
      title={enrolled ? '추가 인증 교체' : '추가 인증 등록'}
      submit={prepared ? (enrolled ? '교체' : '등록') : '다음'}
      form={form}
      onSubmit={submit}
      onCancel={hooks.onCancel}
    >
      {prepared ? (
        <>
          <MfaEnrollmentInfo enrollment={prepared.enrollment} />
          <div className="form-grid">
            <AccountInput form={form} name="code" label="새 인증 앱의 코드" maxLength={6} autoFocus wide />
          </div>
          <p className="section-note">
            {enrolled
              ? '교체하면 모든 접속 세션이 종료되고, 이전 인증 앱과 복구 코드는 쓸 수 없습니다.'
              : '등록하면 모든 접속 세션이 종료되고 다음 로그인부터 인증 코드가 필요합니다.'}
          </p>
        </>
      ) : (
        <>
          <div className="form-grid">
            <AccountInput form={form} name="current" label="현재 비밀번호" type="password" wide={!enrolled} />
            {enrolled && (
              <>
                <AccountInput form={form} name="code" label={recovery ? '복구 코드' : '지금 쓰는 인증 코드'} maxLength={recovery ? 64 : 6} />
                <label className="check-line wide">
                  <input
                    type="checkbox"
                    checked={recovery}
                    disabled={form.busy}
                    onChange={e => {
                      setRecovery(e.target.checked);
                      form.change('code', '');
                    }}
                  />
                  인증 앱을 쓸 수 없어 복구 코드로 확인
                </label>
              </>
            )}
          </div>
          <p className="section-note">
            {enrolled ? '새 인증 앱의 코드를 확인할 때까지 지금 쓰는 인증 수단이 유효합니다.' : '인증 앱을 등록하려면 현재 비밀번호를 입력하세요.'}
          </p>
        </>
      )}
    </AccountFormFrame>
  );
}
