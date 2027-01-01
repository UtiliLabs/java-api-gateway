import * as React from 'react';
import type {MfaEnrollment} from '../../../shared/api/account-contract';
import {MfaEnrollmentInfo} from '../../../shared/ui/forms/MfaEnrollmentInfo';

interface Props {
  /** 있으면 최초 등록이다. 등록할 정보를 보이고 새 기기의 코드만 받는다. */
  enrollment?: MfaEnrollment;
  busy: boolean;
  onSubmit: (code: string, recovery: boolean) => void;
  onCancel: () => void;
}

/** 추가 인증 단계. 인증 앱 코드와 복구 코드 중 하나로 확인한다. 등록할 때는 새 기기의 코드만 쓴다. */
export function MfaStep({enrollment, busy, onSubmit, onCancel}: Props) {
  const [code, setCode] = React.useState('');
  const [recovery, setRecovery] = React.useState(false);
  const ready = recovery ? !!code.trim() : /^\d{6}$/.test(code);
  return (
    <form
      onSubmit={e => {
        e.preventDefault();
        setCode('');
        onSubmit(code.trim(), recovery);
      }}
    >
      {enrollment && <MfaEnrollmentInfo enrollment={enrollment} />}
      <label>
        {recovery ? '복구 코드' : '인증 코드'}
        <input
          name="one-time-code"
          autoComplete="one-time-code"
          autoFocus
          required
          inputMode={recovery ? 'text' : 'numeric'}
          maxLength={recovery ? 64 : 6}
          value={code}
          onChange={e => setCode(recovery ? e.target.value : e.target.value.replace(/\D/g, ''))}
          placeholder={recovery ? '보관한 복구 코드 한 개' : '6자리 숫자'}
        />
      </label>
      <button className="primary login-button" disabled={busy || !ready} type="submit">
        {busy ? '확인 중…' : enrollment ? '등록하고 로그인' : '확인'}
      </button>
      <div className="login-links">
        {!enrollment && (
          <button
            type="button"
            className="text-link"
            disabled={busy}
            onClick={() => {
              setCode('');
              setRecovery(!recovery);
            }}
          >
            {recovery ? '인증 앱 코드로 확인' : '복구 코드로 확인'}
          </button>
        )}
        <button type="button" className="text-link" disabled={busy} onClick={onCancel}>
          로그인 취소
        </button>
      </div>
    </form>
  );
}
