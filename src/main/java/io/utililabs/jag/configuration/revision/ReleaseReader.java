package io.utililabs.jag.configuration.revision;

import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.configuration.ConfigurationHead;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import io.utililabs.jag.configuration.ConfigurationDocument;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationProblem;
import io.utililabs.jag.configuration.ConfigurationRejected;
import io.utililabs.jag.configuration.ConfigurationType;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.core.JacksonException;

/**
 * 구성의 항목을 메모리로 읽는다. 이미 가진 버전은 다시 읽지 않는다. 내용이나 목록이 저장할 때의 요약값과 다르면 적용하지 않는다.
 */
public final class ReleaseReader {
    private static final int CHUNK = 500;
    private final JdbcClient db;
    private final DocumentCodec codec;

    /** 업무 저장과 같은 데이터 원천과 등록된 설정 종류를 받는다. */
    public ReleaseReader(JdbcClient db, DocumentCodec codec) {
        this.db = db;
        this.codec = codec;
    }

    /** 구성 전체를 읽는다. known은 지금 쓰는 구성의 항목이며 같은 버전이면 그 객체를 그대로 쓴다. */
    public Map<UUID, ConfigurationItem<?>> items(UUID release, Map<UUID, ConfigurationItem<?>> known) {
        var items = new HashMap<UUID, ConfigurationItem<?>>();
        var missing = new ArrayList<UUID>();
        db.sql("SELECT object_id, to_version_id FROM config_reference WHERE snapshot_id = :id").param("id", release)
                .query(row -> {
                    var object = JdbcRows.required(row, "object_id", UUID.class);
                    var version = JdbcRows.required(row, "to_version_id", UUID.class);
                    var item = known.get(object);
                    if (item != null && item.version().equals(version)) {
                        items.put(object, item);
                    } else {
                        missing.add(version);
                    }
                });
        var problems = new ArrayList<ConfigurationProblem>();
        for (int from = 0; from < missing.size(); from += CHUNK) {
            read(missing.subList(from, Math.min(missing.size(), from + CHUNK)), items, problems);
        }
        if (!problems.isEmpty()) {
            throw new ConfigurationRejected(problems);
        }
        String expected = db.sql("SELECT encode(manifest_hash, 'hex') FROM release_snapshot WHERE snapshot_id = :id")
                .param("id", release).query(String.class).single();
        if (!expected.equals(digest(items.values()))) {
            throw new ConfigurationRejected(List.<ConfigurationProblem>of(new ConfigurationProblem(null, release.toString(),
                    "저장된 구성의 요약값이 다릅니다.")));
        }
        return items;
    }

    /** 설정 하나의 가장 최근 내용이다. 아직 적용하지 않은 변경도 돌려준다. 폐기한 설정은 나오지 않는다. */
    public <T extends ConfigurationDocument> Optional<ConfigurationItem<T>> latest(String environment, ConfigurationType<T> type,
                                                                                  String code) {
        return JdbcRows.optional(db.sql("""
                SELECT o.object_id, o.object_code, v.version_id, v.revision, v.schema_version, CAST(v.document AS text) AS document,
                       v.secret_cipher, encode(v.digest, 'hex') AS digest
                  FROM config_object o JOIN LATERAL (
                """ + ConfigurationRows.LATEST + """
                  ) v ON true
                 WHERE o.environment = :env AND o.object_type = :kind AND o.object_code = :code AND o.state <> 'RETIRED'
                """).param("env", environment).param("kind", type.kind().name()).param("code", code)
                .<ConfigurationItem<T>>query((row, _) -> item(type, row)));
    }

    /** 부모가 가진 하위 설정의 최신 버전과 반려·회수 여부를 같은 조회 시점에 한 번에 읽는다. */
    public <T extends ConfigurationDocument> List<ConfigurationHead<T>> heads(
            String environment,ConfigurationType<T> type,Collection<String> codes) {
        if (codes.isEmpty()) return List.of();
        return db.sql("""
                SELECT o.object_id,o.object_code,v.version_id,v.revision,v.schema_version,v.state,
                       CAST(v.document AS text) AS document,v.secret_cipher,encode(v.digest,'hex') AS digest
                  FROM config_object o JOIN LATERAL (
                """ + ConfigurationRows.LATEST + """
                  ) v ON true
                 WHERE o.environment=:env AND o.object_type=:kind AND o.state<>'RETIRED' AND o.object_code IN (:codes)
                """).param("env",environment).param("kind",type.kind().name()).param("codes",codes)
                .<ConfigurationHead<T>>query((row,_)->{
                    var state=VersionState.valueOf(row.getString("state"));
                    return new ConfigurationHead<>(item(type,row),state==VersionState.REJECTED || state==VersionState.WITHDRAWN);
                }).list();
    }

    /** 구성의 요약값이다. 구성을 만들 때 DB가 계산한 식과 같다. */
    public static String digest(Collection<ConfigurationItem<?>> items) {
        try {
            var hash = MessageDigest.getInstance("SHA-256");
            items.stream().sorted(Comparator.comparing(item -> item.id().toString())).forEach(item -> {
                hash.update(item.id().toString().getBytes(StandardCharsets.UTF_8));
                hash.update(item.digest().getBytes(StandardCharsets.UTF_8));
            });
            return HexFormat.of().formatHex(hash.digest());
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private void read(List<UUID> versions, Map<UUID, ConfigurationItem<?>> items, List<ConfigurationProblem> problems) {
        db.sql("""
                SELECT o.object_id, o.object_type, o.object_code, v.version_id, v.revision, v.schema_version,
                       CAST(v.document AS text) AS document, v.secret_cipher, encode(v.digest, 'hex') AS digest,
                       v.digest = sha256(convert_to(concat_ws(':', o.object_type, v.schema_version,
                           CAST(v.document AS text)), 'UTF8') || COALESCE(v.secret_cipher, '')) AS intact
                  FROM config_version v JOIN config_object o ON o.object_id = v.object_id
                 WHERE v.version_id = ANY(CAST(:versions AS uuid[]))
                """).param("versions", versions.stream().map(value -> value.toString()).toArray(String[]::new))
                .query(row -> {
                    String code = row.getString("object_code");
                    ConfigurationKind kind = kind(row.getString("object_type"));
                    var type = kind == null ? null : codec.type(kind).orElse(null);
                    if (type == null) {
                        problems.add(new ConfigurationProblem(kind, code, "이 프로그램이 모르는 설정 종류입니다."));
                    } else if (!row.getBoolean("intact")) {
                        problems.add(new ConfigurationProblem(kind, code, "저장된 내용의 요약값이 다릅니다."));
                    } else {
                        try {
                            var item = item(type, row);
                            items.put(item.id(), item);
                        } catch (JacksonException | IllegalArgumentException unreadable) {
                            // 원문에 민감한 값이 있을 수 있어 해석 오류의 내용은 남기지 않는다.
                            problems.add(new ConfigurationProblem(kind, code, "저장된 내용을 읽을 수 없습니다."));
                        }
                    }
                });
    }

    private <T extends ConfigurationDocument> ConfigurationItem<T> item(ConfigurationType<T> type, ResultSet row)
            throws SQLException {
        return new ConfigurationItem<>(row.getObject("object_id", UUID.class), row.getObject("version_id", UUID.class),
                row.getLong("revision"), type, row.getString("object_code"),
                codec.read(type, row.getInt("schema_version"), row.getString("document")), row.getBytes("secret_cipher"),
                row.getString("digest"));
    }

    private static ConfigurationKind kind(String name) {
        try {
            return ConfigurationKind.valueOf(name);
        } catch (IllegalArgumentException unknown) {
            return null;
        }
    }
}
