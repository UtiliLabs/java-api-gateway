import {QRCode} from 'antd';
import type {MfaEnrollment} from '../../api/account-contract';

/**
 * 추가 인증 앱에 등록할 정보(로그인 최초 등록과 내 계정의 교체가 함께 쓴다). 발급한 화면에서만 보인다.
 * QR은 이 브라우저에서 그리며 외부 서비스에 보내지 않는다. 카메라를 쓸 수 없으면 등록 키를 앱에 직접 입력한다.
 */
export function MfaEnrollmentInfo({enrollment}: {enrollment: MfaEnrollment}) {
  return (
    <div className="mfa-enrollment">
      <QRCode type="svg" value={enrollment.uri} size={168} bordered={false} aria-label="추가 인증 등록용 QR" />
      <div>
        <p>인증 앱(Google Authenticator 등)에서 QR을 읽어 등록하세요.</p>
        <p className="muted">QR을 읽을 수 없으면 아래 키를 앱에 직접 입력합니다(시간 기준 · 6자리 · 30초).</p>
        <code className="mfa-secret">{enrollment.secret.replace(/(.{4})(?=.)/g, '$1 ')}</code>
      </div>
    </div>
  );
}
