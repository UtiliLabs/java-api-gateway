package io.utililabs.jag.shared;

import java.time.ZoneOffset;
import java.util.HashSet;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 시각 예약·짧은 순번·형식 복원 중 중복과 길이 경계를 통합 시험에서 검증한다. */
class GidFormatTest {
    @Test
    void formatsShareOneReservation() {
        var ids=new TransactionIdGenerator("JAG-01",0,ZoneOffset.UTC,1000,()->1000,n->n+60000);
        var standard=new GidFormat("JAG0000001","{yyyyMMddHHmmssSSS}{CODE}{SEQ:5}",1);
        ids.configureGid(standard);
        var first=ids.issue();
        assertEquals("19700101000001000-JAG-01-00000",first.transaction());
        assertEquals("19700101000001000JAG000000100001",first.gid());
        ids.configureGid(new GidFormat("PAY001","{yyMMddHHmmssSSS}{CODE}{SEQ:4}",2));
        var seen=new HashSet<String>();
        for (int i=0;i<2001;i++) {
            var issued=ids.issue();
            assertEquals(25,issued.gid().length());
            assertTrue(seen.add(issued.gid()));
        }
        ids.configureGid(standard);
        assertNotEquals(first.gid(),ids.issue().gid());
    }

    @Test
    void rejectAmbiguousOrOverlongFormat() {
        String template="{yyyyMMddHHmmssSSS}{CODE}{SEQ:5}";
        assertThrows(IllegalArgumentException.class,()->new GidFormat("TEST",template+"{CODE}",1));
        assertThrows(IllegalArgumentException.class,()->new GidFormat("TEST",template+"X".repeat(75),1));
        assertThrows(IllegalArgumentException.class,()->new GidFormat("TEST","{CODE}{SEQ:2}",1));
    }
}
