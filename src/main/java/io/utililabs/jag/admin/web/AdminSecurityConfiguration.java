package io.utililabs.jag.admin.web;

import java.util.EnumSet;

import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.admin.session.web.AdminAuthentication;
import io.utililabs.jag.admin.session.web.AdminRequestTrace;
import io.utililabs.jag.admin.session.web.AdminSessionCookies;
import io.utililabs.jag.admin.session.web.AdminSessionFilter;
import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.SafeFailure;
import jakarta.servlet.DispatcherType;
import org.springframework.boot.web.servlet.DelegatingFilterProxyRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;

/**
 * 관리 경로에만 적용하는 보안 체인이다. 관리 역할이 없는 노드에는 등록하지 않으며 업무 거래의 인증에는 관여하지 않는다.
 * 허용 목록에 없는 경로는 로그인을 마친 세션만 쓸 수 있고, 메뉴·행위 권한은 요청 가드가 다시 판정한다.
 */
@Configuration(proxyBeanMethods = false)
@EnableWebSecurity
class AdminSecurityConfiguration {
    private static final String LOGIN = ManagementApi.ROOT + "/login";
    /** 화면 부품이 스타일을 실행 중에 만들므로 style만 인라인을 허용한다. 스크립트는 배포 파일만 실행한다. */
    private static final String PAGE_POLICY = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            + "img-src 'self' data:; font-src 'self' data:; connect-src 'self'; form-action 'self'; "
            + "base-uri 'none'; frame-ancestors 'none'";

    /** 관리 API. 서버 메모리에 세션을 만들지 않고 요청마다 DB 세션과 CSRF 값을 확인한다. */
    @Bean
    @Order(1)
    SecurityFilterChain adminApiChain(HttpSecurity http, AdminSessionService sessions, AdminSessionCookies cookies,
                                      AdminErrorResponse errors) {
        return http.securityMatcher(ManagementApi.ROOT + "/**")
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .securityContext(context -> context.securityContextRepository(new RequestAttributeSecurityContextRepository()))
                .requestCache(configurer -> configurer.disable())
                .logout(configurer -> configurer.disable())
                .csrf(csrf -> csrf.spa().csrfTokenRepository(cookies.csrfTokens()))
                .headers(headers -> headers
                        .contentSecurityPolicy(policy -> policy.policyDirectives("default-src 'none'; frame-ancestors 'none'"))
                        .referrerPolicy(policy -> policy.policy(ReferrerPolicy.NO_REFERRER)))
                // 로그인하지 않았거나 CSRF가 어긋났거나 인증 단계가 남은 요청을 구별해 알리지 않는다.
                .exceptionHandling(refused -> refused
                        .authenticationEntryPoint((request, response, _) ->
                                errors.write(SafeFailure.unauthenticated(), request, response))
                        .accessDeniedHandler((request, response, _) ->
                                errors.write(SafeFailure.unauthenticated(), request, response)))
                .authorizeHttpRequests(paths -> paths
                        .requestMatchers(HttpMethod.GET, ManagementApi.ROOT + "/session").permitAll()
                        .requestMatchers(HttpMethod.POST, LOGIN, LOGIN + "/setup").permitAll()
                        .requestMatchers(HttpMethod.POST, LOGIN + "/mfa", LOGIN + "/password")
                        .hasAuthority(AdminAuthentication.STAGE)
                        .requestMatchers(HttpMethod.POST, ManagementApi.ROOT + "/logout")
                        .hasAnyAuthority(AdminAuthentication.STAGE, AdminAuthentication.SESSION)
                        .anyRequest().hasAuthority(AdminAuthentication.SESSION))
                .addFilterBefore(new AdminRequestTrace(), SecurityContextHolderFilter.class)
                .addFilterAfter(new AdminFailureFilter(errors), AdminRequestTrace.class)
                .addFilterAfter(new AdminSessionFilter(sessions, cookies), CsrfFilter.class)
                .build();
    }

    /** 관리 화면의 정적 파일. 로그인 화면도 포함하므로 인증 없이 열리고, 허용한 경로 밖은 모두 거절한다. */
    @Bean
    @Order(2)
    SecurityFilterChain adminPageChain(HttpSecurity http) {
        return http.securityMatcher("/admin/**")
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(configurer -> configurer.disable())
                .logout(configurer -> configurer.disable())
                .csrf(configurer -> configurer.disable())
                .headers(headers -> headers
                        .contentSecurityPolicy(policy -> policy.policyDirectives(PAGE_POLICY))
                        .referrerPolicy(policy -> policy.policy(ReferrerPolicy.NO_REFERRER)))
                .authorizeHttpRequests(paths -> paths
                        .requestMatchers(HttpMethod.GET, "/admin/ui", "/admin/ui/**").permitAll()
                        .anyRequest().denyAll())
                .build();
    }

    /** 보안 체인을 관리 경로에만 연결한다. 업무 거래 경로는 이 필터를 지나지 않는다. */
    @Bean
    DelegatingFilterProxyRegistrationBean adminSecurityFilter() {
        var registration = new DelegatingFilterProxyRegistrationBean("springSecurityFilterChain");
        registration.addUrlPatterns("/admin/*");
        registration.setDispatcherTypes(EnumSet.of(DispatcherType.REQUEST, DispatcherType.ASYNC, DispatcherType.ERROR, DispatcherType.FORWARD, DispatcherType.INCLUDE));
        registration.setOrder(-100);
        return registration;
    }
}
