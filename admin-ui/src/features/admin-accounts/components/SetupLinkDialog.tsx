import * as React from 'react';
import {ReadDialog} from '../../../shared/ui/dialogs/ReadDialog';

/** 직접 전달 설치의 발급 응답만 표시한다. 링크는 현재 관리 경로에 붙이고 검색 문자열·기존 주소 조각은 버린다. */
export function SetupLinkDialog({login, token, onClose}: {login: string; token: string; onClose: () => void}) {
  const [notice, setNotice] = React.useState('');
  const link = location.origin + location.pathname + '#setup=' + encodeURIComponent(token);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setNotice('복사했습니다. 전달 후 클립보드에서도 지워 주세요.');
    } catch {
      setNotice('복사 권한이 없습니다. 링크를 선택해 직접 복사하세요.');
    }
  };
  return (
    <ReadDialog title="비밀번호 설정 링크" onClose={onClose}
      footerEnd={<button type="button" className="primary" onClick={() => void copy()}>링크 복사</button>}>
      <p><strong>{login}</strong> 계정의 본인을 확인한 뒤 승인된 별도 경로로 전달하세요.</p>
      <label className="wide">일회용 링크
        <textarea readOnly rows={4} value={link} onFocus={e => e.currentTarget.select()} />
      </label>
      <p>발급 후 30분 안에 한 번만 사용할 수 있습니다. 닫으면 다시 볼 수 없습니다.</p>
      <p role="status">{notice}</p>
    </ReadDialog>
  );
}
