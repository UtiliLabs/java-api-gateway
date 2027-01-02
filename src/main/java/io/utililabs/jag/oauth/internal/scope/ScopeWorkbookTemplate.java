package io.utililabs.jag.oauth.internal.scope;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.configuration.*;
import io.utililabs.jag.oauth.OAuthPolicyDocument;
import io.utililabs.jag.oauth.ScopeDocument;
import io.utililabs.jag.shared.*;
import java.util.*;
import static io.utililabs.jag.configuration.SettingsTemplate.flag;

/** 서로 다른 인증 서버의 동일 Scope ID를 별도 행으로 처리한다. 거래에 대한 실제 Client 권한은 취급하지 않는다. */
public final class ScopeWorkbookTemplate implements SettingsTemplate<@NonNull ScopeDocument> {
    private static final @NonNull Column ID=new Column("id","Scope ID",28);
    private static final @NonNull Column SERVER=new Column("server","인증 서버 ID",26);
    private static final List<Tab> TABS=List.<Tab>of(
        new Tab("DATA","인증 서버 ID와 Scope ID를 함께 입력하세요. 서버와 Scope ID는 등록한 후 변경할 수 없습니다.",
            List.<Column>of(ID,SERVER,new Column("name","Scope 이름",32),new Column("description","설명",48),
                    new Column("enabled","사용 여부",15)),
            List.of("orders.read","ATH-COM-001","주문 조회","주문 상태 확인","미사용"),
            Set.of("server","id"),Set.of("description")),
        new Tab("API_REF","허용 가능한 거래마다 한 행입니다. 처음 등록할 때 비우면 호출을 허용하지 않습니다.",
            List.<Column>of(ID,SERVER,new Column("trade","거래 ID",28),new Column("object","거래 객체 ID",39),
                    new Column("version","거래 변경 번호",22,true)),
            List.of("orders.read","ATH-COM-001","TRX-ORD-0001","00000000-0000-0000-0000-000000000001","1"),
            Set.of("id","server","trade","object"),Set.of(),List.of("trade")));
    private final ScopeQuery query;
    private final ConfigurationAuthority authority;
    private final ConfigurationSnapshot snapshot;
    private final ManagementActor actor;

    /** 공유 정의에는 요청이나 세대별 상태를 보관하지 않는다. */
    @org.springframework.beans.factory.annotation.Autowired
    public ScopeWorkbookTemplate(ScopeQuery query,ConfigurationAuthority authority) {
        this(query,authority,null,null);
    }

    private ScopeWorkbookTemplate(ScopeQuery query,ConfigurationAuthority authority,
                                  ConfigurationSnapshot snapshot,ManagementActor actor) {
        this.query=query;
        this.authority=authority;
        this.snapshot=snapshot;
        this.actor=actor;
    }

    @Override public SettingsTemplate<@NonNull ScopeDocument> forWorkbook(ManagementActor actor) {
        return new ScopeWorkbookTemplate(query,authority,authority.operating(actor),actor);
    }
    @Override public ConfigurationType<@NonNull ScopeDocument> type() { return ScopeDocument.TYPE; }
    @Override public String title() { return "Scope 관리"; }
    @Override public List<Tab> tabs() { return TABS; }

    @Override public String parentKey(Row row) {
        var server=row.get("server");
        var id=row.get("id");
        return server.isBlank() || id.isBlank()?"":server.length()+":"+server+id;
    }

    private UUID issuer(Row row) {
        var server=snapshot.find(OAuthPolicyDocument.SERVER,row.required("server"))
                .filter(i->i.document().enabled() && actor.scope("auth-policies:view").allows(i.id()))
                .orElseThrow(()->row.error("server","선택 가능한 활성 인증 서버를 확인하세요."));
        return server.id();
    }

    @Override public String storageCode(Row row) {
        try { return ScopeReference.key(issuer(row),row.required("id")); }
        catch (IllegalArgumentException invalid) { throw row.error("id","Scope ID 형식을 확인하세요."); }
    }

    @Override public List<Selection<@NonNull ScopeDocument>> select(ManagementActor actor,ObjectAccess scope,
            Map<String,List<String>> filters,int limit) {
        return query.select(actor,scope,filters,limit).items().stream().map(row->
                new Selection<>(type(),ScopeReference.key(row.serverId(),row.code()))).toList();
    }

    @Override public Map<String,List<List<String>>> flatten(String id,@NonNull ScopeDocument scope) {
        var data=List.of(scope.scope(),scope.server(),scope.name(),Objects.toString(scope.description(),""),flag(scope.enabled()));
        var refs=new ArrayList<List<String>>();
        for (var code:scope.trades()) {
            var trade=snapshot.find(ConfigurationKind.TRADE,code).orElseThrow(SafeFailure::missing);
            actor.requireObject("apis:view",trade.id());
            refs.add(List.of(scope.scope(),scope.server(),code,trade.id().toString(),Long.toString(trade.revision())));
        }
        return Map.of("DATA",List.of(data),"API_REF",List.copyOf(refs));
    }

    @Override public @NonNull ScopeDocument assemble(Row parent,Map<String,List<Row>> children) {
        var codes=new LinkedHashSet<String>();
        for (var row:children.getOrDefault("API_REF",List.of())) {
            var code=row.required("trade");
            var trade=snapshot.find(ConfigurationKind.TRADE,code)
                    .filter(i->i.document().enabled() && actor.scope("apis:view").allows(i.id()))
                    .orElseThrow(()->row.error("trade","조회 가능한 활성 거래를 선택하세요."));
            if (!trade.id().toString().equals(row.required("object")) ||
                    !Long.toString(trade.revision()).equals(row.required("version")))
                throw row.error("version","거래 객체와 적용 버전을 다시 확인하세요.");
            if (!codes.add(code)) throw row.error("trade","같은 Scope에 거래가 중복되었습니다.");
        }
        var description=parent.get("description");
        return new ScopeDocument(issuer(parent),parent.required("server"),parent.required("id"),
                parent.required("name"),description.isBlank()?null:description,parent.flag("enabled"),List.copyOf(codes));
    }
}
