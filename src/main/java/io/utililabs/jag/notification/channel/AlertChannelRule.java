package io.utililabs.jag.notification.channel;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.shared.*;
import org.jspecify.annotations.NonNull;

/** 그룹과 채널은 소유 화면의 보호 입력만 허용한다. 엑셀과 설정 이관에서 주소를 받지 않는다. */
public final class AlertChannelRule implements ConfigurationImportRule<@NonNull AlertDestination> {
    private final AlertMembers members;

    /** 편집 전후의 내부 수신자 범위를 한 트랜잭션에서 대조한다. */
    public AlertChannelRule(AlertMembers members) { this.members=members; }

    @Override public ConfigurationType<@NonNull AlertDestination> type() { return AlertDestination.TYPE; }

    @Override public void checkForm(ManagementActor actor,String code,@NonNull AlertDestination doc,
                                    ConfigurationItem<@NonNull AlertDestination> before) {
        ConfigurationCode.require(code);
        if (doc instanceof AlertDestination.Group group) members.resolve(actor,group.members(),group.enabled());
        if (before==null) return;
        if (before.document() instanceof AlertDestination.Group group) members.resolve(actor,group.members(),false);
        if (before.document().getClass()!=doc.getClass()) throw SafeFailure.invalid("code","그룹과 채널의 ID를 구분하세요.");
        if (before.document().enabled()!=doc.enabled()) actor.requireObject(type().menu()+":status",before.id());
    }

    @Override public void check(ManagementActor actor,String code,@NonNull AlertDestination doc,
                                ConfigurationItem<@NonNull AlertDestination> before) {
        throw SafeFailure.forbidden();
    }
}
