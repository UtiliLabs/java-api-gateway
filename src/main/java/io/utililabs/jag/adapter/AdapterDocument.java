package io.utililabs.jag.adapter;

import org.jspecify.annotations.NonNull;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import io.utililabs.jag.configuration.ConfigurationTopology;
import io.utililabs.jag.configuration.ConfigurationDocument;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationLink;
import io.utililabs.jag.configuration.ConfigurationType;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;

/** 상대 시스템 하나의 불변 설정이다. 연결 풀이나 TLS 세션을 문서에 보관하지 않는다. */
public record AdapterDocument(String name, boolean enabled, Protocol protocol, List<Channel> channels,
                              @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_EMPTY)
                              List<String> dashboardHidden)
        implements ConfigurationTopology.Adapter {
    /** 설정 참조는 이 객체의 업무 ID와 하위 통신 설정 키를 함께 사용한다. */
    public static final ConfigurationType<@NonNull AdapterDocument> TYPE =
            new ConfigurationType<>(ConfigurationKind.ADAPTER, "adapters", AdapterDocument.class, 1, false, true, true);

    /** 통신 설정·송신 주소를 제거하거나 사용 여부를 바꿀 때도 상태 변경 권한을 요구한다. */
    @Override
    public boolean requiresStatus(ConfigurationDocument previous) {
        if (!(previous instanceof AdapterDocument before)) return true;
        if (before.enabled()!=enabled()) return true;
        for (var old : before.channels()) {
            var next = channels().stream().filter(c -> c.key().equals(old.key())).findFirst().orElse(null);
            if (next == null || next.enabled()!=old.enabled() || next.getClass()!=old.getClass()) return true;
            if (old instanceof HttpClientChannel client && next instanceof HttpClientChannel changed) {
                for (var endpoint : client.endpoints()) {
                    if (changed.endpoints().stream().noneMatch(e -> e.id().equals(endpoint.id())
                            && e.enabled()==endpoint.enabled())) return true;
                }
            }
        }
        return false;
    }

    /** 등록 가능한 프로토콜 계열이다. HTTP와 HTTPS는 같은 계열로 주소별 전송 방식을 따로 지정한다. */
    public enum Protocol { HTTP }

    /** 역직렬화는 장착된 기능만 허용한다. 외부 클래스명이나 임의 객체로 연결하지 않는다. */
    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "function")
    @JsonSubTypes({
        @JsonSubTypes.Type(value = HttpServerChannel.class, name = "SERVER"),
        @JsonSubTypes.Type(value = HttpClientChannel.class, name = "CLIENT")
    })
    public sealed interface Channel extends ConfigurationTopology.Channel permits HttpServerChannel, HttpClientChannel {
        /** 이 Adapter 안에서 변경되지 않는 식별자다. */
        String key();
        /** 관리 화면에서 같은 Adapter 안의 통신 설정을 구분하는 이름이다. */
        String name();
        /** Adapter와 통신 설정 양쪽 모두 사용 중일 때만 실행 자원을 만든다. */
        boolean enabled();
    }

    /** 거래 등록의 통신 선택기와 같이 사용 중인 통신 키와 방향만 공개한다. 주소나 인증 설정은 제공하지 않는다. */
    @Override
    public boolean selectable(ConfigurationKind source,io.utililabs.jag.configuration.ConfigurationLink link) {
        return enabled && source==ConfigurationKind.TRADE && link.kind()==ConfigurationKind.ADAPTER
                && channels.stream().anyMatch(channel -> channel.enabled() && channel.key().equals(link.detail())
                    && (channel instanceof HttpServerChannel && "SRC".equals(link.relation())
                    || channel instanceof HttpClientChannel && "TGT".equals(link.relation())));
    }

    /** 기존 문서와 설치용 입력에는 사용 가능한 통신 설정을 모두 표시한다. */
    public AdapterDocument(String name, boolean enabled, Protocol protocol, List<Channel> channels) {
        this(name,enabled,protocol,channels,List.of());
    }

    /** 명시한 GID 매핑이 없는 수신 채널만 공통 추출 순서의 영향 대상이다. */
    @Override public List<ConfigurationLink> inheritedLinks() {
        for (var channel:channels) {
            if (channel instanceof HttpServerChannel receiver && receiver.inheritsGid())
                return List.of(ConfigurationLink.to("GID_ORDER",ConfigurationKind.GID_ORDER,
                        io.utililabs.jag.configuration.TraceBinding.DEFAULT_ORDER));
        }
        return List.of();
    }

    /** 추출 항목 변경도 수신 설정과 함께 검증·동기화한다. */
    @Override public List<ConfigurationLink> links() {
        var links=new java.util.ArrayList<ConfigurationLink>();
        for (var channel:channels) {
            if (!(channel instanceof HttpServerChannel receiver)) continue;
            for (var binding:receiver.traceBindings()) {
                if (binding.item().isEmpty()) continue;
                links.add(new ConfigurationLink("LOG_FIELD",Integer.toString(links.size()),
                        ConfigurationKind.VALUE_ITEM,binding.item(),binding.field().name()));
            }
        }
        return List.copyOf(links);
    }

    /** 설정 내부의 통신 키와 비활성 대시보드 항목을 함께 확인한다. */
    public AdapterDocument {
        channels = List.copyOf(channels);
        // 화면 표시 정보는 연결 풀·통신 설정의 동등성에 포함하지 않는다.
        dashboardHidden = dashboardHidden == null ? List.of() : List.copyOf(dashboardHidden);
        if (name.isBlank() || protocol == null || channels.size() > 16
                || (enabled && channels.stream().noneMatch(element -> element.enabled()))) {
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
        if (dashboardHidden.size()>channels.size() || !keys.containsAll(dashboardHidden)
                || new HashSet<>(dashboardHidden).size()!=dashboardHidden.size()) {
            throw new IllegalArgumentException("대시보드 기본 표시 제외 대상은 이 Adapter의 통신 설정에서 중복 없이 선택하세요.");
        }
    }
}
