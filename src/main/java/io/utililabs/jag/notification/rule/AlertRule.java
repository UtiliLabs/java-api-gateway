package io.utililabs.jag.notification.rule;

import io.utililabs.jag.configuration.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import org.jspecify.annotations.NonNull;

/** 수신 그룹의 업무 ID만 보관한다. 실제 발송 시 사용하는 주소와 비밀은 전달 채널에서만 관리한다. */
public record AlertRule(String name,boolean enabled,AlertEvent event,String group,Severity severity,Scope scope,
                        String target,String channel,Metric metric,Integer threshold,Long windowMs,
                        long suppressionMs,Long repeatIntervalMs,boolean recovery,String message) implements ConfigurationDocument {
    /** 관리 전용 노드에서도 독립적으로 규칙을 관리할 수 있다. */
    public static final ConfigurationType<@NonNull AlertRule> TYPE=
            new ConfigurationType<>(ConfigurationKind.ALERT_RULE,"notifications",AlertRule.class,1,false,false,true);

    /** 표시 등급은 발송 여부를 바꾸지 않는다. */
    public enum Severity { INFO, WARN, CRITICAL }
    /** 통신 설정의 식별자는 Adapter 안에서만 고유하다. */
    public enum Scope { ALL, API, CHANNEL }
    /** 사용률을 백분율로 관측하는 자원이다. */
    public enum Metric { CPU, HEAP, MEMORY, DISK }

    /** 사건형에 수치 조건이 남거나 주기와 억제 단위가 뒤섞인 입력은 거절한다. */
    public AlertRule {
        Objects.requireNonNull(event);
        Objects.requireNonNull(severity);
        Objects.requireNonNull(scope);
        if (name==null || name.isBlank() || name.length()>80 || name.codePoints().anyMatch(Character::isISOControl))
            throw new IllegalArgumentException("규칙 이름을 한 줄로 입력하세요.");
        if (message!=null && (message.isBlank() || message.length()>500 || message.codePoints().anyMatch(Character::isISOControl)))
            throw new IllegalArgumentException("알림 문구를 한 줄로 입력하세요.");
        ConfigurationCode.require(group);
        if ((scope==Scope.ALL)!=(target==null) || (scope==Scope.CHANNEL)!=(channel!=null))
            throw new IllegalArgumentException("감시 대상과 통신 설정을 확인하세요.");
        if (!event.supports(scope)) throw new IllegalArgumentException("이벤트에 맞는 감시 대상을 선택하세요.");
        if (target!=null) ConfigurationCode.require(target);
        if (channel!=null) ConfigurationCode.require(channel);
        if ((event==AlertEvent.RESOURCE_LOW)!=(metric!=null))
            throw new IllegalArgumentException("자원 사용률 지표를 확인하세요.");
        if ((event.unit()==AlertEvent.Unit.EVENT)!=(threshold==null) || threshold!=null
                && (threshold<1 || event.unit()==AlertEvent.Unit.PERCENT && threshold>100))
            throw new IllegalArgumentException("이벤트에 맞는 임계값을 확인하세요.");
        if (event.window()!=(windowMs!=null) || windowMs!=null && !minutes(windowMs,60))
            throw new IllegalArgumentException("측정 기간은 지정된 이벤트에만 1~60분 입력하세요.");
        if (!minutes(suppressionMs,1440) || repeatIntervalMs!=null
                && (repeatIntervalMs<60000 || repeatIntervalMs>86400000 || repeatIntervalMs%1000!=0))
            throw new IllegalArgumentException("중복 억제와 지속 반복 주기를 확인하세요.");
    }

    private static boolean minutes(long ms,int maximum) {
        return ms>=60000 && ms<=maximum*60000L && ms%60000==0;
    }

    @Override public List<ConfigurationLink> links() {
        var links=new ArrayList<ConfigurationLink>();
        links.add(ConfigurationLink.to("RECIPIENT",ConfigurationKind.ALERT_CHANNEL,group));
        if (scope==Scope.API) links.add(ConfigurationLink.to("API",ConfigurationKind.TRADE,target));
        if (scope==Scope.CHANNEL)
            links.add(new ConfigurationLink("ALERT_TARGET","",ConfigurationKind.ADAPTER,target,channel));
        return List.copyOf(links);
    }
}
