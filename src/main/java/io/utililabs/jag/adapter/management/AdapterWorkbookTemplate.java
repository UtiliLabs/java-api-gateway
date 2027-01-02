package io.utililabs.jag.adapter.management;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.adapter.*;
import io.utililabs.jag.configuration.ConfigurationType;
import io.utililabs.jag.configuration.TraceBinding;
import io.utililabs.jag.configuration.SettingsTemplate;
import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import java.net.URI;
import java.util.*;
import static io.utililabs.jag.configuration.SettingsTemplate.flag;

/** 통신 설정의 순서와 수신·송신별 필드를 보존한다. 서버 주소마다 별도 행을 둔다. */
public final class AdapterWorkbookTemplate implements SettingsTemplate<@NonNull AdapterDocument> {
    private final AdapterManagementQuery query;
    private static final @NonNull Column ID = new Column("id","Adapter ID",25);
    private static final @NonNull Column KEY = new Column("key","통신 설정 키",24);
    private static final @NonNull Column ENABLED = new Column("enabled","사용 여부",15);
    private static final List<Tab> TABS = List.<Tab>of(
        new Tab("DATA","Adapter당 한 행입니다. 사용 여부와 대시보드 표시는 사용 또는 미사용으로 입력합니다.",List.<Column>of(
            ID,new Column("name","Adapter 이름",32),ENABLED,new Column("protocol","프로토콜",18)),
            List.of("ADH-0010","주문 연계","사용","HTTP"),Set.of("id"),Set.of()),
        new Tab("CHANNEL","통신 설정별로 작성합니다. SERVER는 SERVER 시트, CLIENT는 CLIENT 시트에 상세를 작성하세요.",List.<Column>of(
            ID,KEY,new Column("name","통신 설정 이름",32),new Column("function","기능",16),ENABLED,new Column("dashboard","대시보드 표시",18)),
            List.of("ADH-0010","out","주문 송신","CLIENT","사용","사용"),Set.of("id","key"),Set.of()),
        new Tab("SERVER","등록된 수신 포트와 일치해야 합니다. 네트워크는 쉼표로 구분하며 CLEAR는 IP 제한을 해제합니다.",List.<Column>of(
            ID,KEY,new Column("host","호스트",34),new Column("port","포트",12,true),new Column("scheme","프로토콜",15),
            new Column("certificate","Client 인증서",22),new Column("version","HTTP 버전",16),
            new Column("body","본문 상한(바이트)",24,true),new Column("header","헤더 상한(바이트)",24,true),
            new Column("networks","허용 네트워크",46)),
            List.of("ADH-0001","in","localhost","8443","HTTPS","REQUIRED","HTTP1","65536","4096","127.0.0.1/32"),
            Set.of("id","key"),Set.of("networks")),
        new Tab("TRACE","수신 설정의 추출 항목을 GID, EID 또는 INFO1~INFO5에 연결합니다. OFF 미수집, MASKED 마스킹, PLAIN 원문입니다. GID와 EID는 마스킹할 수 없습니다. GID 행 생략은 공통 순서 상속, 항목을 비운 GID·OFF 단일 행은 JAG 자동 발급입니다.",List.<Column>of(
            ID,KEY,new Column("rank","순위",12,true),new Column("item","추출 항목 ID",32),
            new Column("field","저장 열",16),new Column("storage","저장 방식",20)),
            List.of("ADH-0001","in","1","GLOBAL_ID","GID","PLAIN"),Set.of("id","key","item","field"),Set.of()),
        new Tab("CLIENT","송신 설정당 한 행입니다. 분산 방식은 ROUND_ROBIN 또는 FAILOVER입니다. 대상은 ENDPOINT에서 지정합니다.",List.<Column>of(
            ID,KEY,new Column("balance","분산 방식",22),new Column("connect","연결(ms)",18,true),new Column("read","읽기(ms)",18,true),
            new Column("total","전체(ms)",18,true),new Column("wait","풀 대기(ms)",18,true),new Column("connections","서버당 연결 수",22,true)),
            List.of("ADH-0010","out","ROUND_ROBIN","500","2000","3000","100","8"),Set.of("id","key"),Set.of()),
        new Tab("ENDPOINT","송신 대상별 한 행입니다. 기존 대상 ID는 유지합니다. 신규 대상 ID는 비워도 됩니다.",List.<Column>of(
            ID,KEY,new Column("endpoint","대상 ID",42),ENABLED,new Column("base","기본 주소",56),
            new Column("priority","우선순위",18,true),new Column("weight","가중치",16,true)),
            List.of("ADH-0010","out","","사용","https://orders.example.invalid","0","1"),
            Set.of("id","key","endpoint"),Set.of()));

    /** 목록과 같은 조회기를 주입한다. */
    public AdapterWorkbookTemplate(AdapterManagementQuery query) { this.query=query; }
    @Override public ConfigurationType<@NonNull AdapterDocument> type() { return AdapterDocument.TYPE; }
    @Override public String title() { return query.title(); }
    @Override public List<Tab> tabs() { return TABS; }
    @Override public List<Selection<@NonNull AdapterDocument>> select(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> filters,int limit) {
        return query.select(actor,scope,filters,limit).items().stream().map(row->new Selection<>(type(),row.code())).toList();
    }
    @Override public Map<String,List<List<String>>> flatten(String id,@NonNull AdapterDocument doc) {
        var rows = new LinkedHashMap<String,List<List<String>>>();
        for (var tab : TABS) rows.put(tab.name(),new ArrayList<>());
        rows.get("DATA").add(List.of(id,doc.name(),flag(doc.enabled()),doc.protocol().name()));
        for (var channel : doc.channels()) {
            String key=channel.key();
            rows.get("CHANNEL").add(List.of(id,key,channel.name(),channel instanceof HttpServerChannel ? "SERVER" : "CLIENT",
                    flag(channel.enabled()),flag(!doc.dashboardHidden().contains(key))));
            if (channel instanceof HttpServerChannel s) {
                int position=0;
                for (var binding:s.traceBindings()) {
                    rows.get("TRACE").add(List.of(id,key,Integer.toString(++position),binding.item(),
                            binding.field().name(),binding.storage().name()));
                }
                rows.get("SERVER").add(List.of(id,key,s.host(),String.valueOf(s.port()),s.scheme(),s.clientCertificate(),
                        s.httpVersion(),String.valueOf(s.maxBodyBytes()),String.valueOf(s.maxHeaderBytes()),String.join(",",s.allowedNetworks())));
            } else if (channel instanceof HttpClientChannel c) {
                rows.get("CLIENT").add(List.of(id,key,c.balance().name(),String.valueOf(c.connectMillis()),String.valueOf(c.readMillis()),
                        String.valueOf(c.totalMillis()),String.valueOf(c.poolWaitMillis()),String.valueOf(c.connectionsPerServer())));
                for (var e : c.endpoints()) rows.get("ENDPOINT").add(List.of(id,key,e.id().toString(),flag(e.enabled()),
                        e.base().toString(),String.valueOf(e.priority()),String.valueOf(e.weight())));
            }
        }
        return rows;
    }

    @Override public @NonNull AdapterDocument assemble(Row parent,Map<String,List<Row>> children) {
        var channels = new ArrayList<AdapterDocument.Channel>();
        var hidden = new ArrayList<String>();
        var details = new HashMap<String,Row>();
        for (String sheet : List.of("SERVER","CLIENT")) {
            for (var row : children.getOrDefault(sheet,List.of())) {
                if (details.put(row.required("key"),row)!=null) throw row.error("key","통신 상세가 중복되었습니다.");
            }
        }
        var traces=new HashMap<String,SortedMap<Integer,TraceBinding>>();
        for (var row:children.getOrDefault("TRACE",List.of())) {
            var key=row.required("key");
            if (!details.containsKey(key) || !"SERVER".equals(details.get(key).sheet()))
                throw row.error("key","수신 설정 키를 선택하세요.");
            var rank=row.integer("rank");
            var byRank=traces.computeIfAbsent(key,_->new TreeMap<>());
            if (rank<1 || byRank.containsKey(rank)) throw row.error("rank","양의 정수로 중복 없이 입력하세요.");
            try {
                byRank.put(rank,new TraceBinding(row.get("item"),row.choice("field",TraceBinding.Field.class),
                        row.choice("storage",TraceBinding.Storage.class)));
            } catch (IllegalArgumentException invalid) {
                throw row.error("storage","저장 열과 저장 방식 조합을 확인하세요.");
            }
        }
        var endpoints = new HashMap<String,List<HttpClientChannel.Endpoint>>();
        for (var row : children.getOrDefault("ENDPOINT",List.of())) {
            String key = row.required("key");
            var detail = details.get(key);
            if (detail==null || !"CLIENT".equals(detail.sheet())) throw row.error("key","송신 통신 설정을 찾을 수 없습니다.");
            var list = endpoints.computeIfAbsent(key,_ -> new ArrayList<>());
            // 검증과 저장에서 같은 빈 ID를 동일하게 해석한다. 파일은 서버 저장 전에만 변환한다.
            try {
                UUID endpoint = row.get("endpoint").isBlank()
                        ? endpointId(parent.required("id"),key,row.required("base"))
                        : endpointUuid(row);
                list.add(new HttpClientChannel.Endpoint(endpoint,row.flag("enabled"),URI.create(row.required("base")),
                        row.integer("priority"),row.integer("weight")));
            } catch (IllegalArgumentException e) { throw row.error("base","대상 ID, 주소와 우선순위·가중치를 확인하세요."); }
        }
        for (var row : children.getOrDefault("CHANNEL",List.of())) {
            String key = row.required("key");
            var detail = details.remove(key);
            if (detail==null || !detail.sheet().equals(row.required("function")))
                throw row.error("key","같은 키와 기능의 통신 상세 한 행이 필요합니다.");
            if (!row.flag("dashboard")) hidden.add(key);
            channels.add(channel(row,detail,endpoints.getOrDefault(key,List.of()),
                    traces.containsKey(key)?List.copyOf(traces.get(key).values()):List.of()));
        }
        if (!details.isEmpty()) throw details.values().iterator().next().error("key","CHANNEL 시트에 없는 통신 설정입니다.");
        return new AdapterDocument(parent.required("name"),parent.flag("enabled"),
                parent.choice("protocol",AdapterDocument.Protocol.class),channels,hidden);
    }

    private static UUID endpointUuid(Row row) {
        try {
            var value=row.required("endpoint");
            var parsed=UUID.fromString(value);
            if (!parsed.toString().equalsIgnoreCase(value)) throw new IllegalArgumentException();
            return parsed;
        } catch (IllegalArgumentException e) {
            throw row.error("endpoint","대상 ID 형식을 확인하세요. 신규 대상은 비워도 됩니다.");
        }
    }

    private static UUID endpointId(String adapter,String key,String base) {
        try {
            var bytes = (adapter+"\n"+key+"\n"+base).getBytes(java.nio.charset.StandardCharsets.UTF_8);
            var hash = java.nio.ByteBuffer.wrap(java.security.MessageDigest.getInstance("SHA-256").digest(bytes));
            return new UUID((hash.getLong() & 0xffffffffffff0fffL) | 0x8000L,
                    (hash.getLong() & 0x3fffffffffffffffL) | 0x8000000000000000L);
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static AdapterDocument.Channel channel(Row row,Row detail,List<HttpClientChannel.Endpoint> endpoints,
                                                  List<TraceBinding> traces) {
        String key=row.required("key"), name=row.required("name");
        try {
            if ("SERVER".equals(detail.sheet())) {
                String networks=detail.get("networks");
                return new HttpServerChannel(key,name,row.flag("enabled"),detail.required("host"),detail.integer("port"),
                        detail.required("scheme"),detail.required("certificate"),detail.required("version"),
                        detail.bytes("body"),detail.integer("header"),networks.isBlank()?List.of():
                                Arrays.stream(networks.split(",",-1)).map(text -> text.strip()).toList(),traces);
            }
            return new HttpClientChannel(key,name,row.flag("enabled"),detail.choice("balance",HttpClientChannel.Balance.class),
                    detail.integer("connect"),detail.integer("read"),detail.integer("total"),detail.integer("wait"),
                    detail.integer("connections"),endpoints);
        } catch (IllegalArgumentException error) { throw detail.error("key","통신 방식과 시간·용량 및 대상 설정을 확인하세요."); }
    }
}
