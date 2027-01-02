package io.utililabs.jag.bootstrap.web;

import static java.util.Objects.requireNonNull;
import org.jspecify.annotations.NonNull;
import io.utililabs.jag.bootstrap.node.AdminNodeCondition;
import java.net.URI;
import java.time.Duration;
import org.springframework.context.annotation.Conditional;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** 관리 역할에서만 운영 SPA와 해시가 붙은 자산을 제공한다. API·업무·누락 자산에는 HTML을 반환하지 않는다. */
@RestController
@Conditional(AdminNodeCondition.class)
class AdminAssetsController implements WebMvcConfigurer {
    private static final String ROOT = "admin-ui/";

    /** 상대 경로를 사용해 임의 context path와 독립적으로 Vite의 ./assets 기준점을 보존한다. */
    @GetMapping("/admin/ui")
    ResponseEntity<Void> canonicalUrl() {
        return ResponseEntity.status(HttpStatus.PERMANENT_REDIRECT).location(requireNonNull(URI.create("ui/"))).build();
    }

    /** 초기 문서는 매번 다시 받는다. 사용자 세션이나 서버 비밀을 문서에 삽입하지 않는다. */
    @GetMapping(value = {"/admin/ui/", "/admin/ui/index.html"}, produces = MediaType.TEXT_HTML_VALUE)
    ResponseEntity<Resource> index() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .<Resource>body(new ClassPathResource(ROOT + "index.html"));
    }

    /** 운영 빌드의 자산 디렉터리만 공개한다. 파일 이름에 내용 해시가 있어 새 배포 전까지 다시 받지 않아도 된다. */
    @Override
    public void addResourceHandlers(@NonNull ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/admin/ui/assets/**").addResourceLocations("classpath:/" + ROOT + "assets/")
                .setCacheControl(CacheControl.maxAge(requireNonNull(Duration.ofDays(365))).cachePublic().immutable());
    }
}
