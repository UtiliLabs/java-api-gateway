import * as React from 'react';
import {Feedback} from '../../../shared/ui/feedback/Feedback';
import {ReadDialog} from '../../../shared/ui/dialogs/ReadDialog';
import {AccountError, accountMessage, type AccountField, type FieldErrors} from '../model/account';

/** 내 계정의 입력 팝업들이 함께 쓰는 연결. 포트와 세션 처리는 페이지가 소유한다. */
export interface AccountFormHooks {
  /** 입력이 남았는지와 저장 중인지. 화면 이동을 막는 데 쓴다. */
  readonly onGuard: (dirty: boolean, saving: boolean) => void;
  readonly onCancel: () => void;
  /** 세션 종료·권한 없음·결과 미확인처럼 입력 화면에서 해결할 수 없는 오류를 페이지가 맡으면 참. */
  readonly onFailed: (error: unknown) => boolean;
}

/**
 * 변경 한 건의 입력 상태. 비밀번호와 코드는 제출하면 바로 지우고, 같은 변경을 두 번 보내지 않는다.
 */
export function useAccountForm<K extends AccountField>(names: readonly K[], {onGuard, onFailed}: AccountFormHooks, initial: Partial<Record<K, string>> = {}) {
  const [values, setValues] = React.useState(() => Object.fromEntries(names.map(name => [name, initial[name] ?? ''])) as Record<K, string>);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [message, setMessage] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const held = React.useRef({alive: true, locked: false});
  React.useEffect(() => {
    const own = held.current;
    own.alive = true;
    return () => void (own.alive = false);
  }, []);
  /** 오류를 칸에 표시하고 첫 오류 칸으로 옮긴다. */
  const reject = (found: FieldErrors, text = '입력 항목을 확인하세요.') => {
    const wrong = Object.keys(found);
    setErrors(found);
    setMessage(text);
    if (wrong.length) window.setTimeout(() => document.getElementById('account-' + wrong[0])?.focus());
  };
  /** 지정한 칸과 모든 오류를 지운다. */
  const clear = (keys: readonly K[]) => {
    setValues(now => ({...now, ...Object.fromEntries(keys.map(key => [key, '']))}));
    setErrors({});
    setMessage('');
  };
  const change = (key: K, value: string) => {
    onGuard(true, false);
    setValues(now => ({...now, [key]: value}));
    setErrors(now => ({...now, [key]: undefined}));
    setMessage('');
  };
  /** 한 번만 실행한다. 보호 입력은 보내는 즉시 지우고, 입력 문제로 거절되면 이유를 해당 칸에 보인다. */
  const run = async (secrets: readonly K[], work: () => Promise<void>) => {
    if (held.current.locked) return;
    held.current.locked = true;
    onGuard(true, true);
    setBusy(true);
    clear(secrets);
    try {
      await work();
    } catch (e) {
      if (!held.current.alive || onFailed(e)) return;
      onGuard(true, false);
      const found = e instanceof AccountError ? e.fields : {};
      reject(found, Object.keys(found).length ? undefined : accountMessage(e));
    } finally {
      held.current.locked = false;
      if (held.current.alive) setBusy(false);
    }
  };
  return {values, errors, message, busy, change, reject, run};
}
export type AccountFormState<K extends AccountField> = ReturnType<typeof useAccountForm<K>>;

/** 입력 칸 하나. 이름과 오류 연결이 모든 변경 화면에서 같다. */
export function AccountInput<K extends AccountField>({form, name, label, type = 'text', maxLength, autoFocus, wide, warning, optional}: {
  form: AccountFormState<K>;
  name: K;
  label: string;
  type?: 'text' | 'password' | 'email' | 'tel';
  maxLength?: number;
  autoFocus?: boolean;
  /** 한 줄 전체를 쓰는 칸. */
  wide?: boolean;
  /** 제출하기 전에 알려 주는 입력 문제(두 비밀번호가 다름 등). */
  warning?: string;
  /** 비워 둘 수 있는 칸. */
  optional?: boolean;
}) {
  const error = form.errors[name];
  const complete = name === 'current' ? 'current-password' : name === 'next' || name === 'confirmation' ? 'new-password' : name === 'code' ? 'one-time-code' : 'off';
  return (
    <label htmlFor={'account-' + name} className={wide ? 'wide' : undefined}>
      {label}
      <input
        id={'account-' + name}
        name={'account-' + name}
        type={type}
        autoComplete={complete}
        autoFocus={autoFocus}
        required={!optional}
        maxLength={maxLength}
        disabled={form.busy}
        aria-invalid={!!error || !!warning}
        aria-describedby={error || warning ? 'error-' + name : undefined}
        value={form.values[name]}
        onChange={e => form.change(name, e.target.value)}
      />
      {(error || warning) && (
        <span className="field-error" id={'error-' + name}>
          {error || warning}
        </span>
      )}
    </label>
  );
}

/** 입력 팝업의 공통 틀: 제목, 입력, 오류, [취소]와 실행 버튼. */
export function AccountFormFrame<K extends AccountField>({title, submit, form, onSubmit, onCancel, children}: {
  title: string;
  /** 지금 단계의 실행 버튼 이름. */
  submit: string;
  form: AccountFormState<K>;
  onSubmit: () => void;
  onCancel: () => void;
  children: React.ReactNode;
}) {
  return (
    <ReadDialog
      title={title}
      form
      busy={form.busy}
      onClose={onCancel}
      footerEnd={
        <button className="primary" type="submit" form="account-form" disabled={form.busy}>
          {form.busy ? '처리 중…' : submit}
        </button>
      }
    >
      <form
        id="account-form"
        noValidate
        onSubmit={e => {
          e.preventDefault();
          if (!form.busy) onSubmit();
        }}
      >
        {children}
      </form>
      {form.message && <Feedback kind="error">{form.message}</Feedback>}
    </ReadDialog>
  );
}
