package io.utililabs.jag.notification.channel;

import io.utililabs.jag.shared.SafeFailure;
import io.utililabs.jag.configuration.ConfigurationHead;
import io.utililabs.jag.configuration.ConfigurationItem;
import org.jspecify.annotations.NonNull;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import tools.jackson.databind.json.JsonMapper;
import static io.utililabs.jag.notification.channel.AlertDestination.*;
import static org.junit.jupiter.api.Assertions.*;

/** 최종 통합 시험에서 폐쇄망 그룹과 외부 채널 원점 경계를 확인한다. */
class AlertDestinationTest {
    @Test void dismissedReplacementKeepsOnlyOperatingAddress() {
        var id=UUID.randomUUID();
        var doc=new Channel("내부",true,Transport.WEBHOOK);
        var live=new ConfigurationItem<@NonNull AlertDestination>(id,UUID.randomUUID(),1,TYPE,"CH-A",doc,new byte[]{1},"a");
        var next=new ConfigurationItem<@NonNull AlertDestination>(id,UUID.randomUUID(),2,TYPE,"CH-A",doc,new byte[]{2},"b");
        var dismissed=new ConfigurationHead<>(next,true);
        assertSame(live,dismissed.baseline(live));
        assertNull(dismissed.baseline(null));
        assertFalse(dismissed.pending(live));
        assertTrue(new ConfigurationHead<>(next,false).pending(live));
        assertTrue(new ConfigurationHead<>(next,false).pending(null));
        assertFalse(new ConfigurationHead<>(live,false).pending(live));
    }

    @Test void internalOnly() {
        var member=UUID.randomUUID();
        var group=new Group("운영",true,"운영부",List.of(member),List.of());
        var json=JsonMapper.shared();
        assertTrue(group.links().isEmpty());
        assertEquals(group,json.readValue(json.writeValueAsBytes(group),AlertDestination.class));
        assertThrows(IllegalArgumentException.class,()->new Group("운영",true,"운영부",List.of(member,member),List.of()));
        assertThrows(IllegalArgumentException.class,()->new Group("운영",true,"운영부",List.of(),List.of()));
    }

    @Test void exactOriginOnly() {
        var env=new MockEnvironment();
        var isolated=new AlertAddresses(env);
        String endpoint="https://alerts.example.org/receive";
        assertThrows(SafeFailure.class,()->isolated.validate(Transport.WEBHOOK,endpoint));
        var permitted=new AlertAddresses(env.withProperty("jag.alert.origins","https://alerts.example.org:443"));
        permitted.validate(Transport.WEBHOOK,endpoint);
        for (String host:List.of("alerts.example.org:444","alerts.example.org.invalid","user@alerts.example.org")) {
            String address="https://"+host+"/receive";
            assertThrows(SafeFailure.class,()->permitted.validate(Transport.WEBHOOK,address));
        }
    }
}
