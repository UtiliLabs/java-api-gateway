package io.utililabs.jag.gateway.authorization;

import io.utililabs.jag.apicatalog.TradeAccess;
import io.utililabs.jag.apicatalog.TradeDocument.ChannelRef;
import io.utililabs.jag.configuration.ActiveConfiguration;
import io.utililabs.jag.configuration.NodeIdentity;
import io.utililabs.jag.configuration.NodeReadiness;
import io.utililabs.jag.configuration.SecurityAuthorityObserver;
import io.utililabs.jag.keymaterial.InboundCertificate;
import java.security.GeneralSecurityException;
import java.security.cert.X509Certificate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

/** 대조 스레드가 단일 권한 집합을 게시한다. 업무 요청과 송신 직전에는 메모리의 현재 세대만 사용한다. */
public final class CertificateTradeAccess implements TradeAccess, SecurityAuthorityObserver {
    private static final String BLOCK = "CLIENT_AUTHORITY";
    private record Key(UUID client, UUID version) {}
    private record View(UUID release, long checked, long revision, long loss, Map<String, CertificateIndex.Identity> identities,
                        Map<Key, List<ChannelPermission>> grants, long fence) {}
    private static final int MAX_PER_PAIR = 64;
    private final NodeReadiness readiness;
    private final ActiveConfiguration active;
    private final TradeAuthorityReader reader;
    private volatile View view;
    private boolean blockNode;
    private long fence;

    /** 노드 공통 대조 주기를 사용한다. 권한 대조 전에는 송신을 허용하지 않는다. */
    public CertificateTradeAccess(ActiveConfiguration active, NodeReadiness readiness, JdbcClient db,
                                  TransactionTemplate transaction) {
        this.active = active;
        this.readiness = readiness;
        reader = new TradeAuthorityReader(db, transaction);
    }

    /** 대조 실패 시 이전 허용 집합을 즉시 폐기한다. 잘못된 조건 한 건은 그 권한만 제외한다. */
    @Override
    public void observe(NodeIdentity node) {
        try {
            var snapshot = active.current();
            long start = System.nanoTime();
            var previous = view;
            long loss = readiness.authorityLoss();
            long known = usable(previous) && previous.release.equals(snapshot.release()) ? previous.revision : 0;
            var data = reader.read(node, snapshot, known);
            blockNode = data.choices().blockNode();
            // 같은 승인 집합과 같은 적용 버전이면 폐기 목록·인증서 검증 결과를 유효 구간 안에서만 공유한다.
            if (known == data.revision() && previous != null) {
                if (snapshot != active.current() || !usable(previous) || expired(start)) {
                    disconnected();
                    return;
                }
                view = new View(snapshot.release(), start, known, loss, previous.identities, previous.grants, fence);
                readiness.clear(BLOCK);
                return;
            }
            if (previous != null) view = null;
            var identities = CertificateIndex.build(snapshot, data, Instant.now());
            var byTrade = new HashMap<Key,List<ChannelPermission>>();
            int invalid = 0;
            var overflow = new java.util.HashSet<Key>();
            for (var grant : data.grants()) {
                try {
                    var entry = ChannelPermission.compile(grant.grant(), grant.approval(), grant.from(),
                            grant.until(), grant.channels(), grant.networks(), grant.conditions(), grant.callerChannel());
                    var key = new Key(grant.client(), grant.version());
                    var group = byTrade.computeIfAbsent(key, _ -> new ArrayList<>());
                    if (group.size() >= MAX_PER_PAIR) overflow.add(key);
                    else group.add(entry);
                } catch (IllegalArgumentException | tools.jackson.core.JacksonException malformed) {
                    invalid++;
                }
            }
            if (invalid > 0) LoggerFactory.getLogger(getClass()).warn("지원하지 않는 거래 권한 조건 {}건을 제외했습니다.", invalid);
            if (!overflow.isEmpty()) {
                // 일부 조건만 남기면 순서에 따라 결과가 바뀐다. 초과한 호출자와 거래 조합만 제외한다.
                overflow.forEach(byTrade::remove);
                LoggerFactory.getLogger(getClass()).warn("거래별 권한 상한 초과 {}건을 제외했습니다.", overflow.size());
            }
            byTrade.replaceAll((_,v) -> List.copyOf(v));
            if (loss != readiness.authorityLoss() || snapshot != active.current() || !readiness.manageable() || expired(start)) {
                disconnected();
                return;
            }
            view = new View(snapshot.release(), start, data.revision(), loss, identities, Map.copyOf(byTrade), fence);
            readiness.clear(BLOCK);
        } catch (RuntimeException unavailable) {
            disconnected();
            throw unavailable;
        }
    }

    /** 재접속 이후에도 이전 연결에서 얻은 송신 허용은 되살리지 않는다. */
    @Override
    public void disconnected() {
        view = null;
        fence++;
        if (blockNode) readiness.block(BLOCK, "Client 차단 상태를 확인하지 못했습니다.");
    }

    // 알림 연결 및 기동 소유권 검사에 더해, 대조 스레드 자체가 정지해도 허용이 남지 않도록 한다.
    private static boolean expired(long checked) {
        return System.nanoTime() - checked >= TimeUnit.SECONDS.toNanos(10);
    }

    private boolean usable(View current) {
        return current != null && current.loss == readiness.authorityLoss() && !expired(current.checked) && readiness.manageable()
                && current.release.equals(active.current().release());
    }

    /** 직접 HTTPS에서 확인한 인증서만 받는다. 인가가 끝난 뒤에는 공개 지문과 연결된 승인 ID만 보관한다. */
    @Override
    public Result decide(UUID version, ChannelRef source, String peer, X509Certificate certificate) {
        if (certificate == null) return Result.reject(Decision.UNAUTHENTICATED);
        var current = view;
        if (!usable(current)) return Result.reject(Decision.UNAVAILABLE);
        String fingerprint;
        try {
            fingerprint = InboundCertificate.fingerprint(certificate);
        } catch (GeneralSecurityException invalid) {
            return Result.reject(Decision.UNAUTHENTICATED);
        }
        var identity = current.identities.get(fingerprint);
        var now = Instant.now();
        if (identity == null || !identity.certificate().valid(now)) return Result.reject(Decision.UNAUTHENTICATED);
        var key = new Key(identity.client().id(), version);
        for (var grant : current.grants.getOrDefault(key, List.of())) {
            if (grant.permits(source, peer, now)) {
                var approval = grant.approval();
                long generation = current.fence;
                long loss = current.loss;
                return new Result(Decision.GRANTED, key.client,
                        () -> permits(generation, loss, key, identity, source, peer, approval),
                        new TradeAccess.Identity(identity.client().code(),Map.of()));
            }
        }
        return new Result(Decision.DENIED, key.client, null);
    }

    private boolean permits(long generation, long loss, Key key, CertificateIndex.Identity identity,
                            ChannelRef source, String peer, UUID approval) {
        var current = view;
        var now = Instant.now();
        if (!usable(current) || current.fence != generation || current.loss != loss || !identity.certificate().valid(now)
                || !identity.equals(current.identities.get(identity.certificate().fingerprint()))) return false;
        return current.grants.getOrDefault(key, List.of()).stream()
                .anyMatch(grant -> approval.equals(grant.approval()) && grant.permits(source, peer, now));
    }
}
