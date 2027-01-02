package io.utililabs.jag.notification.channel;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import io.utililabs.jag.configuration.*;
import java.util.*;
import org.jspecify.annotations.NonNull;

/** 같은 관리 영역의 채널과 그룹을 구별한다. 주소와 인증정보는 설정 JSON에 포함하지 않는다. */
@JsonTypeInfo(use=JsonTypeInfo.Id.NAME,property="kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value=AlertDestination.Group.class,name="GROUP"),
    @JsonSubTypes.Type(value=AlertDestination.Channel.class,name="CHANNEL")
})
public sealed interface AlertDestination extends ConfigurationDocument
        permits AlertDestination.Group,AlertDestination.Channel {
    /** 수신 그룹과 개별 채널은 서로 다른 설정 객체다. */
    ConfigurationType<@NonNull AlertDestination> TYPE=new ConfigurationType<>(
            ConfigurationKind.ALERT_CHANNEL,"notifications",AlertDestination.class,1,false,false,true);

    /** 기관에서 승인한 전달 채널만 지원한다. */
    enum Transport { SLACK, MATTERMOST, EMAIL, WEBHOOK }

    /** 보호 재료는 버전별 별도 보호 값으로 보관한다. */
    record Channel(String name,boolean enabled,Transport transport) implements AlertDestination {
        /** 표시 이름에는 접속 주소를 넣지 않는다. */
        public Channel {
            label(name);
            Objects.requireNonNull(transport);
        }
    }

    /** 담당자는 업무 표시명이며 입력한 이름을 실제 송신 주소로 사용하지 않는다. */
    record Group(String name,boolean enabled,String owner,List<UUID> members,List<String> channels) implements AlertDestination {
        /** 사용하지 않는 그룹도 참조 무결성을 유지한다. */
        public Group {
            label(name);
            label(owner);
            members=List.copyOf(members);
            channels=List.copyOf(channels);
            if (channels.isEmpty() && members.isEmpty() || new HashSet<>(channels).size()!=channels.size()
                    || channels.size()>=ConfigurationBatch.MAX_OBJECTS || new HashSet<>(members).size()!=members.size()
                    || members.size()>ConfigurationBatch.MAX_OBJECTS)
                throw new IllegalArgumentException("내부 수신자 또는 전달 채널을 중복 없이 한 개 이상 선택하세요.");
            for (String code:channels) ConfigurationCode.require(code);
        }

        @Override public List<ConfigurationLink> links() {
            return channels.stream().<ConfigurationLink>map(code->new ConfigurationLink("DELIVERY",code,
                    ConfigurationKind.ALERT_CHANNEL,code,null)).toList();
        }
    }

    private static void label(String value) {
        if (value==null || value.isBlank() || value.length()>80 || value.contains("://")
                || value.codePoints().anyMatch(Character::isISOControl))
            throw new IllegalArgumentException("이름과 담당 정보를 확인하세요.");
    }
}
