package io.utililabs.jag.adapter;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import io.utililabs.jag.configuration.ConfigurationDocument;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationType;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;

/** 상대 시스템 하나의 불변 설정이다. 연결 풀이나 TLS 세션을 문서에 보관하지 않는다. */
public record AdapterDocument(String name, boolean enabled, Protocol protocol, List<Channel> channels)
        implements ConfigurationDocument {
    /** 설정 참조는 이 객체의 업무 ID와 하위 통신 설정 키를 함께 사용한다. */
    public static final ConfigurationType<AdapterDocument> TYPE =
            new ConfigurationType<>(ConfigurationKind.ADAPTER, "adapters", AdapterDocument.class, 1, false, true);

    /** 등록 가능한 프로토콜 계열이다. HTTP와 HTTPS는 같은 계열로 주소별 전송 방식을 따로 지정한다. */
    public enum Protocol { HTTP }

    /** 역직렬화는 장착된 기능만 허용한다. 외부 클래스명이나 임의 객체로 연결하지 않는다. */
    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "function")
    @JsonSubTypes({
        @JsonSubTypes.Type(value = HttpServerChannel.class, name = "SERVER"),
        @JsonSubTypes.Type(value = HttpClientChannel.class, name = "CLIENT")
    })
    public sealed interface Channel permits HttpServerChannel, HttpClientChannel {
        /** 이 Adapter 안에서 변경되지 않는 식별자다. */
        String key();
        /** 관리 화면에서 같은 Adapter 안의 통신 설정을 구분하는 이름이다. */
        String name();
        /** Adapter와 통신 설정 양쪽 모두 사용 중일 때만 실행 자원을 만든다. */
        boolean enabled();
    }

    /** 이름과 키의 중복 및 활성 설정이 없는 Adapter 적용을 막는다. */
    public AdapterDocument {
        channels = List.copyOf(channels);
        if (name.isBlank() || protocol == null || channels.size() > 16
                || (enabled && channels.stream().noneMatch(Channel::enabled))) {
            throw new IllegalArgumentException("Adapter 이름·프로토콜·사용할 통신 설정을 확인하세요.");
        }
        var names = new HashSet<String>();
        var keys = new HashSet<String>();
        for (var channel : channels) {
            if (channel.key().isBlank() || channel.name().isBlank() || !keys.add(channel.key())
                    || !names.add(channel.name().strip().toLowerCase(Locale.ROOT))) {
                throw new IllegalArgumentException("통신 설정 키와 이름은 Adapter 안에서 고유해야 합니다.");
            }
        }
    }
}
