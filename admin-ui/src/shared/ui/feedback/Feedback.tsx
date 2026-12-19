import * as React from 'react';

/** 오류와 성공 메시지의 시각 표현 및 스크린리더 공지를 동일하게 관리한다. */
export function Feedback({kind, children}: {kind: 'error' | 'success' | 'warning'; children: React.ReactNode}) {
  return (
    <div
      className={kind === 'error' ? 'error' : kind === 'warning' ? 'notice warning-notice' : 'success-notice'}
      role={kind === 'error' ? 'alert' : 'status'}
    >
      {children}
    </div>
  );
}
