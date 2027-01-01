package io.utililabs.jag.shared;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 관리 API Controller 표시. 경로 접두와 응답 형식을 한곳에서 정하고 공통 오류 응답의 적용 대상을 구별한다.
 * 메서드에는 접두 뒤의 전체 경로를 적는다. 모든 메서드는 {@link ManagementGuard}를 거쳐야 한다.
 */
@Documented
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@RestController
@RequestMapping(path = ManagementApi.ROOT, produces = MediaType.APPLICATION_JSON_VALUE)
public @interface ManagementApi {
    /** 배포 문맥 경로 뒤의 관리 API 접두. 보안 필터와 관리 Connector 경계가 같은 값을 쓴다. */
    String ROOT = "/admin/api/v1";
}
