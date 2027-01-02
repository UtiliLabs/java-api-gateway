package io.utililabs.jag.configuration;

import org.jspecify.annotations.NonNull;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * 새 구성을 계산하는 동안 모듈에 보여 주는 후보 전체다. {@link SnapshotContributor}만 쓰고 계산이 끝나면 버린다.
 * 문제가 있으면 예외를 던지지 말고 {@link #reject}로 알린다. 그래야 잘못된 설정을 한 번에 모두 보여 줄 수 있다.
 */
public interface SnapshotDraft {
    /** 한 종류의 모든 설정을 업무 ID 순서로 돌려준다. */
    <T extends ConfigurationDocument> Collection<ConfigurationItem<T>> all(ConfigurationType<T> type);

    /** 업무 ID로 찾는다. */
    <T extends ConfigurationDocument> Optional<ConfigurationItem<T>> find(ConfigurationType<T> type, String code);

    /** 타 업무의 구현 타입 없이 공개 참조를 찾는다. */
    Optional<ConfigurationItem<?>> find(ConfigurationKind kind,String code);

    /** 정의 종류에 속하는 참조만 조회한다. */
    Collection<ConfigurationItem<?>> all(ConfigurationKind kind);

    /** 다른 모듈의 계산 결과를 가져온다. 아직 계산하지 않았으면 먼저 계산한다. 서로 기다리는 구성이면 조립 오류다. */
    <V> @NonNull V part(Class<V> type);

    /** 지금 쓰고 있는 구성에서 계산한 결과다. 바뀌지 않은 부분을 다시 쓸 때 부른다. */
    <V> Optional<V> previous(Class<V> type);

    /** 이 설정이나 이 설정이 가리키는 설정(간접 포함)이 지금 구성과 달라졌는지 알려 준다. 거짓이면 이전 결과를 그대로 써도 된다. */
    boolean affected(ConfigurationItem<?> item);

    /** 이 종류의 설정을 가리키는 모든 참조다. 가리킨 대상이 쓸 수 있는 상태인지 대상의 소유 모듈이 확인할 때 쓴다. */
    List<Usage> usages(ConfigurationKind kind);

    /** 이 설정으로는 동작할 수 없다는 사유를 남긴다. 하나라도 있으면 구성 전체를 적용하지 않는다. */
    void reject(ConfigurationItem<?> item, String message);

    /** 참조 하나와 그것을 가진 설정이다. */
    record Usage(ConfigurationItem<?> user, ConfigurationLink link) {}
}
