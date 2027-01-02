package io.utililabs.jag.adapter;

import io.utililabs.jag.configuration.TraceBinding;
import java.util.List;
import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Tomcat이 보고한 업무 Connector를 가리키는 수신 설정이다. 신규 포트를 열지 않는다.
 * 요청 상한은 바이트 단위다. 주소 허용 목록이 비어 있으면 IP 제한만 생략한다.
 */
public record HttpServerChannel(String key, String name, boolean enabled, String host, int port,
                                String scheme, String clientCertificate, String httpVersion,
                                long maxBodyBytes, int maxHeaderBytes, List<String> allowedNetworks,
                                @JsonInclude(JsonInclude.Include.NON_EMPTY) List<TraceBinding> traceBindings)
        implements AdapterDocument.Channel, io.utililabs.jag.configuration.ConfigurationTopology.HttpReceiver {
    /** 추적 매핑이 없는 설치·기존 버전은 미수집 상태로 읽고 승인 해시를 유지한다. */
    public HttpServerChannel(String key,String name,boolean enabled,String host,int port,String scheme,
                             String clientCertificate,String httpVersion,long maxBodyBytes,int maxHeaderBytes,
                             List<String> allowedNetworks) {
        this(key,name,enabled,host,port,scheme,clientCertificate,httpVersion,maxBodyBytes,maxHeaderBytes,
                allowedNetworks,List.of());
    }

    /** 전송 방식과 인증서 요청 정책은 설치된 Connector와 적용 직전에 다시 대조한다. */
    public HttpServerChannel {
        allowedNetworks = List.copyOf(allowedNetworks);
        traceBindings=traceBindings==null?List.of():List.copyOf(traceBindings);
        var occupied=new java.util.HashSet<String>();
        var gids=traceBindings.stream().filter(binding->binding.field()==TraceBinding.Field.GID).toList();
        if (gids.size()>1 && gids.stream().anyMatch(binding->binding.storage()==TraceBinding.Storage.OFF))
            throw new IllegalArgumentException("GID 자체 발급과 추출 후보를 함께 선택할 수 없습니다.");
        for (var binding:traceBindings) {
            var slot=binding.field()==TraceBinding.Field.GID?"GID:"+binding.item():binding.field().name();
            if (!occupied.add(slot)) throw new IllegalArgumentException("GID 후보, EID 또는 INFO 저장 열이 중복되었습니다.");
        }
        if (host.isBlank() || port < 1 || port > 65535 || maxBodyBytes < 0 || maxHeaderBytes < 1
                || !List.of("HTTP", "HTTPS").contains(scheme)
                || !List.of("NONE", "OPTIONAL", "REQUIRED").contains(clientCertificate)
                || !List.of("HTTP1", "HTTP2").contains(httpVersion)
                || ("HTTP".equals(scheme) && (!"NONE".equals(clientCertificate) || "HTTP2".equals(httpVersion)))) {
            throw new IllegalArgumentException("업무 수신 주소·TLS·HTTP 버전·크기 제한을 확인하세요.");
        }
    }

    /** GID 미수집을 명시한 채널도 공통 순서로 되돌리지 않는다. */
    public boolean inheritsGid() {
        return traceBindings.stream().noneMatch(binding->binding.field()==TraceBinding.Field.GID);
    }

    /** 동일 포트에 연결한 통신 설정들이 하나의 호출 경로 색인을 공유하는 기준이다. */
    public String connector() {
        return host + ":" + port;
    }
}
