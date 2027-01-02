package io.utililabs.jag.bootstrap;

import static java.util.Objects.requireNonNull;
import com.sun.source.tree.ClassTree;
import com.sun.source.tree.CompilationUnitTree;
import com.sun.source.util.JavacTask;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import javax.tools.ToolProvider;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 소스 파일의 물리 경로와 선언을 JDK 문법 트리로 대조한다. 문자열·주석 속 선언 예시는 검사하지 않는다. */
class JavaSourceLayoutTest {
    private static final Path MAIN = Path.of("src/main/java");
    private static final Path TEST = Path.of("src/test/java");
    private static final String ROOT = "io.utililabs.jag";
    private static final Set<String> AMBIGUOUS = Set.of("common", "util", "utils", "misc", "impl", "helpers");

    private static boolean namedPackage(String name) {
        return name.equals(ROOT) || name.startsWith(ROOT + ".") && name.matches("[a-z]+(\\.[a-z]+)*")
                && List.of(name.split("\\.")).stream().noneMatch(AMBIGUOUS::contains);
    }

    private static boolean namedType(String name) {
        return name.matches("[A-Z][A-Za-z0-9]*")
                && !name.matches(".*(Impl|Helper|Utils|Manager|V[0-9]+)")
                && !Set.of("Service", "BaseService", "Repository", "Controller", "Engine", "Config").contains(name);
    }

    @Test
    void rejectsAmbiguousOrVersionedNames() {
        for (String name : List.of("Service", "AdminUtils", "AdminManager", "LoginServiceImpl", "AdminSessionV2")) {
            assertFalse(namedType(name), name);
        }
        for (String suffix : List.of("admin.impl", "admin.common", "gateway.core2", "admin.Web")) {
            assertFalse(namedPackage(ROOT + "." + suffix), suffix);
        }
        assertTrue(namedType("JdbcAdminAccountRepository"));
        assertTrue(namedPackage(ROOT + ".admin.identity.infrastructure"));
    }

    @Test
    void implementationAndTestsUseDeclaredPaths() throws IOException {
        checkTree(MAIN);
        checkTree(TEST);
    }

    private static void checkTree(Path root) throws IOException {
        var compiler = ToolProvider.getSystemJavaCompiler();
        assertNotNull(compiler, "소스 경계 검사는 JDK에서 실행해야 합니다.");
        try (var paths = Files.walk(root);
             var files = compiler.getStandardFileManager(null, Locale.ROOT, StandardCharsets.UTF_8)) {
            var java = paths.filter(path -> path.toString().endsWith(".java")).toList();
            assertFalse(java.isEmpty());
            var task = (JavacTask) compiler.getTask(null, files, null, List.of("-proc:none"), null,
                    files.getJavaFileObjectsFromPaths(java));
            var owners = new HashMap<String, Path>();
            for (var unit : task.parse()) {
                Path path = root.toAbsolutePath().relativize(Path.of(requireNonNull(unit).getSourceFile().toUri()));
                var name = path.getFileName().toString();
                assertNotNull(unit.getPackageName(), path.toString());
                var pkg = unit.getPackageName().toString();
                assertTrue(namedPackage(pkg), pkg);
                assertEquals(Path.of(pkg.replace('.', '/')), path.getParent(), path.toString());
                if (root.equals(MAIN) && !pkg.equals(ROOT)) {
                    assertTrue(Files.isRegularFile(root.resolve(path.getParent()).resolve("package-info.java")),
                            "패키지 설명 누락 " + pkg);
                }
                if (!name.equals("package-info.java")) {
                    checkType(unit, name);
                    if (root.equals(MAIN)) {
                        // IDE에서 단순 파일명으로 검색해도 담당 구현이 한 곳이어야 한다.
                        var first = owners.putIfAbsent(name.toLowerCase(Locale.ROOT), path);
                        assertNull(first, () -> "같은 파일명 " + first + " / " + path);
                    }
                }
            }
        }
    }

    private static void checkType(CompilationUnitTree unit, String file) {
        var types = unit.getTypeDecls().stream().filter(ClassTree.class::isInstance).<ClassTree>map(ClassTree.class::cast).toList();
        assertEquals(1, types.size(), file);
        String type = types.getFirst().getSimpleName().toString();
        assertEquals(type + ".java", file);
        assertTrue(namedType(type), file);
    }
}
