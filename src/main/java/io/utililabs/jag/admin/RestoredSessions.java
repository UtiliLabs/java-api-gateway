package io.utililabs.jag.admin;

import static java.util.Objects.requireNonNull;
import javax.sql.DataSource;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 백업에서 복원한 DB에 되살아난 로그인과 재설정 링크를 무효로 만든다. 백업 뒤에 종료하거나 회수한 세션도 과거 상태로
 * 돌아오기 때문이다. 설치 명령의 복구 트랜잭션 안에서만 부른다.
 */
public final class RestoredSessions {
    private final JdbcClient db;

    /** 복구 트랜잭션과 같은 연결 원천을 받는다. */
    public RestoredSessions(DataSource installation) {
        db = JdbcClient.create(requireNonNull(installation));
    }

    /** 모든 세션과 쓰지 않은 링크를 끝낸다. 관리자는 다시 로그인한다. */
    public void revoke() {
        db.sql("UPDATE admin_session SET revoked_at = clock_timestamp() WHERE revoked_at IS NULL").update();
    }
}
