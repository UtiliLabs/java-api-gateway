package io.utililabs.jag.admin.identity;

import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import io.utililabs.jag.keymaterial.PersonalDataProtection;
import io.utililabs.jag.keymaterial.PersonalDataProtection.Field;
import io.utililabs.jag.shared.AdministratorDirectory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 이력과 수정자 칸에 보일 관리자 이름을 한꺼번에 읽는다. 삭제한 계정도 행이 남아 있으므로 당시 이름으로 표시한다.
 * 이름을 열 수 없는 계정은 로그인 ID만 보여 주어 한 사람의 자료 문제로 목록 전체가 막히지 않게 한다.
 */
final class AdminDirectoryQuery implements AdministratorDirectory {
    private static final Logger LOG = LoggerFactory.getLogger(AdminDirectoryQuery.class);
    /** 화면에 보이는 '이름 (로그인 ID)'를 그대로 붙여 넣어도 찾을 수 있게 한다. */
    private static final Pattern LABEL = Pattern.compile(".*\\(([a-z][a-z0-9._-]{2,31})\\)");
    private final JdbcClient db;
    private final PersonalDataProtection personal;

    AdminDirectoryQuery(JdbcClient db, PersonalDataProtection personal) {
        this.db = db;
        this.personal = personal;
    }

    @Override
    public Map<UUID, String> labels(Collection<UUID> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        var labels = new HashMap<UUID, String>();
        db.sql("SELECT user_id, login_id, employee_name_enc FROM admin_user WHERE user_id = ANY(CAST(:ids AS uuid[]))")
                .param("ids", ids.stream().map(value -> value.toString()).toArray(String[]::new))
                .query((r, _) -> labels.put(r.getObject(1, UUID.class),
                        label(r.getObject(1, UUID.class), r.getString(2), r.getBytes(3)))).list();
        return labels;
    }

    private String label(UUID user, String login, byte[] stored) {
        try {
            String name = personal.open(Field.NAME, user, stored);
            return name == null ? login : name + " (" + login + ")";
        } catch (IllegalStateException unreadable) {
            LOG.warn("관리자 이름을 열 수 없어 로그인 ID로 표시합니다. 계정 {}", login);
            return login;
        }
    }

    @Override
    public Set<UUID> matching(String text) {
        var label = LABEL.matcher(text);
        String login = label.matches() ? label.group(1) : text;
        return db.sql("""
                SELECT user_id FROM admin_user
                 WHERE login_id = :login OR employee_name_bidx = ANY(:names) LIMIT 100
                """).param("login", login).param("names", personal.candidates(Field.NAME, text))
                .query(UUID.class).set();
    }
}
