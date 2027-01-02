package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.DeploymentPolicy;
import io.utililabs.jag.configuration.DeploymentPolicy.Mode;
import java.util.List;
import java.util.UUID;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.configuration.ConfigurationKind;

/**
 * 적용 작업의 내용이다. {@code operation_job.payload}에 그대로 저장하며 작업을 시작한 뒤에는 release만 채운다.
 *
 * @param cause 적용하게 된 계기
 * @param reason 요청자가 적은 사유. 필요 없는 작업이면 null이다
 * @param changes 이번에 바뀌는 설정
 * @param base 기준이 된 운영 구성. 승인 적용은 대기 중에도 고정한다
 * @param from 기준 세대. 승인 적용은 대기 중에도 고정한다
 * @param minimum 적용 요청에서 지정한 최소 정상 업무 서버 수다. 지정하지 않으면 승인 설치 기준을 따른다.
 * @param policy 접수한 작업의 준비·확인 기한
 * @param mode 순차 적용은 최초 대상과 순서를 작업에 고정한다
 * @param release 새로 만든 구성. 대기 중이면 null이다
 */
public record DeploymentPlan(Cause cause, String reason, List<Change> changes, UUID base, Long from, UUID release, Mode mode, DeploymentPolicy policy,Integer minimum) {
    /** 변경 객체별 기본 판정이다. 이력 조치는 DeploymentAccess에서 소유 그룹을 함께 확인한다. */
    static boolean permitted(ManagementActor actor,List<Change> changes) {
        return actor.can("deployment-history:sync") && actor.can("deployment-history:view") && !changes.isEmpty()
                && changes.stream().allMatch(change->actor.scope(change.menu()+":view").allows(change.object())
                && actor.scope(change.menu()+":sync").allows(change.object()));
    }

    /** 대기 중인 요청은 실제 시작할 때 제한 시간을 결정한다. */
    public DeploymentPlan(Cause cause,String reason,List<Change> changes,UUID base,Long from,UUID release,Mode mode) {
        this(cause,reason,changes,base,from,release,mode,null,null);
    }

    DeploymentPlan timed(DeploymentPolicy limits) {
        return new DeploymentPlan(cause,reason,changes,base,from,release,mode,limits,minimum);
    }


    /** 관리 저장·기존 작업은 전체 동시 전환한다. */
    public DeploymentPlan(Cause cause,String reason,List<Change> changes,UUID base,Long from,UUID release) {
        this(cause,reason,changes,base,from,release,Mode.ALL);
    }

    /** 목록은 호출 이후 바뀌지 않게 복사한다. */
    public DeploymentPlan {
        changes = List.copyOf(changes);
        if (mode==null) mode=Mode.ALL;
    }

    /** 아직 시작하지 않은 작업의 내용을 만든다. */
    public static DeploymentPlan waiting(Cause cause, String reason, List<Change> changes) {
        return new DeploymentPlan(cause, reason, changes, null, null, null);
    }

    /** 기준 구성과 새 구성이 정해진 내용이다. */
    DeploymentPlan opened(UUID baseRelease, long generation, UUID opened) {
        return new DeploymentPlan(cause, reason, changes, baseRelease, generation, opened,mode,null,minimum);
    }

    /** 게이트웨이 인스턴스가 있어야 하는 변경이 들어 있는지 알려 준다. */
    boolean needsGateway() {
        return changes.stream().anyMatch(value -> value.gateway());
    }

    /** 바뀌는 메뉴다. 인스턴스별 적용 결과를 이 단위로 남긴다. */
    List<String> menus() {
        return changes.stream().map(value -> value.menu()).distinct().sorted().toList();
    }

    /** 적용하게 된 계기다. */
    public enum Cause {
        /** 관리 메뉴의 저장. */
        SAVE,
        /** 승인된 변경이나 적용하지 못한 변경을 사람이 적용했다. */
        APPLY,
        /** 이전 버전의 내용으로 되돌린다. */
        ROLLBACK,
        /** 운영 세대를 올리지 않고 누락된 인스턴스만 다시 확인한다. */
        RETRY,
        /** 지정한 한 기동에서 현재 운영 설정만 다시 읽는다. */
        NODE_RESYNC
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
                         boolean gateway,
                         @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
                         UUID retiredVersion) {
        /** 일반 변경과 롤백은 독립적인 폐기 요청 근거를 만들지 않는다. */
        public Change(UUID object,UUID version,ConfigurationKind kind,String code,String name,String menu,boolean gateway) {
            this(object,version,kind,code,name,menu,gateway,null);
        }

        /** 사용 중지한 실제 적용본을 지정한 논리 폐기와 다른 변경을 섞지 않는다. */
        public Change {
            if (version!=null && retiredVersion!=null) throw new IllegalArgumentException("폐기 버전과 적용 버전을 함께 지정할 수 없습니다.");
        }
    }
}
