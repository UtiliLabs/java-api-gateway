import * as React from 'react';
import type {FieldErrors, PasswordChange} from '../../../shared/api/account-contract';

interface Props {
  /** 현재 비밀번호도 받는가. 일회용 설정 링크로 들어왔으면 받지 않는다. */
  askCurrent: boolean;
  busy: boolean;
  /** 서버가 칸마다 알려 준 거절 이유. */
  errors: FieldErrors;
  onSubmit: (change: PasswordChange) => void;
  onCancel: () => void;
}
type Field = keyof PasswordChange;
const empty: PasswordChange = {current: '', next: '', confirmation: ''};
const labels: Record<Field, string> = {current: '현재 비밀번호', next: '새 비밀번호', confirmation: '새 비밀번호 확인'};

/** 최초·만료 비밀번호 변경과 설정 링크의 새 비밀번호 입력. 규칙은 서버가 판정하고 거절한 이유를 그 칸 아래에 보인다. */
export function PasswordStep({askCurrent, busy, errors, onSubmit, onCancel}: Props) {
  const [values, setValues] = React.useState(empty);
  const shown: readonly Field[] = askCurrent ? ['current', 'next', 'confirmation'] : ['next', 'confirmation'];
  const mismatch = !!values.confirmation && values.next !== values.confirmation;
  return (
    <form
      onSubmit={e => {
        e.preventDefault();
        setValues(empty);
        onSubmit(values);
      }}
    >
      {shown.map((key, i) => {
        const error = key === 'confirmation' && mismatch ? '새 비밀번호와 확인이 일치하지 않습니다.' : errors[key];
        return (
          <label key={key}>
            {labels[key]}
            <input
              name={key}
              type="password"
              autoComplete={key === 'current' ? 'current-password' : 'new-password'}
              autoFocus={i === 0}
              required
              aria-invalid={!!error}
              aria-describedby={error ? 'login-error-' + key : undefined}
              value={values[key]}
              onChange={e => setValues({...values, [key]: e.target.value})}
            />
            {error && (
              <span className="field-error" id={'login-error-' + key}>
                {error}
              </span>
            )}
          </label>
        );
      })}
      <button className="primary login-button" disabled={busy || mismatch || shown.some(key => !values[key])} type="submit">
        {busy ? '처리 중…' : '비밀번호 저장'}
      </button>
      <div className="login-links">
        <button type="button" className="text-link" disabled={busy} onClick={onCancel}>
          {askCurrent ? '로그인 취소' : '로그인 화면으로'}
        </button>
      </div>
    </form>
  );
}
