package io.utililabs.jag.adapter;

import java.util.List;

/**
 * Tomcat이 보고한 업무 Connector를 가리키는 수신 설정이다. 신규 포트를 열지 않는다.
 * 요청 상한은 바이트 단위다. 주소 허용 목록이 비어 있으면 IP 제한만 생략한다.
 */
public record HttpServerChannel(String key, String name, boolean enabled, String host, int port,
                                String scheme, String clientCertificate, String httpVersion,
                                long maxBodyBytes, int maxHeaderBytes, List<String> allowedNetworks)
        implements AdapterDocument.Channel {
    /** 전송 방식과 인증서 요청 정책은 설치된 Connector와 적용 직전에 다시 대조한다. */
    public HttpServerChannel {
        allowedNetworks = List.copyOf(allowedNetworks);
        if (host.isBlank() || port < 1 || port > 65535 || maxBodyBytes < 0 || maxHeaderBytes < 1
                || !List.of("HTTP", "HTTPS").contains(scheme)
                || !List.of("NONE", "OPTIONAL", "REQUIRED").contains(clientCertificate)
                || !List.of("HTTP1", "HTTP2").contains(httpVersion)
                || ("HTTP".equals(scheme) && (!"NONE".equals(clientCertificate) || "HTTP2".equals(httpVersion)))) {
            throw new IllegalArgumentException("업무 수신 주소·TLS·HTTP 버전·크기 제한을 확인하세요.");
        }
    }

    /** 동일 포트에 연결한 통신 설정들이 하나의 호출 경로 색인을 공유하는 기준이다. */
    public String connector() {
        return host + ":" + port;
    }
}
