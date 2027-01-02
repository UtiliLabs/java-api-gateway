package io.utililabs.jag.bootstrap.setup;

import org.jspecify.annotations.NonNull;
import static java.util.Objects.requireNonNull;
import io.utililabs.jag.adapter.AdapterDocument;
import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.adapter.HttpServerChannel;
import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.configuration.InstallationFinding;
import io.utililabs.jag.configuration.TrialDrafts;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import javax.sql.DataSource;
import tools.jackson.databind.json.JsonMapper;

/** 시험 설치에서만 WAR 외부의 배포 예제를 읽는다. 예시의 실제 업무망 주소나 관리 포트를 열지 않는다. */
final class TrialHttpPlan {
    private static final String SHA256 = "7175a42d65bcafed3171d84aa3d67258d04cca7d35a865b52cad15ec79501266";
    private static final int BODY_BYTES = 1024 * 1024;
    private final Map<String, List<AdapterDocument.Channel>> adapters = new LinkedHashMap<>();
    private final Map<String, TradeDocument> trades = new LinkedHashMap<>();
    private final Map<String, TradeDocument.ChannelRef> channels = new LinkedHashMap<>();

    /** 설치 변경 전에 배포본과 매핑을 확인한다. 줄바꿈은 Git 체크아웃 방식에 영향을 받지 않는다. */
    static TrialHttpPlan read() {
        var path = Path.of("docs", "examples", "quickstart-http.json");
        try (var input = Files.newInputStream(path)) {
            var bytes = input.readNBytes(256 * 1024 + 1);
            var json = new String(bytes, StandardCharsets.UTF_8).replace("\r\n", "\n");
            var hash = MessageDigest.getInstance("SHA-256").digest(json.getBytes(StandardCharsets.UTF_8));
            if (!SHA256.equals(HexFormat.of().formatHex(hash))) throw new IOException();
            return new TrialHttpPlan(JsonMapper.shared().readValue(json, Examples.class));
        } catch (IOException | NoSuchAlgorithmException | RuntimeException invalid) {
            throw new SetupRefused("TRIAL_HTTP_INVALID", "배포 루트에서 같은 버전의 docs/examples/quickstart-http.json을 확인하십시오.");
        }
    }

    private TrialHttpPlan(Examples data) {
        for (var source : data.sources()) {
            // 예시 포트는 표시용 초안이다. 사용 전에 설치된 업무 Connector와 일치시켜야 한다.
            put(source.id(), new HttpServerChannel(key(source.id()), source.name(), false, "127.0.0.1",
                    source.examplePort(), "HTTPS", "NONE", "HTTP1", BODY_BYTES, 8192, List.of()));
        }
        for (var target : data.targets()) {
            var endpoint = new HttpClientChannel.Endpoint(UUID.nameUUIDFromBytes(target.id().getBytes(StandardCharsets.UTF_8)),
                    false, URI.create("https://127.0.0.1:18443"), 1, 1);
            put(target.id(), new HttpClientChannel(key(target.id()), target.name(), false,
                    HttpClientChannel.Balance.ROUND_ROBIN, 1000, target.timeoutMillis(), target.timeoutMillis(),
                    250, 4, List.<HttpClientChannel.Endpoint>of(endpoint)));
        }
        for (var row : data.trades()) {
            var doc = new TradeDocument(row.name(), false, row.sources().stream().map(channels::get).toList(),
                    channels.get(row.target()), row.path(), Set.of(row.method()), row.destination(),
                    row.transfer(), BODY_BYTES, BODY_BYTES, row.timeoutMillis());
            doc.validatePaths();
            if (trades.putIfAbsent(row.id(), doc) != null) throw new IllegalArgumentException();
        }
        if (data.sources().size() != 10 || data.targets().size() != 30 || trades.size() != 30) {
            throw new IllegalArgumentException();
        }
    }

    private static String key(String id) {
        return id.substring(id.lastIndexOf('-') + 1);
    }

    private void put(String id, AdapterDocument.Channel channel) {
        var adapter = id.substring(0, id.lastIndexOf('-'));
        var ref = new TradeDocument.ChannelRef(adapter, channel.key());
        if (channels.putIfAbsent(id, ref) != null) throw new IllegalArgumentException();
        adapters.computeIfAbsent(adapter, _ -> new ArrayList<>()).add(channel);
    }

    /** 최초 계정·설치 표시와 같은 트랜잭션에서만 후보를 저장한다. */
    void install(@NonNull DataSource source, DeploymentEnvironment environment) {
        var drafts = new TrialDrafts(source, environment, List.of(AdapterDocument.TYPE, TradeDocument.TYPE));
        adapters.forEach((code, list) -> drafts.add(AdapterDocument.TYPE, code,
                new AdapterDocument(list.getFirst().name(), false, AdapterDocument.Protocol.HTTP, list)));
        trades.forEach((code, doc) -> drafts.add(TradeDocument.TYPE, code, requireNonNull(doc)));
    }

    /** commit이 확인된 뒤 사람과 JSON 호출자에게 같은 식별자·상태를 제공한다. */
    void describe(SetupReport report) {
        report.add(InstallationFinding.passed("TRIAL_HTTP_CHANNELS", "DRAFT 수신 10 · 송신 30 · 격리 대상 https://127.0.0.1:18443 · "
                + String.join(", ", channels.keySet())));
        report.add(InstallationFinding.passed("TRIAL_HTTP_TRADES", "DRAFT 거래 30 · " + String.join(", ", trades.keySet())));
    }

    private record Examples(List<Source> sources, List<Target> targets, List<Trade> trades) {}
    private record Source(String id, String name, int examplePort) {}
    private record Target(String id, String name, int timeoutMillis) {}
    private record Trade(String id, String name, String method, String path, String target, String destination,
                         List<String> sources, int timeoutMillis, TradeDocument.Transfer transfer) {}
}
