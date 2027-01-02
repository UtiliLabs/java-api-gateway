package io.utililabs.jag.logconfig.management;

import io.utililabs.jag.configuration.ConfigurationRows;
import io.utililabs.jag.logconfig.policy.LogPolicy.Kind;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 예외 목록과 양식은 정책·대상 조회 범위의 교집합이다. 대상별 추가 SQL 없이 페이지를 제한한다. */
public final class LogExceptionQuery {
    private static final String SOURCE=ConfigurationRows.SOURCE+"""
            LEFT JOIN node_instance n ON h.document->>'scope'='NODE' AND n.environment=o.environment
                AND n.node_name=h.document->>'target' AND n.state<>'EXCLUDED'
            LEFT JOIN config_object t ON t.environment=o.environment AND t.state<>'RETIRED'
                AND t.object_type=CASE h.document->>'scope' WHEN 'API' THEN 'TRADE' WHEN 'ADAPTER' THEN 'ADAPTER' END
                AND t.object_code=h.document->>'target'
            """;
    // 최신 편집본과 활성본을 구분한다. 버전 포인터만으로 모든 인스턴스의 ACK를 단정하지 않는다.
    private static final String STATE="CASE WHEN "+ConfigurationRows.APPLIED+" THEN 'APPROVED' "
            +"WHEN h.state='SUBMITTED' THEN 'REQUESTED' ELSE 'CANDIDATE' END";
    private static final String SCOPE="h.document->>'scope'";
    private static final String TARGET="COALESCE(h.document->>'target',o.environment)";
    private static final String LEVEL="h.document->>'level'";
    private static final String EFFECTIVE="CASE WHEN a.version_id IS NULL THEN NULL "
            +"WHEN a.document->>'enabled'='true' AND a.document->>'level'<>'INHERIT' THEN a.document->>'level' "
            +"WHEN a.document->>'scope'='NODE' THEN common.document->>'level' END";
    private static final String ORIGIN="CASE WHEN a.version_id IS NULL THEN NULL "
            +"WHEN a.document->>'enabled'='true' AND a.document->>'level'<>'INHERIT' THEN a.document->>'scope' "
            +"WHEN a.document->>'scope'='NODE' THEN 'ENV' END";
    private static final String MODE="COALESCE(h.document#>>'{database,mode}',common.document#>>'{database,mode}')";
    private static final String DAYS="COALESCE(h.document#>>'{override,retentionDays}',"
            +"h.document#>>'{database,retentionDays}',common.document#>>'{database,retentionDays}')";
    private static final String TIME="COALESCE(h.document#>>'{database,cleanupTime}',common.document#>>'{database,cleanupTime}')";
    private static final ListSchema FIELDS=new ListSchema("code","o.object_id",
            ListField.text("code","o.object_code"),ListField.exact("policyCode","o.object_code"),
            ListField.text("targetId",TARGET),ListField.exact("scope",SCOPE),ListField.exact("level",LEVEL),
            ListField.exact("effective",EFFECTIVE),ListField.exact("source",ORIGIN),
            ListField.exact("mode",MODE),ListField.number("days","CAST("+DAYS+" AS integer)"),
            ListField.text("cleanup",TIME),ListField.exact("state",STATE));
    private static final String JOIN=SOURCE+"""
            JOIN config_object env_policy ON env_policy.environment=o.environment AND env_policy.object_type='LOG'
                AND env_policy.object_code=:defaultCode
            JOIN config_version common ON common.version_id=env_policy.current_version_id
            """;
    private final JdbcClient db;

    /** 관리 DB의 현재 환경과 최신 후보만 조회한다. */
    public LogExceptionQuery(JdbcClient db) { this.db=db; }

    /** 적용 레벨이 노드마다 다를 수 있는 Adapter 상속은 단일 레벨로 추측하지 않는다. */
    public record Row(UUID objectId,String code,String scope,String target,String state,long revision,
                      String mode,Integer days,Integer history,String cleanup,String level,String effective,String source) {}

    /** 화면은 공통과 예외를 함께 표시한다. 엑셀은 같은 조건에서 예외만 선택한다. */
    public PageResult<Row> list(ManagementActor actor,Kind kind,Map<String,List<String>> params) {
        var query=filtered(actor,actor.scope("log-settings:view"),kind,params);
        return query.<Row>page(db,"o.object_id,o.object_code,"+SCOPE+","+TARGET+","+STATE+",h.revision,"+MODE+","
                +DAYS+",h.document#>>'{database,historyRetentionDays}',"+TIME+","+LEVEL+","+EFFECTIVE+","+ORIGIN,
                JOIN,(rs,_)->new Row(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3),rs.getString(4),
                        rs.getString(5),rs.getLong(6),rs.getString(7),rs.getObject(8)==null?null:rs.getInt(8),
                        rs.getObject(9)==null?null:rs.getInt(9),rs.getString(10),rs.getString(11),rs.getString(12),rs.getString(13)));
    }

    List<String> codes(ManagementActor actor,ObjectAccess scope,Kind kind,Map<String,List<String>> params,int limit) {
        var query=filtered(actor,scope,kind,params).and(SCOPE+"<>'ENV'");
        return query.<String>pageOrExport(db,"o.object_code",JOIN,(rs,_)->rs.getString(1),limit).items();
    }

    private static ListQuery filtered(ManagementActor actor,ObjectAccess scope,Kind kind,Map<String,List<String>> params) {
        var query=scope.filterConfiguration(FIELDS.read(params))
                .and("o.environment=:env AND o.state<>'RETIRED' AND o.object_type='LOG'","env",actor.environment())
                .and("h.document->>'kind'=:logKind","logKind",kind.name()).bind("defaultCode",kind.code())
                .and("(h.document->>'scope'='ENV' OR n.node_id IS NOT NULL OR t.object_id IS NOT NULL)");
        restrict(query,actor.scope("instances:view"),"NODE","n.node_id");
        restrict(query,actor.scope("adapters:view"),"ADAPTER","t.object_id");
        restrict(query,actor.scope("apis:view"),"API","t.object_id");
        return query;
    }

    //  대상 유형·열 이름은 위 세 가지 고정 SQL 조각이다. 권한 목록은 바인딩한다.
    private static void restrict(ListQuery query,ObjectAccess access,String kind,String column) {
        var other="h.document->>'scope'<>'"+kind+"'";
        if (access.exceptions().isEmpty()) {
            if (!access.all()) query.and(other);
            return;
        }
        var key="scope"+kind;
        query.and("("+other+" OR "+column+(access.all() ? " <> ALL(:" : " = ANY(:")+key+"))",
                key,access.exceptions().toArray(UUID[]::new));
    }
}
