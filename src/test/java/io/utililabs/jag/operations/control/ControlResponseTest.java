package io.utililabs.jag.operations.control;

import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.operations.control.ControlResponse.Mode;
import io.utililabs.jag.shared.SafeFailure;
import java.util.Arrays;
import java.util.Map;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 차단 응답은 승인한 형식과 문자셋만 허용하고 잘못된 입력을 오류 원문에 담지 않는다. */
class ControlResponseTest {
    private final CodeBook codes=new CodeBook(Map.<String,CodeBook.Group>of(
            "CONTROL_RESPONSE",group("DEFAULT","CUSTOM"),
            "CONTENT_TYPE",group("JSON","TEXT","XML"),
            "CHARSET",group("UTF_8","US_ASCII")));

    private static CodeBook.Group group(String... values) {
        return CodeBook.Group.of(Arrays.stream(values).<CodeBook.Code>map(s->new CodeBook.Code(s,s,true)).toList());
    }

    @Test
    void emergencyPreviewDoesNotReusePlannedConfirmation() {
        var actor=new io.utililabs.jag.shared.ManagementActor(java.util.UUID.randomUUID(),"operator",
                java.util.UUID.randomUUID(),"TEST",java.util.Set.of("service-controls:operate"),"control");
        var all=new ControlTargets(ControlTargets.Kind.ALL,java.util.List.of());
        var standard=new ControlResponse(Mode.DEFAULT,null,null,null,null);
        var request=new ControlInspection.Emergency(all,"점검",standard);
        assertEquals(503,standard.effectiveStatus());
        assertEquals(429,new ControlResponse(Mode.CUSTOM,429,"TEXT","UTF_8","제한").effectiveStatus());
        assertThrows(SafeFailure.class,()->new ControlInspection.Emergency(all," ",standard));
        var evidence=ControlInspection.binding(actor,"EMERGENCY",request,"ALL","");
        assertNotEquals(evidence,ControlInspection.binding(actor,"PLANNED",request,"ALL",""));
        assertNotEquals(evidence,ControlInspection.binding(actor,"EMERGENCY",request,"ALL","overlap"));
    }

    @Test
    void validateTextAndRejectEncodingLoss() {
        var text=new ControlResponse(Mode.CUSTOM,503,"TEXT","UTF_8","시스템 점검");
        text.validate(codes);
        assertFalse(text.toString().contains("시스템 점검"));
        var lossy=new ControlResponse(Mode.CUSTOM,503,"TEXT","US_ASCII","시스템 점검");
        assertThrows(SafeFailure.class,()->lossy.validate(codes));
        assertThrows(SafeFailure.class,()->new ControlResponse(Mode.DEFAULT,503,null,null,null));
    }

    @Test
    void rejectAmbiguousJsonAndExternalXml() {
        var json=new ControlResponse(Mode.CUSTOM,503,"JSON","UTF_8","{\"state\":1,\"state\":2}");
        var xml=new ControlResponse(Mode.CUSTOM,503,"XML","UTF_8","<!DOCTYPE status><status>점검</status>");
        assertThrows(SafeFailure.class,()->json.validate(codes));
        assertThrows(SafeFailure.class,()->xml.validate(codes));
    }
}
