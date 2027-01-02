package io.utililabs.jag.adapter.management;

import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.HttpServerChannel;
import io.utililabs.jag.configuration.ConfigurationCode;
import io.utililabs.jag.shared.SafeFailure;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 수신 주소·인증 선택과 설정 권한의 경계를 확인한다. 네트워크를 열지 않는다. */
class AdapterManagementServiceTest {
    private static AdapterDocument document(boolean enabled, String clientCertificate, String cidr) {
        var server = new HttpServerChannel("receive","업무 수신",enabled,"localhost",8443,"HTTPS",
                clientCertificate,"HTTP1",1048576,8192,List.of(cidr));
        return new AdapterDocument("수신",false,AdapterDocument.Protocol.HTTP,List.<AdapterDocument.Channel>of(server));
    }

    @Test
    void wholeAdapterStatusHasIndependentApproval() {
        var stopped=document(true,"REQUIRED","127.0.0.1/32");
        var started=new AdapterDocument(stopped.name(),true,stopped.protocol(),stopped.channels());
        assertTrue(AdapterDocument.TYPE.separateStatus());
        assertTrue(started.requiresStatus(stopped));
        assertTrue(stopped.requiresStatus(started));
        assertFalse(new AdapterDocument("변경",true,
                started.protocol(),started.channels()).requiresStatus(started));
    }

    @Test
    void dashboardSelectionDoesNotDisableChannel() {
        var original = document(true,"REQUIRED","127.0.0.1/32");
        assertTrue(original.dashboardHidden().isEmpty());
        var hidden = new AdapterDocument(original.name(),true,original.protocol(),original.channels(),List.of("receive"));
        assertEquals(original.channels(),hidden.channels());
        assertTrue(hidden.channels().getFirst().enabled());
        assertThrows(IllegalArgumentException.class, () -> new AdapterDocument(original.name(),true,
                original.protocol(),original.channels(),List.of("unknown")));
        assertThrows(IllegalArgumentException.class, () -> new AdapterDocument(original.name(),true,
                original.protocol(),original.channels(),List.of("receive","receive")));
    }

    @Test
    void validateClosedNetworkAndChannelStatus() {
        var allowed = document(true,"REQUIRED","127.0.0.1/32");
        AdapterManagementService.validate(allowed);
        assertThrows(SafeFailure.class,() -> AdapterManagementService.validate(document(true,"NONE","127.0.0.1")));
        assertThrows(SafeFailure.class,() -> AdapterManagementService.validate(document(true,"REQUIRED","127.0.0.1/33")));
        assertTrue(document(false,"REQUIRED","127.0.0.1").requiresStatus(allowed));
        assertFalse(allowed.requiresStatus(allowed));
        ConfigurationCode.require("custom.office_9");
        assertThrows(SafeFailure.class,() -> ConfigurationCode.require("team/adapter"));
    }
}
