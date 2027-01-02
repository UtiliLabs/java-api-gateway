package io.utililabs.jag;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.bootstrap.SetupCommand;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.artemis.autoconfigure.ArtemisAutoConfiguration;
import org.springframework.cloud.gateway.server.mvc.handler.GatewayMultipartAutoConfiguration;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.security.autoconfigure.web.servlet.SecurityFilterAutoConfiguration;
import org.springframework.boot.security.autoconfigure.web.servlet.ServletWebSecurityAutoConfiguration;
import org.springframework.boot.security.oauth2.client.autoconfigure.OAuth2ClientAutoConfiguration;
import org.springframework.boot.security.oauth2.client.autoconfigure.servlet.OAuth2ClientWebSecurityAutoConfiguration;
import org.springframework.boot.security.oauth2.server.authorization.autoconfigure.servlet.OAuth2AuthorizationServerAutoConfiguration;
import org.springframework.boot.security.oauth2.server.authorization.autoconfigure.servlet.OAuth2AuthorizationServerJwtAutoConfiguration;
import org.springframework.boot.security.oauth2.server.resource.autoconfigure.OAuth2ResourceServerAutoConfiguration;
import org.springframework.boot.security.oauth2.server.resource.autoconfigure.web.OAuth2ResourceServerWebSecurityAutoConfiguration;
import org.springframework.boot.web.servlet.support.SpringBootServletInitializer;

/**
 * 단일 제품 진입점. 기동 패키지만 찾고 업무 모듈은 노드 역할에 맞는 조립 클래스가 불러온다.
 * 관리·업무 포트는 컨테이너가 소유하며 WAR는 별도 서버를 열지 않는다. 기본 보안 체인은 모든 경로에 걸리므로 쓰지 않고
 * 관리 경로 전용 체인을 관리자 모듈이 등록한다. 저널은 업무 역할의 인스턴스 전용 경로에서만 연다.
 * 업무 multipart는 원본 스트림이므로 관리 요청과 같은 방식으로 파싱하지 않는다.
 */
@SpringBootApplication(proxyBeanMethods = false, scanBasePackages = "io.utililabs.jag.bootstrap",
        exclude = {UserDetailsServiceAutoConfiguration.class, SecurityFilterAutoConfiguration.class,
                ServletWebSecurityAutoConfiguration.class, ArtemisAutoConfiguration.class,
                // 자체 발급·검증은 업무 경로에서만 조립한다. 기본 로그인·임시 키·전역 Bearer 필터를 등록하지 않는다.
                OAuth2ClientAutoConfiguration.class,
                OAuth2ClientWebSecurityAutoConfiguration.class,
                OAuth2AuthorizationServerAutoConfiguration.class,
                OAuth2AuthorizationServerJwtAutoConfiguration.class,
                OAuth2ResourceServerAutoConfiguration.class,
                OAuth2ResourceServerWebSecurityAutoConfiguration.class,
                GatewayMultipartAutoConfiguration.class})
public class JagApplication extends SpringBootServletInitializer {
    /** 같은 WAR를 명령행에서 호출하면 설치 도구만 실행하고 결과 코드를 OS에 전달한다. */
    public static void main(String[] args) {
        System.exit(SetupCommand.run(args));
    }

    /** 컨테이너가 제공한 빌더에 기동 원천을 등록한다. 구성 오류는 기동 실패로 전달한다. */
    @Override
    protected @NonNull SpringApplicationBuilder configure(@NonNull SpringApplicationBuilder application) {
        return application.sources(JagApplication.class);
    }
}
