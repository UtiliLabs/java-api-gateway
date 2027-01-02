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

/** 공통 메시지 목록을 읽는다. 프로그램이 쓰는 메시지와 운영자가 더한 메시지를 함께 보인다. */
public final class CommonMessageQuery {
    private static final String GROUP = "split_part(o.object_code, '.', 1)";
    private static final String USES = ConfigurationRows.uses("true");
    private static final ListSchema LIST = new ListSchema("id", "o.object_id",
            ListField.text("id", "o.object_code"),
            ListField.exact("group", GROUP),
            ListField.text("name", "h.document ->> 'name'"),
            ListField.text("text", "h.document ->> 'text'").unsorted(),
            ListField.flag("enabled", "CAST(h.document ->> 'enabled' AS boolean)"),
            ListField.flag("applied", "(" + ConfigurationRows.APPLIED + ")"),
            ListField.number("references", USES),
            ListField.external("createdBy"),
            ListField.time("createdAt", "o.created_at"),
            ListField.external("updatedBy"),
            ListField.time("updatedAt", ConfigurationRows.TOUCHED_AT));
    private static final String COLUMNS = "o.object_id, o.object_code, " + GROUP + " AS group_code, h.document, " + USES + " AS uses, "
            + ConfigurationRows.APPLIED + " AS applied, CASE WHEN " + ConfigurationRows.APPLIED
            + " THEN NULL ELSE a.document END AS operating, h.revision, o.created_at, o.created_by, o.updated_at, o.updated_by";
    private final JdbcClient db;
    private final AdministratorDirectory directory;
    private final String environment;

    /** 이 인스턴스가 속한 환경의 메시지만 읽는다. */
    public CommonMessageQuery(JdbcClient db, AdministratorDirectory directory, String environment) {
        this.db = db;
        this.directory = directory;
        this.environment = environment;
    }

    /** 조건에 맞는 메시지 한 페이지를 읽는다. */
    public PageResult<CatalogRow> list(Map<String, List<String>> request, ObjectActions scope) {
        return CatalogRow.named(filtered(request, scope).page(db, COLUMNS, ConfigurationRows.SOURCE, CommonMessageQuery::row), directory, scope);
    }

    /** 현재 페이지와 같은 조건으로 권한 범위 전체를 읽고 초과 시 부분 파일을 만들지 않는다. */
    public List<CatalogRow> export(Map<String, List<String>> request, ObjectActions scope, int limit) {
        var rows = filtered(request, scope).all(db, COLUMNS, ConfigurationRows.SOURCE, CommonMessageQuery::row, limit);
        return CatalogRow.named(new PageResult<>(rows, rows.size(), 1, limit), directory, scope).items();
    }

    private io.utililabs.jag.shared.ListQuery filtered(Map<String, List<String>> request, ObjectActions scope) {
        return scope.view().filterConfiguration(LIST.read(request)).bind("env", environment)
                .bind("kind", CatalogContributor.MESSAGES.kind().name()).and(ConfigurationRows.VISIBLE)
                .administrator("createdBy", "o.created_by", "o.created_at", directory)
                .administrator("updatedBy", "o.updated_by", "o.updated_at", directory);
    }

    private static CatalogRow row(ResultSet r, int n) throws SQLException {
        var message = message(r.getString("document"));
        var operating = r.getString("operating") == null ? null : message(r.getString("operating"));
        return new CatalogRow(r.getString("object_code"), r.getString("group_code"), null, message.name(), message.text(),
                message.enabled(), message.locked(), 0, message.variables(), r.getLong("uses"),
                operating == null ? null : new CatalogRow.Content(operating.name(), operating.text(), operating.enabled()),
                r.getBoolean("applied"), r.getLong("revision"), r.getObject("created_at", OffsetDateTime.class),
                r.getObject("created_by", UUID.class), null, r.getObject("updated_at", OffsetDateTime.class),
                r.getObject("updated_by", UUID.class), null, r.getObject("object_id", UUID.class), false, false);
    }

    private static MessageDocument message(String json) {
        return JsonMapper.shared().readValue(json, MessageDocument.class);
    }
}
