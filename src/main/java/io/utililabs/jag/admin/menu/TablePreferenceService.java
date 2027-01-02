package io.utililabs.jag.admin.menu;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

import io.utililabs.jag.shared.InputDocument;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/**
 * 본인이 고른 표 모양(숨긴 열·페이지당 건수·기본 검색 항목)을 화면별로 보관한다. 검색 값이나 업무 자료는 받지 않는다.
 * 표시 선호라서 작업 이력에는 남기지 않는다.
 */
public final class TablePreferenceService {
    private static final Pattern SCREEN = Pattern.compile("[a-z][a-z0-9-]{0,63}(:[a-z0-9-]{1,32})?");
    private static final int SCHEMA = 1;
    private static final int MAX_SCREENS = 300;
    private final ManagementGuard guard;
    private final JdbcClient db;
    private final String environment;

    TablePreferenceService(ManagementGuard guard, JdbcClient db, String environment) {
        this.guard = guard;
        this.db = db;
        this.environment = environment;
    }

    /** 본인의 모든 화면 설정을 읽는다. 로그인 직후 한 번 불러 두면 화면을 옮길 때마다 조회하지 않아도 된다. */
    public Map<String, Object> read() {
        return guard.signedIn(actor -> {
            var saved = new LinkedHashMap<String, Object>();
            db.sql("""
                    SELECT screen_code, preference::text FROM admin_ui_preference
                     WHERE user_id = :user AND environment = :env AND schema_version = :schema ORDER BY screen_code
                    """).param("user", actor.userId()).param("env", environment).param("schema", SCHEMA)
                    .query((r, _) -> Map.entry(r.getString(1), JsonMapper.shared().readerFor(Object.class).readValue(r.getString(2))))
                    .list().forEach(entry -> saved.put(java.util.Objects.requireNonNull(entry).getKey(), entry.getValue()));
            return saved;
        });
    }

    /** 화면 하나의 설정을 통째로 바꾼다. 읽은 칸만 저장하므로 모르는 칸은 거절된다. */
    public void save(String screen, Map<String, Object> body) {
        if (!SCREEN.matcher(screen).matches()) {
            throw SafeFailure.missing();
        }
        var input = InputDocument.of(body);
        var value = new LinkedHashMap<String, Object>();
        value.put("v", input.number("v", 1, 99));
        var order=input.texts("order",128,160);
        if (order.stream().anyMatch(v->!ColumnLayout.valid(v))) input.reject("order","컬럼 설정을 확인하세요.");
        value.put("order",order);
        value.put("followColumns",input.flag("followColumns",false));
        value.put("hidden", input.texts("hidden", 128, 80));
        value.put("size", input.number("size", 0, 100));
        value.put("conditions", input.texts("conditions", 5, 80));
        input.finish();
        guard.change(null, actor -> {
            boolean full = db.sql("SELECT count(*) >= :max FROM admin_ui_preference"
                            + " WHERE user_id = :user AND environment = :env AND screen_code <> :screen")
                    .param("max", MAX_SCREENS).param("user", actor.userId()).param("env", environment)
                    .param("screen", screen).query(Boolean.class).single();
            if (full) {
                throw SafeFailure.rejected("PREFERENCE.LIMIT", "저장할 수 있는 화면 설정 수를 넘었습니다.");
            }
            return db.sql("""
                    INSERT INTO admin_ui_preference (user_id, environment, screen_code, preference, schema_version, updated_at)
                    VALUES (:user, :env, :screen, CAST(:value AS jsonb), :schema, CURRENT_TIMESTAMP)
                    ON CONFLICT (user_id, environment, screen_code)
                    DO UPDATE SET preference = EXCLUDED.preference, schema_version = EXCLUDED.schema_version,
                                  updated_at = EXCLUDED.updated_at
                    """).param("user", actor.userId()).param("env", environment).param("screen", screen)
                    .param("value", JsonMapper.shared().writeValueAsString(value)).param("schema", SCHEMA).update();
        });
    }
}
