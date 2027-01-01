import * as React from 'react';

/**
 * 새로 발급한 복구 코드(로그인 최초 등록과 내 계정의 교체가 함께 쓴다). 다시 조회할 수 없으므로 보관했다고 확인해야 다음으로 간다.
 * 코드는 이 화면에만 두고 브라우저 저장소나 로그에 남기지 않는다.
 */
export function RecoveryCodeList({codes, children}: {codes: readonly string[]; children: (kept: boolean) => React.ReactNode}) {
  const [kept, setKept] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const save = () => {
    const url = URL.createObjectURL(new Blob([codes.join('\r\n') + '\r\n'], {type: 'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'JAG-복구코드.txt';
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="recovery-codes">
      <ol aria-label="복구 코드">
        {codes.map(code => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ol>
      <div className="action-buttons">
        <button type="button" onClick={() => void navigator.clipboard?.writeText(codes.join('\n')).then(() => setCopied(true), () => undefined)}>
          {copied ? '복사했습니다' : '복사'}
        </button>
        <button type="button" onClick={save}>
          파일로 저장
        </button>
      </div>
      <label className="check-line">
        <input type="checkbox" checked={kept} onChange={e => setKept(e.target.checked)} />
        복구 코드를 안전한 곳에 보관했습니다.
      </label>
      {children(kept)}
    </div>
  );
}
