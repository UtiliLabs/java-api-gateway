package io.utililabs.jag.configuration.catalog;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.shared.AdministratorDirectory;
import io.utililabs.jag.shared.ListField;
import io.utililabs.jag.shared.ListSchema;
import io.utililabs.jag.shared.PageResult;
import io.utililabs.jag.shared.ObjectActions;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/** 공통 코드 목록을 코드 단위로 읽는다. 저장과 버전은 그룹 단위이므로 같은 그룹의 행은 변경 번호와 수정자가 같다. */
public final class CommonCodeQuery {
    private static final String CODE = "c.entry ->> 'code'";
    private static final String SOURCE = ConfigurationRows.SOURCE
            + " CROSS JOIN LATERAL jsonb_array_elements(h.document -> 'codes') WITH ORDINALITY AS c(entry, position)";
    private static final String USES = ConfigurationRows.uses("r.detail_key = " + CODE);
    private static final ListSchema LIST = new ListSchema("group", "(o.object_code, c.position)",
            ListField.text("id", "o.object_code || '.' || (" + CODE + ")"),
            ListField.exact("group", "o.object_code"),
            ListField.text("name", "c.entry ->> 'name'"),
            ListField.text("text", "c.entry ->> 'description'").unsorted(),
            ListField.flag("enabled", "CAST(c.entry ->> 'enabled' AS boolean)"),
            ListField.flag("applied", "(" + ConfigurationRows.APPLIED + ")"),
            ListField.number("references", USES),
            ListField.external("createdBy"),
            ListField.time("createdAt", "o.created_at"),
            ListField.external("updatedBy"),
            ListField.time("updatedAt", ConfigurationRows.TOUCHED_AT));
    private static final String COLUMNS = "o.object_id, o.object_code, h.document ->> 'name' AS group_name, c.entry, c.position,"
            + " CAST(h.document ->> 'locked' AS boolean) AS locked, " + USES + " AS uses, "
            + ConfigurationRows.APPLIED + " AS applied, CASE WHEN " + ConfigurationRows.APPLIED + " THEN NULL ELSE"
            + " (SELECT entry FROM jsonb_array_elements(a.document -> 'codes') AS e(entry) WHERE e.entry ->> 'code' = " + CODE + ")"
            + " END AS operating, h.revision, o.created_at, o.created_by, o.updated_at, o.updated_by";
    private final JdbcClient db;
    private final AdministratorDirectory directory;
    private final String environment;

    /** 이 인스턴스가 속한 환경의 코드만 읽는다. */
    public CommonCodeQuery(JdbcClient db, AdministratorDirectory directory, String environment) {
        this.db = db;
        this.directory = directory;
        this.environment = environment;
    }

    /** 조건에 맞는 코드 한 페이지를 읽는다. 아직 적용하지 못한 변경이 있으면 그 내용을 보이고 운영 중인 값을 함께 준다. */
    public PageResult<CatalogRow> list(Map<String, List<String>> request, ObjectActions scope) {
        return CatalogRow.named(filtered(request, scope).page(db, COLUMNS, SOURCE, CommonCodeQuery::row), directory, scope);
    }

    /** 현재 페이지와 같은 조건으로 권한 범위 전체를 읽고 초과 시 부분 파일을 만들지 않는다. */
    public List<CatalogRow> export(Map<String, List<String>> request, ObjectActions scope, int limit) {
        var rows = filtered(request, scope).all(db, COLUMNS, SOURCE, CommonCodeQuery::row, limit);
        return CatalogRow.named(new PageResult<>(rows, rows.size(), 1, limit), directory, scope).items();
    }

    private io.utililabs.jag.shared.ListQuery filtered(Map<String, List<String>> request, ObjectActions scope) {
        return scope.view().filterConfiguration(LIST.read(request)).bind("env", environment)
                .bind("kind", CatalogContributor.CODES.kind().name()).and(ConfigurationRows.VISIBLE)
                .administrator("createdBy", "o.created_by", "o.created_at", directory)
                .administrator("updatedBy", "o.updated_by", "o.updated_at", directory);
    }

    private static CatalogRow row(ResultSet r, int n) throws SQLException {
        var entry = entry(r.getString("entry"));
        var operating = r.getString("operating") == null ? null : entry(r.getString("operating"));
        return new CatalogRow(r.getString("object_code") + "." + entry.code(), r.getString("object_code"),
                r.getString("group_name"), entry.name(), entry.description(), entry.enabled(), r.getBoolean("locked"),
                r.getInt("position"), List.of(), r.getLong("uses"),
                operating == null ? null : new CatalogRow.Content(operating.name(), operating.description(), operating.enabled()),
                r.getBoolean("applied"), r.getLong("revision"), r.getObject("created_at", OffsetDateTime.class),
                r.getObject("created_by", UUID.class), null, r.getObject("updated_at", OffsetDateTime.class),
                r.getObject("updated_by", UUID.class), null, r.getObject("object_id", UUID.class), false, false);
    }

    private static CodeGroupDocument.Entry entry(String json) {
        return JsonMapper.shared().readValue(json, CodeGroupDocument.Entry.class);
    }
}
