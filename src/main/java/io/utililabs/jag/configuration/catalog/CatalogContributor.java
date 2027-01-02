package io.utililabs.jag.configuration.catalog;

import org.jspecify.annotations.NonNull;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;
import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.configuration.CodeGroupBinding;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationProblem;
import io.utililabs.jag.configuration.ConfigurationRejected;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.configuration.SnapshotContributor;
import io.utililabs.jag.configuration.SnapshotDraft;

/**
 * 공통 코드를 선택 상자와 입력 검증이 바로 쓰는 형태로 만들고, 프로그램의 상태 값과 어긋난 그룹을 걸러낸다.
 * 업무 코드를 저장하는 설정은 그 코드를 세부 단위로 가리킨다. 그래야 쓰고 있는 코드를 중지하지 못한다.
 */
public final class CatalogContributor implements SnapshotContributor<CodeBook> {
    /** 공통 코드 그룹의 저장 규칙이다. 저장하면 바로 적용되고 게이트웨이 인스턴스가 없어도 적용할 수 있다. */
    public static final ConfigurationType<@NonNull CodeGroupDocument> CODES = new ConfigurationType<>(ConfigurationKind.COMMON_CODE,
            "common-codes", CodeGroupDocument.class, 1, false, false);
    /** 공통 메시지의 저장 규칙이다. */
    public static final ConfigurationType<@NonNull MessageDocument> MESSAGES = new ConfigurationType<>(ConfigurationKind.COMMON_MESSAGE,
            "common-messages", MessageDocument.class, 1, false, false);
    /** 목록의 페이지당 건수 선택지다. 표시 이름이 건수다. */
    static final String PAGE_SIZES = "LIST_PAGE_SIZE";
    /** 목록의 기본 건수다. 표시 이름이 선택지 중 하나여야 한다. */
    static final String PAGE_DEFAULTS = "LIST_PAGE_DEFAULT";
    private final Map<String, CodeGroupBinding> bindings;

    /** 모듈이 등록한 보호 그룹을 받는다. 같은 그룹을 두 번 등록하면 기동을 멈춘다. */
    public CatalogContributor(Collection<CodeGroupBinding> bindings) {
        this.bindings = bindings.stream().collect(Collectors.toUnmodifiableMap(value -> value.group(), Function.identity()));
    }

    @Override
    public Class<@NonNull CodeBook> part() {
        return CodeBook.class;
    }

    @Override
    public CodeBook contribute(SnapshotDraft draft) {
        var groups = new TreeMap<String, CodeBook.Group>();
        var unbound = new HashSet<>(bindings.keySet());
        for (var item : draft.all(CODES)) {
            unbound.remove(item.code());
            check(draft, item);
            groups.put(item.code(), CodeBook.Group.of(item.document().codes().stream()
                    .<CodeBook.Code>map(code -> new CodeBook.Code(code.code(), code.name(), code.enabled())).toList()));
        }
        checkPaging(draft, groups);
        DisplayPolicyRules.validate(draft,groups);
        for (var usage : draft.usages(ConfigurationKind.COMMON_CODE)) {
            var group = groups.get(usage.link().code());
            if (usage.link().detail() != null && group != null && !group.active().contains(usage.link().detail())) {
                draft.reject(usage.user(), "사용하지 않는 공통 코드를 쓰고 있습니다: " + usage.link().code() + "." + usage.link().detail());
            }
        }
        if (!unbound.isEmpty() && !draft.all(CODES).isEmpty()) {
            throw new ConfigurationRejected(unbound.stream().sorted()
                    .<ConfigurationProblem>map(group -> new ConfigurationProblem(ConfigurationKind.COMMON_CODE, group,
                            "이 프로그램에 필요한 공통 코드 그룹이 없습니다.")).toList());
        }
        return new CodeBook(groups);
    }

    private void check(SnapshotDraft draft, ConfigurationItem<@NonNull CodeGroupDocument> item) {
        List<String> codes = item.document().codes().stream().map(value -> value.code()).toList();
        if (Set.copyOf(codes).size() != codes.size()) {
            draft.reject(item, "같은 코드가 두 번 들어 있습니다.");
        }
        var binding = bindings.get(item.code());
        if (binding != null && !(item.document().codes().stream().allMatch(value -> value.enabled())
                && binding.codes().equals(Set.copyOf(codes)))) {
            draft.reject(item, "프로그램이 쓰는 값과 코드가 다릅니다.");
        }
    }

    /** 값 자체가 설정인 그룹이다. 잘못 바꾸면 모든 목록이 열리지 않으므로 적용하기 전에 확인한다. */
    private static void checkPaging(SnapshotDraft draft, Map<String, CodeBook.Group> groups) {
        var sizes = groups.get(PAGE_SIZES);
        var choices = sizes == null ? Set.<String>of() : sizes.codes().stream().filter(value -> value.enabled())
                .map(value -> value.name()).collect(Collectors.toSet());
        draft.find(CODES, PAGE_SIZES).filter(_ -> choices.isEmpty() || !choices.stream().allMatch(CatalogContributor::size))
                .ifPresent(item -> draft.reject(item, "사용하는 선택지의 표시 이름은 5~100의 숫자여야 합니다."));
        draft.find(CODES, PAGE_DEFAULTS).filter(item -> !groups.containsKey(PAGE_DEFAULTS)
                || !groups.get(PAGE_DEFAULTS).active().containsAll(Set.of("DEFAULT","CHART"))
                || (groups.containsKey("LIST_PAGE_POLICY") && !groups.get(PAGE_DEFAULTS).active().contains("TRADE"))
                || !item.document().codes().stream().allMatch(code ->
                choices.contains(code.name()) || ("TRADE".equals(code.code()) && groups.containsKey("LIST_PAGE_POLICY")
                        && code.name().equals(groups.get("LIST_PAGE_POLICY").names().get("TRADE_EXTRA")))))
                .ifPresent(item -> draft.reject(item, "기본 건수는 활성 선택지에서 고르세요. 거래별 통계는 추가 선택지도 가능합니다."));
    }

    private static boolean size(String name) {
        return name.matches("[1-9][0-9]{0,2}") && Integer.parseInt(name) >= 5 && Integer.parseInt(name) <= 100;
    }
}
