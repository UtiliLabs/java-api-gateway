import * as React from 'react';

interface Props {
  id: string;
  /** 검토 화면의 입력 편의값. 실제 포트는 주지 않는다. */
  prefill?: string;
  busy: boolean;
  onId: (id: string) => void;
  onSubmit: (password: string) => void;
}

/** 아이디·비밀번호 확인 단계. 비밀번호는 이 칸에만 두고 제출하면 지운다. */
export function CredentialStep({id, prefill = '', busy, onId, onSubmit}: Props) {
  const [password, setPassword] = React.useState(prefill);
  return (
    <form
      onSubmit={e => {
        e.preventDefault();
        setPassword('');
        onSubmit(password);
      }}
    >
      <label>
        아이디
        <input name="username" autoComplete="username" required value={id} onChange={e => onId(e.target.value)} placeholder="아이디 입력" />
      </label>
      <label>
        비밀번호
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder="비밀번호 입력"
        />
      </label>
      <button className="primary login-button" disabled={busy || !id.trim() || !password} type="submit">
        {busy ? '확인 중…' : '로그인'}
      </button>
      <p className="login-help">계정이 잠겼거나 비밀번호를 잊었다면 시스템 관리자에게 초기화를 요청하세요.</p>
    </form>
  );
}
