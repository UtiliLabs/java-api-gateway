package io.utililabs.jag;

import io.utililabs.jag.bootstrap.SetupCommand;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.security.autoconfigure.web.servlet.SecurityFilterAutoConfiguration;
import org.springframework.boot.security.autoconfigure.web.servlet.ServletWebSecurityAutoConfiguration;
import org.springframework.boot.web.servlet.support.SpringBootServletInitializer;

/**
 * 단일 제품 진입점. 기동 패키지만 찾고 업무 모듈은 노드 역할에 맞는 조립 클래스가 불러온다.
 * 관리·업무 포트는 컨테이너가 소유하며 WAR는 별도 서버를 열지 않는다. 기본 보안 체인은 모든 경로에 걸리므로 쓰지 않고
 * 관리 경로 전용 체인을 관리자 모듈이 등록한다.
 */
@SpringBootApplication(proxyBeanMethods = false, scanBasePackages = "io.utililabs.jag.bootstrap",
        exclude = {UserDetailsServiceAutoConfiguration.class, SecurityFilterAutoConfiguration.class,
                ServletWebSecurityAutoConfiguration.class})
public class JagApplication extends SpringBootServletInitializer {
    /** 같은 WAR를 명령행에서 호출하면 설치 도구만 실행하고 결과 코드를 OS에 전달한다. */
    public static void main(String[] args) {
        System.exit(SetupCommand.run(args));
    }

    /** 컨테이너가 제공한 빌더에 기동 원천을 등록한다. 구성 오류는 기동 실패로 전달한다. */
    @Override
    protected SpringApplicationBuilder configure(SpringApplicationBuilder application) {
        return application.sources(JagApplication.class);
    }
}
