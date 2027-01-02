package io.utililabs.jag.gateway.authorization;

import io.utililabs.jag.shared.SourceNetworks;
import io.utililabs.jag.apicatalog.TradeDocument.ChannelRef;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/** Client의 전체 범위 안에서 거래별 활성 행 하나가 채널과 접속망을 모두 허용해야 한다. */
record ChannelPermission(UUID grant, UUID approval, Instant from, Instant until,
                         Set<ChannelRef> channels, SourceNetworks addresses, List<Row> rows) {
    // 지원하지 않는 조건을 무시하면 허용 범위가 넓어지므로 필드 누락과 알 수 없는 타입을 거절한다.
    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .enable(DeserializationFeature.FAIL_ON_MISSING_CREATOR_PROPERTIES)
            .enable(DeserializationFeature.FAIL_ON_NULL_CREATOR_PROPERTIES)
            .disable(tools.jackson.databind.MapperFeature.ALLOW_COERCION_OF_SCALARS).build();

    private record Condition(boolean enabled, ChannelRef channel, List<String> cidrs) {}
    private record Row(ChannelRef channel, SourceNetworks networks) {}

    /** 대조 때만 조건을 파싱한다. 비어 있는 전체 허용 목록은 모든 주소를 뜻하지 않는다. */
    static ChannelPermission compile(UUID grant, UUID approval, Instant from, Instant until,
                                     String allowed, String networks, String conditions) {
        var channels = Set.copyOf(List.of(JSON.readValue(allowed, ChannelRef[].class)));
        var addresses = required(List.of(JSON.readValue(networks, String[].class)));
        var rules = List.of(JSON.readValue(conditions, Condition[].class));
        if (channels.isEmpty() || channels.size() > 256 || rules.isEmpty() || rules.size() > 256) {
            throw new IllegalArgumentException("허용 채널과 거래 조건의 개수를 확인하세요.");
        }
        var rows = rules.stream().filter(value -> value.enabled())
                .<Row>map(rule -> new Row(rule.channel(), required(rule.cidrs()))).toList();
        return new ChannelPermission(grant, approval, from, until, channels, addresses, rows);
    }

    private static SourceNetworks required(List<String> values) {
        if (values.isEmpty() || values.size() > 256) throw new IllegalArgumentException("허용 주소 범위를 확인하세요.");
        return new SourceNetworks(values);
    }

    /** 적용 종료 시각과 같은 순간부터는 새 송신을 허용하지 않는다. */
    boolean permits(ChannelRef source, String peer, Instant now) {
        return !now.isBefore(from) && now.isBefore(until) && channels.contains(source) && addresses.allows(peer)
                && rows.stream().anyMatch(row -> row.channel.equals(source) && row.networks.allows(peer));
    }
}
