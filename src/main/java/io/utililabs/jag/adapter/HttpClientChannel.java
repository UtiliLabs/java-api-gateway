package io.utililabs.jag.adapter;

import java.net.URI;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;

/** 송신 자원은 통신 설정별로 격리한다. 제한 시간은 밀리초, 연결 상한은 대상 서버 한 대 기준이다. */
public record HttpClientChannel(String key, String name, boolean enabled, Balance balance,
                                int connectMillis, int readMillis, int totalMillis, int poolWaitMillis,
                                int connectionsPerServer, List<Endpoint> endpoints) implements AdapterDocument.Channel, io.utililabs.jag.configuration.ConfigurationTopology.HttpSender {
    /** TARGET_BALANCE 공통 코드와 같은 값이다. */
    public enum Balance { ROUND_ROBIN, FAILOVER }

    /** 기본 주소는 등록 시 고정한다. 거래의 경로와 Query에서 호스트를 바꿀 수 없다. */
    public record Endpoint(java.util.UUID id, boolean enabled, URI base, int priority, int weight) {
        /** 상대 서버의 이름·주소·경로만 받는다. 자격증명·쿼리·조각은 주소에 포함하지 않는다. */
        public Endpoint {
            if (id == null || base.getHost() == null || base.getRawUserInfo() != null
                    || base.getRawQuery() != null || base.getRawFragment() != null
                    || !List.of("https", "http").contains(base.getScheme().toLowerCase(Locale.ROOT))
                    || base.getPort() == 0 || base.getPort() > 65535 || priority < 0 || weight < 1
                    || !base.equals(base.normalize()) || base.getRawPath().contains("%")) {
                throw new IllegalArgumentException("대상 서버 기본 주소·우선순위·가중치를 확인하세요.");
            }
        }
    }

    /** 풀 대기나 연결에 전체 거래 시간보다 긴 별도 예산을 주지 않는다. */
    public HttpClientChannel {
        endpoints = List.copyOf(endpoints);
        var ids = new HashSet<java.util.UUID>();
        var addresses = new HashSet<URI>();
        if (balance == null || connectMillis < 1 || connectMillis > readMillis || readMillis > totalMillis
                || poolWaitMillis < 1 || poolWaitMillis > totalMillis || connectionsPerServer < 1
                || endpoints.size() > 16 || (enabled && endpoints.stream().noneMatch(value -> value.enabled()))
                || endpoints.stream().anyMatch(e -> !ids.add(e.id()) || !addresses.add(e.base()))) {
            throw new IllegalArgumentException("대상 서버의 중복·사용 여부·개수와 연결 한도를 확인하세요.");
        }
    }
}
