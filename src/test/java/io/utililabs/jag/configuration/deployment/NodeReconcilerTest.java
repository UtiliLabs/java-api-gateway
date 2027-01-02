package io.utililabs.jag.configuration.deployment;

import io.utililabs.jag.configuration.SnapshotResource;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

/** 준비 중단 시 뒤에서부터 자원을 회수하고, 하나가 실패해도 남은 자원을 정리해야 한다. */
class NodeReconcilerTest {
    @Test void discardAllOnFailure() {
        var released=new ArrayList<Integer>();
        NodeReconciler.discard(List.<SnapshotResource.Prepared>of(new Resource(1,released),new Resource(2,released),new Resource(3,released)));
        assertEquals(List.of(3,2,1),released);
    }

    private record Resource(int id,List<Integer> released) implements SnapshotResource.Prepared {
        @Override public void activate() { fail("취소된 자원 전환"); }

        @Override public void discard() {
            released.add(id);
            if (id==2) throw new IllegalStateException("회수 오류 주입");
        }
    }
}
