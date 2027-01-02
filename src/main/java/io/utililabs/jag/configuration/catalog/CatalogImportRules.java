package io.utililabs.jag.configuration.catalog;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.ConfigurationImportRule;
import io.utililabs.jag.configuration.ConfigurationItem;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.SafeFailure;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** 관리 화면으로 허용한 변경만 이관에도 허용한다. 잠금·변수·기존 코드 삭제는 파일로 바꿀 수 없다. */
@Configuration(proxyBeanMethods = false)
public class CatalogImportRules {
    @Bean
    ConfigurationImportRule<@NonNull CodeGroupDocument> codeImportRule() {
        return new ConfigurationImportRule<>() {
            @Override
            public ConfigurationType<@NonNull CodeGroupDocument> type() {
                return CatalogContributor.CODES;
            }

            @Override
            public void check(ManagementActor actor, String code, @NonNull CodeGroupDocument doc,
                              ConfigurationItem<@NonNull CodeGroupDocument> before) {
                if (doc.name()==null || doc.name().isBlank() || doc.name().length()>80 || doc.codes().isEmpty()
                        || doc.codes().size()>CommonCatalogService.MAX_CODES) throw invalid();
                if (before==null) {
                    if (doc.locked() || !CommonCatalogService.CUSTOM_GROUP.matcher(code).matches()) throw invalid();
                } else {
                    var old = before.document();
                    if (old.locked()!=doc.locked() || !old.name().equals(doc.name())
                            || old.locked() && old.codes().size()!=doc.codes().size()) throw invalid();
                    for (var previous : old.codes()) {
                        var next = doc.codes().stream().filter(c -> previous.code().equals(c.code())).findFirst()
                                .orElseThrow(CatalogImportRules::invalid);
                        if (next.enabled()!=previous.enabled()) {
                            if (old.locked()) throw invalid();
                            actor.requireObject("common-codes:status",before.id());
                        }
                    }
                }
                for (var entry : doc.codes()) {
                    if (entry.code()==null || !CommonCatalogService.CODE.matcher(entry.code()).matches()
                            || entry.name()==null || entry.name().isBlank() || entry.name().length()>80
                            || entry.description()!=null && entry.description().length()>1000) throw invalid();
                }
            }
        };
    }

    @Bean
    ConfigurationImportRule<@NonNull MessageDocument> messageImportRule() {
        return new ConfigurationImportRule<>() {
            @Override
            public ConfigurationType<@NonNull MessageDocument> type() {
                return CatalogContributor.MESSAGES;
            }

            @Override
            public void check(ManagementActor actor,String code,@NonNull MessageDocument doc,ConfigurationItem<@NonNull MessageDocument> before) {
                if (doc.name()==null || doc.name().isBlank() || doc.name().length()>80 || doc.text()==null
                        || doc.text().isBlank() || doc.text().length()>1000
                        || MessageContributor.problem(doc.text(),doc.variables())!=null) throw invalid();
                if (before==null) {
                    if (doc.locked() || !doc.variables().isEmpty() || !CommonCatalogService.CUSTOM_MESSAGE.matcher(code).matches()) {
                        throw invalid();
                    }
                } else {
                    var old = before.document();
                    if (old.locked()!=doc.locked() || !old.variables().equals(doc.variables())) throw invalid();
                    if (old.enabled()!=doc.enabled()) {
                        if (old.locked()) throw invalid();
                        actor.requireObject("common-messages:status",before.id());
                    }
                }
            }
        };
    }

    private static SafeFailure invalid() {
        return SafeFailure.invalid("document","공통 코드·메시지 입력값과 변경할 수 없는 항목을 확인하세요.");
    }
}
