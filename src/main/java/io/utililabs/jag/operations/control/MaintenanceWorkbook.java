package io.utililabs.jag.operations.control;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.shared.TimeOrderedId;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/** 점검 편집 자료 전용이다. 요청의 등록·수정 권한으로 예약과 긴급 차단을 만들 수 없다. */
final class MaintenanceWorkbook implements DraftWorkbook<MaintenanceDraft> {
    private final JdbcClient db;
    private final MaintenanceWriter writer;
    private final MaintenanceDraftQuery query;

    MaintenanceWorkbook(JdbcClient db,MaintenanceWriter writer,MaintenanceDraftQuery query) {
        this.db=db;
        this.writer=writer;
        this.query=query;
    }

    /** 권한 카탈로그의 서비스 통제 메뉴다. */
    @Override public String menu() { return "service-controls"; }

    /** 운영 세대를 고정하고 검증과 내려받기에서 동일한 코드를 쓴다. */
    @Override public WorkbookShape<MaintenanceDraft> shape(ManagementActor actor,ConfigurationSnapshot base) {
        return new MaintenanceSheet(base,actor);
    }

    /** 검색 결과 중 권한 밖의 대상이 하나라도 포함된 묶음은 제외한다. */
    @Override public List<Original<MaintenanceDraft>> select(ManagementActor actor,ConfigurationSnapshot base,
            Map<String,List<String>> filters,int limit) {
        return query.select(actor,base,filters,limit);
    }

    /** 수정 기준은 실행되지 않은 편집 자료로 제한한다. */
    @Override public Map<String,Original<MaintenanceDraft>> originals(ManagementActor actor,ConfigurationSnapshot base,
            List<String> ids,boolean lock) {
        return query.load(actor,base,ids,lock,"service-controls:import");
    }

    /** 적용 권한이 아니라 업로드·입력·조회 범위의 교집합으로 검사한다. */
    @Override public List<String> validate(ManagementActor actor,ConfigurationSnapshot base,MaintenanceDraft draft,Instant now) {
        requireImport(actor,draft.selection());
        return draft.validate(base,actor,now).impact().trades();
    }

    private void requireImport(ManagementActor actor,ControlTargets selection) {
        if (selection.kind()==ControlTargets.Kind.ALL) actor.requireObject(menu()+":import",null);
        for (var target:selection.targets()) actor.requireObject(menu()+":import",target.object());
    }

    /** 환경과 수정 원본 잠금 안에서 교체한다. 저장 실패 시 기존 자료의 상태 변경도 롤백한다. */
    @Override public List<String> save(ManagementActor actor,ConfigurationSnapshot base,List<Change<MaintenanceDraft>> changes) {
        var now=db.sql("SELECT clock_timestamp()").query(OffsetDateTime.class).single().toInstant();
        var ids=new ArrayList<String>();
        for (var change:changes) {
            var draft=change.document();
            requireImport(actor,draft.selection());
            var checked=draft.validate(base,actor,now);
            var previous=change.original();
            if (previous!=null) {
                int count=db.sql("""
                        UPDATE operational_override SET state='DELETED',revision=revision+1
                        WHERE control_group_id=:id AND environment=:env AND mode='PLANNED'
                          AND state='DRAFT' AND approval_id IS NULL AND revision=:revision
                        """).param("id",UUID.fromString(previous.id())).param("env",actor.environment())
                        .param("revision",previous.revision()).update();
                if (count!=Math.max(1,previous.document().selection().targets().size())) throw SafeFailure.conflict();
            }
            var id=TimeOrderedId.next();
            writer.insert(actor,id,null,draft,checked,JsonMapper.shared().writeValueAsString(checked.impact().targets()));
            ids.add(id.toString());
        }
        return List.copyOf(ids);
    }
}
