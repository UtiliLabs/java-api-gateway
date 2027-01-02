package io.utililabs.jag.configuration.catalog;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import io.utililabs.jag.audit.AdministrationAudit;
import io.utililabs.jag.audit.AuditAction;
import io.utililabs.jag.audit.AuditEntry;
import io.utililabs.jag.configuration.ConfigurationAuthority;
import io.utililabs.jag.configuration.ConfigurationChange;
import io.utililabs.jag.configuration.catalog.CodeGroupDocument.Entry;
import io.utililabs.jag.configuration.revision.ReleaseReader;
import io.utililabs.jag.shared.InputDocument;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ManagementGuard;
import io.utililabs.jag.shared.SafeFailure;

/**
 * 공통 코드와 공통 메시지를 저장한다. 저장하면 모든 인스턴스에 바로 적용을 요청한다.
 * 프로그램이 쓰는 항목은 이름과 문구만 바꿀 수 있다. 과거 기록이 값을 가리키므로 지우지 않고 사용 중지한다.
 */
public final class CommonCatalogService {
    private static final String CODE_EDIT = "common-codes:edit";
    private static final String MESSAGE_EDIT = "common-messages:edit";
    private static final Pattern GROUP = Pattern.compile("[A-Z][A-Z0-9_]{0,31}");
    private static final Pattern CODE = Pattern.compile("[A-Z][A-Z0-9_]{0,61}");
    /** 이후 제품 버전이 더하는 그룹과 겹치지 않게 사용자 그룹의 이름 공간을 나눈다. */
    private static final Pattern CUSTOM_GROUP = Pattern.compile("BIZ_[A-Z0-9_]{1,28}");
    private static final Pattern CUSTOM_MESSAGE = Pattern.compile("CUSTOM\\.[A-Z][A-Z0-9_]{0,56}");
    private static final int MAX_ID = 64;
    private static final int MAX_CODES = 200;
    private final ManagementGuard guard;
    private final ConfigurationAuthority authority;
    private final ReleaseReader reader;
    private final AdministrationAudit audit;

    /** 권한 확인과 트랜잭션은 guard가, 검증과 저장은 authority가 맡는다. */
    public CommonCatalogService(ManagementGuard guard, ConfigurationAuthority authority, ReleaseReader reader,
                                AdministrationAudit audit) {
        this.guard = guard;
        this.authority = authority;
        this.reader = reader;
        this.audit = audit;
    }

    /** 업무 코드 그룹에 코드를 더한다. 없는 그룹이면 사용자 그룹을 새로 만든다. */
    public Result addCode(Map<String, Object> body) {
        return guard.change(CODE_EDIT, actor -> {
            var input = InputDocument.of(body);
            String group = input.matching("group", GROUP, 32, "영문 대문자로 시작하고 대문자·숫자·_ 로 32자까지 입력하세요.");
            String code = input.matching("code", CODE, MAX_ID, "영문 대문자로 시작하고 대문자·숫자·_ 로 입력하세요.");
            var content = content(input, true);
            if (input.valid() && group.length() + 1 + code.length() > MAX_ID) {
                input.reject("code", "그룹과 합쳐 " + MAX_ID + "자를 넘을 수 없습니다.");
            }
            input.finish();
            var added = new Entry(code, content.name(), content.text(), content.enabled());
            var stored = reader.latest(actor.environment(), CatalogContributor.CODES, group).orElse(null);
            var codes = new ArrayList<Entry>();
            if (stored == null) {
                if (!CUSTOM_GROUP.matcher(group).matches()) {
                    throw SafeFailure.invalid("group", "새 그룹은 BIZ_ 로 시작해야 합니다.");
                }
            } else {
                codes.addAll(stored.document().codes());
                room(stored.document(), code);
            }
            codes.add(added);
            var document = new CodeGroupDocument(stored == null ? group : stored.document().name(), false, codes);
            var change = stored == null ? ConfigurationChange.create(CatalogContributor.CODES, group, document)
                    : ConfigurationChange.edit(CatalogContributor.CODES, group, stored.revision(), document);
            return save(actor, change, describe(AuditEntry.of(AuditAction.SAVE, CatalogContributor.CODES.menu(), null,
                    group + "." + code).summary("공통 코드 등록"), null, content));
        });
    }

    private static void room(CodeGroupDocument group, String code) {
        if (group.locked()) {
            throw SafeFailure.rejected("CATALOG.LOCKED", "프로그램의 상태 값으로 쓰는 그룹에는 코드를 더할 수 없습니다.");
        }
        if (group.codes().stream().anyMatch(entry -> entry.code().equals(code))) {
            throw SafeFailure.conflict("CATALOG.DUPLICATE", "이미 있는 코드입니다.");
        }
        if (group.codes().size() >= MAX_CODES) {
            throw SafeFailure.rejected("CATALOG.LIMIT", "한 그룹에는 코드를 " + MAX_CODES + "개까지 등록할 수 있습니다.");
        }
    }

    /** 코드 하나의 이름·설명·사용 여부·순서를 고친다. 순서를 바꾸면 같은 그룹의 나머지 코드가 밀린다. */
    public Result editCode(String group, String code, long revision, Map<String, Object> body) {
        return guard.changeObject(CODE_EDIT, actor -> {
            var stored = reader.latest(actor.environment(), CatalogContributor.CODES, group).orElseThrow(SafeFailure::missing);
            actor.requireObject(CODE_EDIT, stored.id());
            var codes = new ArrayList<>(stored.document().codes());
            int position = codes.stream().map(Entry::code).toList().indexOf(code);
            if (position < 0) {
                throw SafeFailure.missing();
            }
            var before = codes.remove(position);
            var input = InputDocument.of(body);
            var content = content(input, before.enabled());
            int order = Math.toIntExact(input.has("order") ? input.number("order", 1, codes.size() + 1L) : position + 1L);
            status(actor, stored.id(), "common-codes:status", input, stored.document().locked(), before.enabled(), content.enabled());
            input.finish();
            codes.add(order - 1, new Entry(code, content.name(), content.text(), content.enabled()));
            var change = ConfigurationChange.edit(CatalogContributor.CODES, group, revision,
                    new CodeGroupDocument(stored.document().name(), stored.document().locked(), codes));
            return save(actor, change, describe(AuditEntry.of(AuditAction.SAVE, CatalogContributor.CODES.menu(), stored.id(),
                    group + "." + code).summary("공통 코드 수정"),
                    new CatalogRow.Content(before.name(), before.description(), before.enabled()), content)
                    .change("order", position + 1, order));
        });
    }

    /** 설정에서 골라 쓸 메시지를 더한다. 프로그램이 값을 넣어 주는 자리는 쓸 수 없다. */
    public Result addMessage(Map<String, Object> body) {
        return guard.change(MESSAGE_EDIT, actor -> {
            var input = InputDocument.of(body);
            String id = input.matching("id", CUSTOM_MESSAGE, MAX_ID, "CUSTOM. 뒤에 영문 대문자로 시작하는 이름을 입력하세요.");
            var content = message(input, true, List.of());
            input.finish();
            return save(actor, ConfigurationChange.create(CatalogContributor.MESSAGES, id,
                    new MessageDocument(content.name(), content.text(), content.enabled(), false, List.of())),
                    describe(AuditEntry.of(AuditAction.SAVE, CatalogContributor.MESSAGES.menu(), null, id).summary("공통 메시지 등록"),
                            null, content));
        });
    }

    /** 메시지의 이름·문구·사용 여부를 고친다. 바꿔 넣는 자리는 등록할 때 정한 것을 모두 써야 한다. */
    public Result editMessage(String id, long revision, Map<String, Object> body) {
        return guard.changeObject(MESSAGE_EDIT, actor -> {
            var stored = reader.latest(actor.environment(), CatalogContributor.MESSAGES, id).orElseThrow(SafeFailure::missing);
            actor.requireObject(MESSAGE_EDIT, stored.id());
            var before = stored.document();
            var input = InputDocument.of(body);
            var content = message(input, before.enabled(), before.variables());
            status(actor, stored.id(), "common-messages:status", input, before.locked(), before.enabled(), content.enabled());
            input.finish();
            return save(actor, ConfigurationChange.edit(CatalogContributor.MESSAGES, id, revision,
                    new MessageDocument(content.name(), content.text(), content.enabled(), before.locked(), before.variables())),
                    describe(AuditEntry.of(AuditAction.SAVE, CatalogContributor.MESSAGES.menu(), stored.id(), id)
                            .summary("공통 메시지 수정"), new CatalogRow.Content(before.name(), before.text(), before.enabled()), content));
        });
    }

    private static CatalogRow.Content content(InputDocument input, boolean enabled) {
        return new CatalogRow.Content(input.text("name", 80), input.optionalNote("text", 1000), input.flag("enabled", enabled));
    }

    private static CatalogRow.Content message(InputDocument input, boolean enabled, List<String> variables) {
        String name = input.text("name", 80);
        String text = input.note("text", 1000);
        String problem = text == null ? null : MessageContributor.problem(text, variables);
        if (problem != null) {
            input.reject("text", problem);
        }
        return new CatalogRow.Content(name, text, input.flag("enabled", enabled));
    }

    /** 사용 여부는 등록·수정과 다른 권한이다. 프로그램이 쓰는 항목은 권한이 있어도 중지하지 않는다. */
    private static void status(ManagementActor actor, UUID object, String permission, InputDocument input, boolean locked, boolean before,
                               boolean after) {
        if (before == after) {
            return;
        }
        actor.requireObject(permission, object);
        if (locked) {
            input.reject("enabled", "프로그램이 쓰는 항목은 사용 중지할 수 없습니다.");
        }
    }

    private static AuditEntry describe(AuditEntry entry, CatalogRow.Content before, CatalogRow.Content after) {
        return entry.change("name", before == null ? null : before.name(), after.name())
                .change("text", before == null ? null : before.text(), after.text())
                .change("enabled", before == null ? null : before.enabled(), after.enabled());
    }

    private Result save(ManagementActor actor, ConfigurationChange<?> change, AuditEntry entry) {
        var receipt = authority.apply(actor, null, List.of(change));
        if (receipt.changed()) {
            audit.record(actor, entry.linked(null, null, receipt.deployment()));
        }
        return new Result(receipt.items().getFirst().revision(), receipt.changed(), receipt.deployment());
    }

    /**
     * 저장 결과다.
     *
     * @param revision 저장된 변경 번호
     * @param changed 바뀐 내용이 있었는지
     * @param deployment 적용 작업. 바뀐 내용이 없으면 null이다
     */
    public record Result(long revision, boolean changed, UUID deployment) {}
}
