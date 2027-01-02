package io.utililabs.jag.configuration;

import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 이 인스턴스가 새 요청을 받아도 되는지 모은다. 설정 적재, 등록, 거래 기록처럼 서로 다른 모듈이 막는 이유를 올리고 내린다.
 * 이유가 하나라도 있으면 준비되지 않은 상태이며 로드밸런서와 화면이 같은 결과를 본다.
 */
public final class NodeReadiness {
    /** 설정을 아직 적재하지 못했다. 기동할 때부터 적재를 마칠 때까지 막는다. */
    public static final String CONFIGURATION = "CONFIGURATION";
    /** 등록이 끝나지 않았거나 다른 기동이 같은 인스턴스 ID를 쓴다. */
    public static final String MEMBERSHIP = "MEMBERSHIP";
    /** 업무 유입만 중지하고 관리 화면과 이미 수신한 업무는 유지한다. */
    public static final String DRAINING = "DRAINING";
    private final Map<String, String> causes = new ConcurrentHashMap<>();
    private volatile boolean authorityAvailable = true;
    private final java.util.concurrent.atomic.AtomicLong authorityLoss = new java.util.concurrent.atomic.AtomicLong();

    /** DB가 재연결된 뒤에도 단절 전에 얻은 거래 허용을 구별한다. */
    public long authorityLoss() {
        return authorityLoss.get();
    }

    /** 설정을 적재하기 전에는 준비되지 않은 상태로 시작한다. */
    public NodeReadiness() {
        causes.put(CONFIGURATION, "설정을 적재하고 있습니다.");
    }

    /** 새 요청을 막는 이유를 올린다. 같은 원인을 다시 올리면 설명만 바뀐다. 설명은 운영자에게 보인다. */
    public void block(String cause, String reason) {
        causes.put(cause, reason);
    }

    /** 해소된 이유를 내린다. */
    public void clear(String cause) {
        causes.remove(cause);
    }

    /** 막는 이유가 없으면 참이다. */
    public boolean ready() {
        return causes.isEmpty();
    }

    /** 관리 DB 접속 상태다. 일시 장애가 발생해도 이미 적용한 거래 설정은 유지한다. */
    public void authorityAvailable(boolean available) {
        authorityAvailable = available;
        if (!available) authorityLoss.incrementAndGet();
    }

    /** 관리 기능은 권위 DB·기동 소유권·설정 적재가 필요하다. 업무 유입 중지는 관리 기능에 영향을 주지 않는다. */
    public boolean manageable() {
        return authorityAvailable && !causes.containsKey(CONFIGURATION) && !causes.containsKey(MEMBERSHIP);
    }

    /** 막는 이유를 원인 코드 순서로 돌려준다. */
    public List<String> reasons() {
        return new TreeMap<>(causes).entrySet().stream().map(cause -> cause.getKey() + ": " + cause.getValue()).toList();
    }
}
