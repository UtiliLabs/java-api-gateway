package io.utililabs.jag.logconfig.management;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.logconfig.policy.*;
import io.utililabs.jag.shared.*;
import java.util.Objects;
import java.util.UUID;
import org.jspecify.annotations.NonNull;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 이관·설정 양식은 예외만 받는다. 공통 보존과 수집 정책은 공통 편집의 미리보기 절차를 거친다. */
public final class LogExceptionRule implements ConfigurationImportRule<@NonNull LogPolicy> {
    private final JdbcClient db;

    /** 인스턴스는 설정 객체와 별도 원천이므로 대상 ID와 관리 상태를 DB에서 확인한다. */
    public LogExceptionRule(JdbcClient db) { this.db=db; }

    @Override public ConfigurationType<@NonNull LogPolicy> type() { return LogPolicy.TYPE; }

    @Override public void check(ManagementActor actor,String code,@NonNull LogPolicy policy,ConfigurationItem<@NonNull LogPolicy> before) {
        if (policy.scope()==LogPolicy.Scope.ENV)
            throw SafeFailure.invalid("scope","공통값은 로그 설정 관리의 환경 공통에서 수정하세요.");
        if (before!=null) {
            var current=before.document();
            if (current.kind()!=policy.kind() || current.scope()!=policy.scope()
                    || !Objects.equals(current.target(),policy.target()))
                throw SafeFailure.invalid("targetId","기존 예외의 유형과 대상은 변경할 수 없습니다.");
        }
        if (policy.scope()==LogPolicy.Scope.NODE) requireNode(actor,policy.target());
    }

    @Override public void checkForm(ManagementActor actor,String code,@NonNull LogPolicy policy,
                                    ConfigurationItem<@NonNull LogPolicy> before) {
        if (policy.scope()!=LogPolicy.Scope.ENV) {
            check(actor,code,policy,before);
            return;
        }
        // 설치된 공통 행만 수정한다. 외부 양식에 이 분기를 허용하지 않는다.
        if (before==null || before.document().kind()!=policy.kind() || !code.equals(policy.kind().code()))
            throw SafeFailure.forbidden();
        if (policy.kind()==LogPolicy.Kind.DB && policy.database().mode()==DatabaseCapture.Mode.OFF
                && policy.database().requiredMode()!=before.document().database().requiredMode())
            throw SafeFailure.invalid("mode","상세 저장을 꺼도 필수 기록의 보호 방식은 유지해야 합니다.");
    }

    java.util.List<LogPolicyService.Option> nodes(ManagementActor actor,String keyword) {
        var scope=actor.scope("instances:view");
        var filter=scope.exceptions().isEmpty() ? "" : scope.all()
                ? " AND node_id<>ALL(:ids)" : " AND node_id=ANY(:ids)";
        if (!scope.present()) return java.util.List.of();
        var query=db.sql("""
                SELECT node_name FROM node_instance WHERE environment=:env AND state<>'EXCLUDED'
                  AND strpos(lower(node_name),lower(:term))>0
                """+filter+" ORDER BY node_name LIMIT 101").param("env",actor.environment()).param("term",keyword);
        if (!scope.exceptions().isEmpty()) query.param("ids",scope.exceptions().toArray(UUID[]::new));
        return query.<LogPolicyService.Option>query((rs,_)->new LogPolicyService.Option(rs.getString(1),"")).list();
    }

    void requireNode(ManagementActor actor,String target) {
        var node=JdbcRows.required(db.sql("""
                SELECT node_id FROM node_instance WHERE environment=:env AND node_name=:name AND state<>'EXCLUDED'
                """).param("env",actor.environment()).param("name",target)
                .query(UUID.class).optional(),SafeFailure::forbidden);
        actor.requireObject("instances:view",node);
    }
}
