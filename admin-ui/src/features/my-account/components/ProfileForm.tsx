import * as React from 'react';
import {ConfirmDialog} from '../../../shared/ui/dialogs/ConfirmDialog';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {FormSection} from '../../../shared/ui/forms/FormParts';
import {RequiredNote} from '../../../shared/ui/forms/RequiredNote';
import {RecordFrame} from '../../../shared/ui/pages/RecordFrame';
import {validateProfile, type AccountProfile, type ProfileChange} from '../model/account';
import {AccountInput, useAccountForm, type AccountFormHooks} from './AccountFormFrame';

interface Props extends AccountFormHooks {
  profile: AccountProfile;
  onSave: (change: ProfileChange, password: string) => Promise<void>;
}

/**
 * 내 정보 수정. 다른 메뉴의 수정과 같이 조회 화면 자리에서 같은 항목·순서로 지금 값을 보이고, 바꿀 수 있는 칸만 연다.
 * 저장할 때 현재 비밀번호로 본인임을 확인한다. 바꾼 연락처만 보내고, 비우면 삭제로 보낸다.
 */
export function ProfileForm({profile, onSave, ...hooks}: Props) {
  // 가린 이름을 받았다면 그 문자열이 그대로 저장되지 않게 비워 둔다. 연락처는 바꾸지 않으면 보내지 않으므로 그대로 둔다.
  const name = profile.displayName.includes('*') ? '' : profile.displayName;
  const form = useAccountForm(['name', 'email', 'phone', 'current'] as const, hooks, {name, email: profile.email, phone: profile.phone});
  const [confirm, setConfirm] = React.useState(false);
  const contact = (key: 'email' | 'phone') => {
    const value = form.values[key].trim();
    return value === profile[key] ? {} : {[key]: value || null};
  };
  const change: ProfileChange = {name: form.values.name, ...contact('email'), ...contact('phone')};
  const dirty = form.values.name !== name || 'email' in change || 'phone' in change;
  const review = () => {
    const found = validateProfile(change);
    if (Object.keys(found).length) form.reject(found);
    else {
      form.change('current', '');
      setConfirm(true);
    }
  };
  const save = () => void form.run(['current'], () => onSave(change, form.values.current));
  const cancel = (
    <button type="button" onClick={hooks.onCancel} disabled={form.busy}>
      취소
    </button>
  );
  // 서버가 입력 칸 문제로 거절하면 확인창을 닫고 그 칸의 오류를 보인다. 비밀번호 오류는 확인창 안에 남긴다.
  const fieldError = !!(form.errors.name || form.errors.email || form.errors.phone);
  return (
    <RecordFrame
      title="내 정보 수정"
      label="내 정보 수정"
      recordId={profile.id}
      actions={cancel}
      footer={
        <>
          {cancel}
          <div className="grow" />
          <button className="primary" type="submit" form="account-form" disabled={form.busy || !dirty} title={dirty ? undefined : '바뀐 내용이 없습니다.'}>
            저장
          </button>
        </>
      }
    >
      <form
        id="account-form"
        noValidate
        onSubmit={e => {
          e.preventDefault();
          review();
        }}
      >
        <RequiredNote text="이메일·휴대폰을 비우면 삭제됩니다. 사번·부서·권한 그룹은 관리자가 바꿉니다." />
        <FormSection title="기본 정보">
          <Fixed label="계정 ID" value={profile.id} />
          <AccountInput form={form} name="name" label="직원명" maxLength={80} />
          <Fixed label="사번" value={profile.employeeNo} />
          <Fixed label="부서" value={profile.organization} />
          <AccountInput form={form} name="email" label="이메일" type="email" maxLength={254} optional />
          <AccountInput form={form} name="phone" label="휴대폰" type="tel" maxLength={32} optional />
          <Fixed label="권한 그룹" value={profile.role} />
          <Fixed label="상태" value={profile.status} />
        </FormSection>
      </form>
      {form.message && (!confirm || fieldError) && <Feedback kind="error">{form.message}</Feedback>}
      {confirm && !fieldError && (
        <ConfirmDialog
          title="내 정보 저장"
          message="본인 확인을 위해 현재 비밀번호를 입력하세요."
          details={
            <div className="form-grid">
              <AccountInput form={form} name="current" label="현재 비밀번호" type="password" wide />
            </div>
          }
          confirmLabel="저장"
          confirmDisabled={!form.values.current}
          busy={form.busy}
          onCancel={() => {
            form.change('current', '');
            setConfirm(false);
          }}
          onConfirm={save}
        />
      )}
    </RecordFrame>
  );
}

/** 본인이 바꿀 수 없는 항목. 조회 화면과 같은 자리에 값만 보인다. */
const Fixed = ({label, value}: {label: string; value: string}) => (
  <label>
    {label}
    <input aria-label={label} disabled value={value} />
  </label>
);
