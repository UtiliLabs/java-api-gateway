package io.utililabs.jag.bootstrap;

import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 단일 WAR 안에서 업무 소유권, 실행 엔진의 교체 경계와 자원 상한을 강제한다. */
class ArchitectureTest {
    private static final String ROOT = "io.utililabs.jag";
    private static final String ENTRY = ROOT + ".JagApplication";
    private static final List<Set<String>> LAYERS = List.of(
            Set.of("shared"), Set.of("audit"), Set.of("configuration"),
            Set.of("keymaterial", "logconfig"),
            Set.of("apicatalog", "oauth", "policy", "traffic", "approval", "admin", "transfer", "notification"),
            Set.of("adapter", "transaction"), Set.of("gateway"),
            Set.of("asyncjob", "operations"), Set.of("bootstrap"));
    private static final List<String> FORBIDDEN = List.of(
            "okhttp3.", "java.net.http.HttpClient", "org.springframework.web.reactive.function.client.",
            "org.apache.hc.client5.http.impl.async.", "org.apache.hc.client5.http.async.",
            "io.github.resilience4j.ratelimiter.", "com.google.common.util.concurrent.RateLimiter",
            "org.quartz.", "net.javacrumbs.shedlock.", "org.jobrunr.", "com.netflix.hystrix.",
            "org.springframework.scheduling.annotation.Scheduled", "io.netty.bootstrap.",
            "org.springframework.kafka.annotation.KafkaListener", "org.apache.sshd.", "com.jcraft.jsch.",
            "org.springframework.integration.", "org.springframework.batch.", "org.apache.logging.log4j.",
            "java.util.logging.", "com.google.gson.", "org.json.", "jakarta.persistence.",
            "org.jooq.", "org.apache.ibatis.", "org.springframework.cloud.gateway.server.mvc.internal.");

    private static String module(String pkg) {
        return pkg.substring(ROOT.length() + 1).split("\\.", 2)[0];
    }

    private static int level(String module) {
        for (int i = 0; i < LAYERS.size(); i++) {
            if (LAYERS.get(i).contains(module)) {
                return i;
            }
        }
        return -1;
    }

    /** 루트 바로 아래 공개 계약으로만 단방향 연결한다. 같은 단계도 금지해 순환을 막는다. */
    private static boolean permitted(String origin, String target) {
        if (!target.startsWith(ROOT + ".")) {
            return true;
        }
        if (origin.equals(ROOT)) {
            return target.equals(ROOT + ".bootstrap");
        }
        if (target.equals(ROOT + ".shared.excel")) return level(module(origin)) > level("shared");
        String other = module(target);
        return other.equals(module(origin)) || (target.equals(ROOT + "." + other)
                && level(other) >= 0 && level(other) < level(module(origin)));
    }

    /** 웹에서 저장기를 직접 사용하거나 다른 세부 업무의 내부 저장 구현을 호출하면 경계를 우회한다. */
    private static boolean internalAccess(String origin, String target, String type) {
        String path = origin + ".";
        if (path.contains(".web.") && (type.startsWith(ROOT + ".") && type.endsWith("Repository") || target.contains(".infrastructure")
                || type.startsWith("java.sql.") || type.startsWith("javax.sql.")
                || type.startsWith("org.springframework.jdbc."))) {
            return false;
        }
        if (path.contains(".domain.") && (type.startsWith("org.springframework.") || type.startsWith("java.sql.")
                || type.startsWith("jakarta.servlet.") || type.startsWith("javax.sql."))) {
            return false;
        }
        int implementation = target.indexOf(".infrastructure");
        if (target.startsWith(ROOT + ".") && implementation > 0) {
            String owner = target.substring(0, implementation);
            return origin.equals(owner) || path.startsWith(owner + ".");
        }
        return true;
    }

    private static boolean forbiddenApi(String pkg, String type) {
        if (type.startsWith("org.apache.poi.") && !pkg.equals(ROOT + ".shared.excel")) return true;
        if (FORBIDDEN.stream().anyMatch(type::startsWith)) {
            return true;
        }
        String path = pkg + ".";
        if (path.startsWith(ROOT + ".gateway.core.")
                && List.of("jakarta.servlet.", "org.springframework.cloud.gateway.", "java.sql.",
                        "javax.sql.", "org.springframework.jdbc.", "org.postgresql.")
                        .stream().anyMatch(type::startsWith)) {
            return true;
        }
        if (type.startsWith("org.apache.hc.")) {
            return !path.startsWith(ROOT + ".adapter.http.") && !path.startsWith(ROOT + ".shared.http.");
        }
        return type.startsWith("org.apache.camel.") && !path.startsWith(ROOT + ".adapter.");
    }

    private static void reject(ConditionEvents events, JavaClass source, String reason) {
        events.add(SimpleConditionEvent.violated(source, source.getName() + " → " + reason));
    }

    private static final ArchRule BOUNDARIES = classes().should(new ArchCondition<>("업무·실행 경계를 지킨다") {
        @Override
        public void check(JavaClass source, ConditionEvents events) {
            String pkg = source.getPackageName();
            if (pkg.equals(ROOT) ? !source.getName().equals(ENTRY) : level(module(pkg)) < 0) {
                reject(events, source, "승인되지 않은 루트");
            }
            for (var dependency : source.getDirectDependenciesFromSelf()) {
                JavaClass target = dependency.getTargetClass();
                if (!permitted(pkg, target.getPackageName())
                        || target.getPackageName().equals(ROOT) && !pkg.equals(ROOT)
                        || !internalAccess(pkg, target.getPackageName(), target.getName())
                        || forbiddenApi(pkg, target.getName())) {
                    reject(events, source, dependency.getDescription());
                }
            }
            for (var call : source.getMethodCallsFromSelf()) {
                String method = call.getTargetOwner().getName() + "." + call.getName();
                if (Set.of("java.util.concurrent.Executors.newCachedThreadPool",
                        "java.lang.Thread.sleep").contains(method)) {
                    reject(events, source, call.getDescription());
                }
            }
            for (var call : source.getConstructorCallsFromSelf()) {
                String type = call.getTargetOwner().getName();
                // 복사 생성자도 용량 상한이 없다. 명시적 정수 용량만 허용한다.
                if (type.equals("java.lang.Thread") || type.equals("java.util.concurrent.ConcurrentLinkedQueue")
                        || type.equals("java.util.concurrent.PriorityBlockingQueue")
                        || (type.equals("java.util.concurrent.LinkedBlockingQueue")
                            || type.equals("java.util.concurrent.LinkedBlockingDeque"))
                            && call.getTarget().getRawParameterTypes().stream().noneMatch(t -> t.isEquivalentTo(int.class))) {
                    reject(events, source, call.getDescription());
                }
            }
            source.getFieldAccessesFromSelf().stream()
                    .filter(a -> a.getTargetOwner().isEquivalentTo(System.class) && a.getName().equals("out"))
                    .forEach(a -> reject(events, source, a.getDescription()));
        }
    });

    @Test
    void productionClassesFollowBoundaries() {
        JavaClasses production = new ClassFileImporter().withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                .importPackages(ROOT);
        BOUNDARIES.check(production);
        slices().matching(ROOT + ".(*)..").should().beFreeOfCycles().check(production);
        slices().matching(ROOT + ".admin.(*)..").should().beFreeOfCycles().check(production);
    }

    @Test
    void rejectsAccessOutsideStorageOwner() {
        String owner = ROOT + ".admin.identity";
        String storage = owner + ".infrastructure";
        String repository = storage + ".JdbcAdminAccountRepository";
        assertTrue(internalAccess(owner, storage, repository));
        assertFalse(internalAccess(ROOT + ".admin.rbac", storage, repository));
        assertFalse(internalAccess(owner + ".web", storage, repository));
        assertFalse(internalAccess(owner + ".domain", "java.sql", "java.sql.Connection"));
    }

    @Test
    void deliberatelyInvalidDependenciesMustFail() {
        var result = BOUNDARIES.evaluate(new ClassFileImporter()
                .importClasses(io.utililabs.jag.gateway.core.InvalidEngine.class));
        var errors = result.getFailureReport().toString();
        for (String evidence : List.of("InternalState", "java.sql.Connection", "Thread.sleep",
                "LinkedBlockingQueue", "System.out", "newCachedThreadPool", "java.net.http.HttpClient")) {
            assertTrue(errors.contains(evidence), () -> evidence + " 위반 누락 " + errors);
        }
    }
}
