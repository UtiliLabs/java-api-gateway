package io.utililabs.jag.traffic;

import io.utililabs.jag.configuration.*;
import java.util.ArrayList;
import java.util.List;
import org.jspecify.annotations.NonNull;

/** 한도 설정과 공유 그룹의 공통 입력이다. 같은 IP나 이름만으로 그룹을 추정하지 않는다. */
public record TrafficDocument(String name,boolean enabled,Scope scope,String target,String group,
                              TrafficLimits limits) implements ConfigurationDocument {
    /** 독립 정책과 공유 그룹은 같은 메뉴에서도 각각의 객체 권한과 버전으로 관리한다. */
    public static final ConfigurationType<@NonNull TrafficDocument> POLICY=type(ConfigurationKind.TRAFFIC);
    /** 공유 합산 한도의 권위 설정이다. */
    public static final ConfigurationType<@NonNull TrafficDocument> GROUP=type(ConfigurationKind.CAPACITY_GROUP);

    /** 사용자별 정책은 등록된 Client 안에서 검증된 사용자별로 구분한다. */
    public enum Scope { GLOBAL, SOURCE, CLIENT, SUBJECT, API, ADAPTER, CAPACITY_GROUP }

    private static ConfigurationType<@NonNull TrafficDocument> type(@NonNull ConfigurationKind kind) {
        return new ConfigurationType<>(kind,"traffic-control",TrafficDocument.class,1,false,true,true);
    }

    /** 사용자 식별자 원문을 정책에 저장하지 않는다. */
    public TrafficDocument {
        if (name==null || name.isBlank() || !name.equals(name.strip()) || name.length()>100
                || name.codePoints().anyMatch(Character::isISOControl) || scope==null || limits==null)
            throw new IllegalArgumentException("정책 이름·적용 범위·한도를 확인하세요.");
        if ((scope==Scope.GLOBAL || scope==Scope.CAPACITY_GROUP)!=(target==null))
            throw new IllegalArgumentException("전체·용량 그룹을 제외한 범위에는 등록된 대상을 지정하세요.");
        if (target!=null) ConfigurationCode.require(target);
        if (group!=null) {
            if (scope!=Scope.ADAPTER && scope!=Scope.API)
                throw new IllegalArgumentException("송신 Adapter 또는 거래에만 공유 그룹을 지정하세요.");
            ConfigurationCode.require(group);
        }
    }

    /** 그룹 정의를 일반 정책으로 저장하거나 반대로 저장하지 않는다. */
    public ConfigurationType<@NonNull TrafficDocument> definition() {
        return scope==Scope.CAPACITY_GROUP?GROUP:POLICY;
    }

    @Override public List<ConfigurationLink> links() {
        var links=new ArrayList<ConfigurationLink>();
        switch (scope) {
            case API -> links.add(ConfigurationLink.to("API",ConfigurationKind.TRADE,target));
            case SOURCE,ADAPTER -> links.add(ConfigurationLink.to("ADAPTER",ConfigurationKind.ADAPTER,target));
            case CLIENT,SUBJECT -> links.add(ConfigurationLink.to("CLIENT",ConfigurationKind.CLIENT,target));
            case GLOBAL,CAPACITY_GROUP -> { /* 환경 또는 그룹 자체가 대상이다. */ }
        }
        if (group!=null) links.add(ConfigurationLink.to("CAPACITY_GROUP",ConfigurationKind.CAPACITY_GROUP,group));
        return List.copyOf(links);
    }
}
