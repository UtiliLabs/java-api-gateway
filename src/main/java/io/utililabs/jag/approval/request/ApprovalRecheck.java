package io.utililabs.jag.approval.request;

import io.utililabs.jag.admin.rbac.AdminAccessQuery;
import io.utililabs.jag.configuration.ActionApproval;
import io.utililabs.jag.configuration.CandidateAuthority;
import io.utililabs.jag.shared.ObjectAccess;
import io.utililabs.jag.shared.JdbcRows;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import io.utililabs.jag.shared.SafeFailure;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 적용 요청과 같은 트랜잭션에서 원 신청자의 결재 예외가 여전히 유효한지 확인한다. */
final class ApprovalRecheck {
    private static final ObjectAccess NONE = new ObjectAccess(false, Set.of());
    private final JdbcClient db;
    private final AdminAccessQuery access;

    private final CandidateAuthority candidates;

    ApprovalRecheck(JdbcClient db, AdminAccessQuery access, CandidateAuthority candidates) {
        this.candidates = candidates;
        this.db = db;
        this.access = access;
    }

    boolean needsReview(String environment, ConfigurationRequestStore.Request request) {
        // 다른 사람이 승인한 결정은 신청자의 즉시 승인 설정과 독립이다.
        if (!request.skipped() && !request.selfApproved()) return false;
        var user = request.applicant();
        if (!active(user)) return true;
        var scopes = access.objectScopes(user);
        var members = request.members().isEmpty() ? List.of(request.candidate()) : request.members();
        var menus = ActionApproval.menus(db);
        for (var item : members) {
            if (!menus.contains(item.menu())) continue;
            var id = item.object();
            if (!scopes.getOrDefault(item.menu()+":view",NONE).allows(id)
                    || !scopes.getOrDefault(item.menu()+":edit",NONE).allows(id)) return true;
            var policy = ActionApproval.candidate(db,item,candidates.requiresRequest(item.menu()),key -> scopes.getOrDefault(key,NONE).allows(id)
                    ? ActionApproval.resolve(db,environment,user,key,id,scopes.getOrDefault(item.menu()+":approve",NONE).allows(id))
                    : new ActionApproval(true,false));
            // 관리 설정의 결재 생략은 편집 권한만으로 저장할 수 있다. 거래는 단건과 묶음 모두 신청 경로도 재검사한다.
            if ((policy.required() || candidates.requiresRequest(item.menu()))
                    && !scopes.getOrDefault(item.menu()+":request",NONE).allows(id)) return true;
            if (policy.required() && (request.skipped() || !policy.instant())) return true;
        }
        return false;
    }

    private record Owner(UUID approval, UUID user) {}

    private boolean active(UUID user) {
        return db.sql("""
                SELECT EXISTS (SELECT 1 FROM admin_user WHERE user_id=:user AND enabled AND state='ACTIVE'
                       AND (locked_until IS NULL OR locked_until<=CURRENT_TIMESTAMP))
                """).param("user",user).query(Boolean.class).single();
    }

    /** 관리 설정의 시스템 저장 건은 신청서가 없어도 같은 결재 정책을 따른다. 취소는 이 검사와 분리한다. */
    void requireManaged(String environment,List<PendingDeploymentQuery.Row> rows) {
        if (rows.stream().noneMatch(row -> row.system())) return;
        var menus = ActionApproval.menus(db);
        var selected = rows.stream().filter(row -> row.system())
                .filter(row -> row.entries().stream().anyMatch(e -> e.version()==null || menus.contains(e.menu())))
                .collect(java.util.stream.Collectors.toMap(row -> row.id(),row -> row));
        if (selected.isEmpty()) return;

        // 작성자는 요청 본문에서 받지 않는다. 동일 작성자의 권한은 한 번만 조회해 해당 적용 범위에만 사용한다.
        var owners = db.sql("""
                SELECT approval_id,actor FROM approval_request
                 WHERE environment=:env AND approval_id IN (:ids) AND kind='CONFIG' AND status='APPROVED'
                   AND requested_payload->>'decisionBy'='SYSTEM' AND requested_payload->'candidate' IS NULL
                """).param("env",environment).param("ids",selected.keySet())
                .query((r,_) -> new Owner(JdbcRows.required(r,"approval_id",UUID.class),JdbcRows.required(r,"actor",UUID.class))).list();
        if (owners.size()!=selected.size()) throw SafeFailure.conflict();
        var cache = new java.util.HashMap<UUID,Map<String,ObjectAccess>>();
        for (var owner : owners) {
            var user = owner.user();
            var row = selected.get(owner.approval());
            if (row == null) throw SafeFailure.conflict();
            var scopes = cache.computeIfAbsent(user,id -> active(id) ? access.objectScopes(id) : Map.of());
            for (var entry : row.entries()) {
                boolean retirement=entry.version()==null;
                if (!retirement && !menus.contains(entry.menu())) continue;
                var key = entry.menu()+(retirement?":delete":":edit");
                var id = entry.object();
                if (!scopes.getOrDefault(entry.menu()+":view",NONE).allows(id)
                        || !scopes.getOrDefault(key,NONE).allows(id)
                        || !retirement && ActionApproval.resolve(db,environment,user,key,id,false).required()) {
                    throw SafeFailure.conflict("CONFIG.APPROVAL_CHANGED",
                            "저장자의 권한이나 결재 정책이 바뀌었습니다. 해당 적용 대기를 취소하고 현재 정책으로 다시 저장하세요.");
                }
            }
        }
    }
}
