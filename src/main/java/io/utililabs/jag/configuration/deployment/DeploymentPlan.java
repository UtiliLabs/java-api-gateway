package io.utililabs.jag.configuration.deployment;

import java.util.List;
import java.util.UUID;
import io.utililabs.jag.configuration.ConfigurationKind;

/**
 * 적용 작업의 내용이다. {@code operation_job.payload}에 그대로 저장하며 작업을 시작한 뒤에는 release만 채운다.
 *
 * @param cause 적용하게 된 계기
 * @param reason 요청자가 적은 사유. 필요 없는 작업이면 null이다
 * @param changes 이번에 바뀌는 설정
 * @param base 기준이 된 운영 구성. 승인 적용은 대기 중에도 고정한다
 * @param from 기준 세대. 승인 적용은 대기 중에도 고정한다
 * @param release 새로 만든 구성. 대기 중이면 null이다
 */
public record DeploymentPlan(Cause cause, String reason, List<Change> changes, UUID base, Long from, UUID release) {
    /** 목록은 호출 이후 바뀌지 않게 복사한다. */
    public DeploymentPlan {
        changes = List.copyOf(changes);
    }

    /** 아직 시작하지 않은 작업의 내용을 만든다. */
    public static DeploymentPlan waiting(Cause cause, String reason, List<Change> changes) {
        return new DeploymentPlan(cause, reason, changes, null, null, null);
    }

    /** 기준 구성과 새 구성이 정해진 내용이다. */
    DeploymentPlan opened(UUID baseRelease, long generation, UUID opened) {
        return new DeploymentPlan(cause, reason, changes, baseRelease, generation, opened);
    }

    /** 게이트웨이 인스턴스가 있어야 하는 변경이 들어 있는지 알려 준다. */
    boolean needsGateway() {
        return changes.stream().anyMatch(Change::gateway);
    }

    /** 바뀌는 메뉴다. 인스턴스별 적용 결과를 이 단위로 남긴다. */
    List<String> menus() {
        return changes.stream().map(Change::menu).distinct().sorted().toList();
    }

    /** 적용하게 된 계기다. */
    public enum Cause {
        /** 관리 메뉴의 저장. */
        SAVE,
        /** 승인된 변경이나 적용하지 못한 변경을 사람이 적용했다. */
        APPLY,
        /** 이전 버전의 내용으로 되돌린다. */
        ROLLBACK
    }

    /**
     * 바뀌는 설정 하나다.
     *
     * @param version 적용할 버전. 폐기면 null이다
     * @param name 확인창과 이력에 보이는 이름
     * @param menu 소유 메뉴 ID
     * @param gateway 게이트웨이 인스턴스가 있어야 적용할 수 있는지
     */
    public record Change(UUID object, UUID version, ConfigurationKind kind, String code, String name, String menu,
                         boolean gateway) {}
}
