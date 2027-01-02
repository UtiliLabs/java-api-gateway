package io.utililabs.jag.operations.control;

import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.configuration.ConfigurationSnapshot;
import io.utililabs.jag.configuration.DraftWorkbook.Original;
import io.utililabs.jag.operations.control.ControlTargets.Kind;
import io.utililabs.jag.operations.control.ControlTargets.Reference;
import io.utililabs.jag.shared.*;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 대상 권한을 묶음별 집계 전에 적용한다. 원본 전체는 한 쿼리로 읽어 다른 예약과 섞이지 않게 한다. */
final class MaintenanceDraftQuery {
    private static final ListSchema FILTERS=new ListSchema("-start","g.control_group_id",
            ListField.text("id","CAST(g.control_group_id AS text)"),ListField.text("target","g.targets"),
            ListField.exact("type","CAST('MAINTENANCE' AS text)"),ListField.exact("state","CAST('DRAFT' AS text)"),
            ListField.time("start","g.start_at"),ListField.time("end","g.end_at"));
    private static final String GROUPS="""
            (SELECT o.control_group_id,o.start_at,o.end_at,
                    string_agg(concat_ws(' ',c.object_code,o.channel_key,o.endpoint_id),' ' ORDER BY o.override_id) targets
               FROM operational_override o
               LEFT JOIN config_object c ON c.environment=o.environment AND c.object_id=o.target_id
              WHERE o.environment=:env AND o.state='DRAFT' AND o.mode='PLANNED' AND o.approval_id IS NULL
              GROUP BY o.control_group_id,o.start_at,o.end_at
             HAVING bool_and(CASE WHEN o.target_kind='ALL' THEN :global
                         WHEN o.target_kind='API' THEN :apis <> (o.target_id=ANY(:apiIds))
                         ELSE :adapters <> (o.target_id=ANY(:adapterIds)) END)) g
            """;
    private final JdbcClient db;

    MaintenanceDraftQuery(JdbcClient db) { this.db=db; }

    List<Original<MaintenanceDraft>> select(ManagementActor actor,ConfigurationSnapshot base,
            Map<String,List<String>> filters,int limit) {
        var scope=ObjectActions.download(actor,"service-controls",true,false).view();
        var apis=scope.intersect(actor.scope("apis:view"));
        var adapters=scope.intersect(actor.scope("adapters:view"));
        var ids=FILTERS.read(filters).bind("env",actor.environment()).bind("global",scope.allows(null))
                .bind("apis",apis.all()).bind("apiIds",apis.exceptions().toArray(UUID[]::new))
                .bind("adapters",adapters.all()).bind("adapterIds",adapters.exceptions().toArray(UUID[]::new))
                .all(db,"g.control_group_id",GROUPS,(rs,_)->JdbcRows.required(rs,1,UUID.class).toString(),limit);
        var docs=load(actor,base,ids,false,"service-controls:export");
        if (ids.size()!=docs.size()) throw SafeFailure.conflict();
        return ids.stream().<Original<MaintenanceDraft>>map(id->docs.get(id)).toList();
    }

    private record Entry(UUID group,UUID version,long revision,Kind kind,Reference reference,
                         OffsetDateTime start,OffsetDateTime end,String zone,String reason,ControlResponse response) {}

    Map<String,Original<MaintenanceDraft>> load(ManagementActor actor,ConfigurationSnapshot base,
            List<String> ids,boolean lock,String permission) {
        if (ids.isEmpty()) return Map.of();
        var keys=new ArrayList<UUID>();
        for (var id:ids) {
            try {
                var key=UUID.fromString(id);
                if (key.toString().equals(id)) keys.add(key);
            } catch (IllegalArgumentException invalid) {
                // 잘못된 ID는 미조회와 마찬가지로 원본 행의 기준 번호 오류로 표시한다.
            }
        }
        if (keys.isEmpty()) return Map.of();
        var codes=base.part(CodeBook.class);
        int maxRows=Integer.parseInt(codes.name("EXCEL_POLICY","UPLOAD_ROWS"));
        // 여러 대형 편집 자료를 한 파일로 합칠 때도 JDBC가 업로드 행 상한을 넘겨 읽지 않는다.
        var rows=db.sql("""
                SELECT control_group_id,override_id,revision,target_kind,target_id,channel_key,endpoint_id,
                       start_at,end_at,timezone,reason,response_mode,response_status,content_type,charset,response_body
                FROM operational_override WHERE environment=:env AND control_group_id=ANY(:ids)
                  AND mode='PLANNED' AND state='DRAFT' AND approval_id IS NULL ORDER BY control_group_id,override_id
                LIMIT :cap
                """+(lock?" FOR UPDATE":"")).param("env",actor.environment()).param("ids",keys.toArray(UUID[]::new))
                .param("cap",maxRows+1)
                .query((rs,_)->{
                    var kind=Kind.valueOf(JdbcRows.required(rs,4,String.class));
                    var ref=kind==Kind.ALL?null:new Reference(JdbcRows.required(rs,5,UUID.class),
                            rs.getString(6),JdbcRows.value(rs,7,UUID.class));
                    var response=new ControlResponse(ControlResponse.Mode.valueOf(JdbcRows.required(rs,12,String.class)),
                            JdbcRows.value(rs,13,Integer.class),rs.getString(14),rs.getString(15),rs.getString(16));
                    return new Entry(JdbcRows.required(rs,1,UUID.class),JdbcRows.required(rs,2,UUID.class),
                            rs.getLong(3),kind,ref,JdbcRows.required(rs,8,OffsetDateTime.class),
                            JdbcRows.required(rs,9,OffsetDateTime.class),JdbcRows.required(rs,10,String.class),
                            JdbcRows.required(rs,11,String.class),response);
                }).list();
        if (rows.size()>maxRows) throw SafeFailure.invalid("file","점검 대상이 많습니다. 검색 범위를 좁혀 주세요.");
        var groups=new LinkedHashMap<UUID,List<Entry>>();
        for (var row:rows) groups.computeIfAbsent(row.group(),_->new ArrayList<>()).add(row);
        var result=new HashMap<String,Original<MaintenanceDraft>>();
        var scope=actor.scope("service-controls:view").intersect(actor.scope("service-controls:edit"))
                .intersect(actor.scope(permission));
        for (var entries:groups.values()) {
            var first=entries.getFirst();
            var refs=new ArrayList<Reference>();
            for (var entry:entries) {
                if (entry.kind()!=first.kind() || entry.revision()!=first.revision()) throw SafeFailure.conflict();
                if (entry.reference()!=null) refs.add(entry.reference());
            }
            var selection=new ControlTargets(first.kind(),refs);
            new ControlTargetCatalog(base,actor).inspect(selection,scope);
            var zone=codes.codes("TIME_ZONE").stream().filter(key->first.zone().equals(codes.name("TIME_ZONE",key)))
                    .sorted().findFirst().orElseThrow(SafeFailure::conflict);
            var location=ZoneId.of(first.zone());
            var draft=new MaintenanceDraft(selection,first.start().atZoneSameInstant(location).toLocalDateTime(),
                    first.end().atZoneSameInstant(location).toLocalDateTime(),zone,first.reason(),first.response());
            var id=first.group().toString();
            result.put(id,new Original<MaintenanceDraft>(id,first.version(),first.revision(),draft));
        }
        return result;
    }
}
