package io.utililabs.jag.admin.identity.account;

import io.utililabs.jag.admin.SetupLinkDelivery;
import io.utililabs.jag.admin.identity.PersonalMask;
import io.utililabs.jag.shared.SafeFailure;
import java.util.function.Supplier;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 최초 비밀번호 설정과 초기화가 공유하는 발급 정책이다. 메일 발송 실패를 직접 전달로 바꾸지 않는다.
 * 토큰은 커밋 전에는 트랜잭션 안에서만, 커밋 뒤에는 선택된 전달 경로에서만 사용한다.
 */
public final class AccountSetupLinks {
    private final JdbcClient db;
    private final Supplier<SetupLinkDelivery> mail;

    AccountSetupLinks(JdbcClient db, Supplier<SetupLinkDelivery> mail) {
        this.db = db;
        this.mail = mail;
    }

    /** 화면 안내와 발급 직전 검증 모두 동일한 설치 정책을 읽는다. 알 수 없는 상태에서는 발급을 중단한다. */
    public Policy policy() {
        return db.sql("""
                SELECT safe_value ->> 'setupLink', safe_value ->> 'mfa'
                  FROM system_setting WHERE setting_key = 'admin.authentication'
                   AND safe_value ->> 'setupLink' IN ('EMAIL', 'HANDOVER')
                   AND safe_value ->> 'mfa' IN ('REQUIRED', 'OPTIONAL')
                """).query((r, _) -> new Policy("HANDOVER".equals(r.getString(1)),
                        "OPTIONAL".equals(r.getString(2)))).optional()
                .orElseThrow(() -> SafeFailure.unavailable("ACCOUNT.POLICY_UNAVAILABLE", "설치 인증 정책을 확인하세요."));
    }

    /** 사용자에게 전달할 수 있는지 계정 변경 전에 판정한다. */
    boolean check() {
        boolean direct = policy().handover();
        if (!direct && !mail.get().available()) {
            throw SafeFailure.unavailable("ACCOUNT.DELIVERY",
                    "설정 링크를 보낼 수 없습니다. 관리 노드의 콘솔 주소와 메일 중계 설정을 확인하세요.");
        }
        return direct;
    }

    /** 커밋 후 호출한다. 응답을 잃어도 변경 이력에 토큰을 넣거나 발급을 반복하지 않는다. */
    Delivery deliver(String login, String email, String token, boolean handover) {
        if (token == null) return null;
        if (handover) return new Delivery(null, false, token);
        boolean accepted;
        try {
            accepted = mail.get().send(login, email, token);
        } catch (RuntimeException failure) {
            // 메일 예외에는 받는 주소나 본문이 있을 수 있으므로 그대로 전파하지 않는다.
            accepted = false;
        }
        return new Delivery(PersonalMask.email(email), accepted, null);
    }

    /** 직접 전달 여부와 추가 인증 선택 가능 여부다. 입력으로 받지 않는다. */
    public record Policy(boolean handover, boolean optionalMfa) {}

    /** 직접 전달 설치에서만 현재 응답에 단회용 값을 실어 보낸다. */
    public record Delivery(String to, boolean accepted, String token) {
        /** 주소와 일회용 값은 진단 출력에 남기지 않는다. */
        @Override
        public String toString() {
            return "Delivery[protected]";
        }
    }
}
