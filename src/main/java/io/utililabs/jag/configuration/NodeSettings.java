package io.utililabs.jag.configuration;

import java.nio.file.Path;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Objects;
import java.util.regex.Pattern;

/**
 * 이 인스턴스의 기동 설정이다. 조립 모듈이 설정 파일에서 읽어 만들고 실행 중에는 바뀌지 않는다.
 *
 * @param name 인스턴스 ID. 거래 ID와 로그에 들어간다
 * @param environment 설치 환경 코드
 * @param version 제품 버전
 * @param directory 이 인스턴스만 쓰는 디렉터리. 거래 기록 저널과 같은 디스크에 둔다
 * @param zone 거래 ID 시각의 고정 오프셋
 * @param address 다른 서버와 관리 화면에 알릴 주소. 정하지 않으면 null이다
 * @param gatewayPort 업무 포트. 게이트웨이 역할이 아니면 null이다
 * @param adminPort 관리 포트. 관리 역할이 아니면 null이다
 * @param contextPath 배포 경로. 루트면 빈 문자열이다
 * @param connectors 업무 수신 포트의 호스트와 전송 방식. HTTP 수신 설정의 선택지가 된다
 * @param databaseConnections 이 인스턴스가 쓰는 DB 연결 상한
 */
public record NodeSettings(String name, String environment, String version, Path directory, ZoneOffset zone,
                           String address, Integer gatewayPort, Integer adminPort, String contextPath,
                           List<Connector> connectors, int databaseConnections) {
    /** 인스턴스 ID를 정하지 않았을 때 쓰는 이름이다. 한 대만 실행할 때만 허용한다. */
    public static final String SINGLE = "DEFAULT";
    private static final Pattern NAME = Pattern.compile("[A-Za-z0-9](?:-?[A-Za-z0-9_])*");

    /** 형식이 틀리면 거래 ID를 나눌 수 없게 되므로 기동을 멈춘다. */
    public NodeSettings {
        if (name == null || name.length() > 32 || !NAME.matcher(name).matches()) {
            throw new IllegalArgumentException(
                    "jag.instance.id는 영문·숫자로 시작하고 영문·숫자·_·- 로 32자까지 쓸 수 있습니다. -는 연속하거나 끝에 올 수 없습니다.");
        }
        Objects.requireNonNull(environment);
        Objects.requireNonNull(version);
        Objects.requireNonNull(directory);
        Objects.requireNonNull(zone);
        Objects.requireNonNull(contextPath);
        connectors = List.copyOf(connectors);
    }

    /** 거래를 처리하는 인스턴스인지 알려 준다. */
    public boolean gateway() {
        return gatewayPort != null;
    }

    /**
     * Tomcat이 연 업무 수신 포트 하나다.
     *
     * @param scheme HTTP 또는 HTTPS
     * @param clientCertificate 호출자 인증서 요청 방식(NONE, OPTIONAL, REQUIRED)
     * @param maxConnections 노드의 동시 연결 상한. 내부 송신 감시 예산에만 쓰고 관리 선택 목록에는 넣지 않는다
     */
    public record Connector(String host, int port, String scheme, String clientCertificate,
                            @com.fasterxml.jackson.annotation.JsonIgnore int maxConnections) {
        /** 무제한 연결은 업무 노드의 유한 자원 계약에 맞지 않는다. */
        public Connector {
            if (maxConnections < 1) throw new IllegalArgumentException("업무 Connector의 maxConnections를 양수로 지정하세요.");
        }
    }
}
