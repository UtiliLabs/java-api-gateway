package io.utililabs.jag.configuration;

import io.utililabs.jag.configuration.deployment.DeploymentPlan;
import io.utililabs.jag.shared.SafeFailure;
import java.util.*;

/** 이전 정상 구성에서 업무 설정만 골라 현재 구성 위에 얹는다. 보안 상태와 비밀은 현재 값을 유지한다. */
final class RollbackPlan {
    private RollbackPlan() {}

    record Difference(Map<UUID,ConfigurationItem<?>> restored,List<DeploymentPlan.Change> changes) {}

    static Difference between(Map<UUID,ConfigurationItem<?>> current,Map<UUID,ConfigurationItem<?>> previous) {
        var ids = new TreeSet<>(current.keySet());
        ids.addAll(previous.keySet());
        var restored = new HashMap<>(current);
        var changes = new ArrayList<DeploymentPlan.Change>();
        for (var id : ids) {
            var now = current.get(id);
            var old = previous.get(id);
            if (old!=null && now!=null && now.digest().equals(old.digest())) continue;
            var item = old==null ? now : old;
            if (item==null) throw SafeFailure.conflict();
            if (!eligible(item.type().kind()) || hasSecret(old) || hasSecret(now)) continue;
            if (now!=null && old!=null && (!now.type().equals(old.type()) || !now.code().equals(old.code())))
                throw SafeFailure.conflict();
            if (old==null) restored.remove(id);
            else restored.put(id,old);
            changes.add(new DeploymentPlan.Change(id,old==null ? null : old.version(),item.type().kind(),
                    item.code(),item.document().name(),item.type().menu(),item.type().gateway()));
        }
        return new Difference(Map.copyOf(restored),List.copyOf(changes));
    }

    private static boolean hasSecret(ConfigurationItem<?> item) {
        return item!=null && item.secret()!=null;
    }

    private static boolean eligible(ConfigurationKind kind) {
        // 새 종류는 보안 상태를 되살리지 않는지 먼저 검토한 후 허용한다.
        return switch (kind) {
            case ADAPTER, TRADE, VALUE_ITEM, GID_ORDER, CEL, FORWARD, RESPONSE, TRAFFIC, CAPACITY_GROUP, TIMEOUT,
                    HEALTH, CB, RETRY, ASYNC, LOG, MESSAGE, COMMON_CODE, COMMON_MESSAGE, ALERT_RULE,
                    SCHEDULE, CALENDAR -> true;
            default -> false;
        };
    }
}
