package io.utililabs.jag.oauth.internal.client;

import io.utililabs.jag.configuration.*;
import io.utililabs.jag.oauth.*;
import io.utililabs.jag.oauth.OAuthPolicyDocument.Grant;
import io.utililabs.jag.shared.*;
import java.util.*;
import org.jspecify.annotations.NonNull;
import static io.utililabs.jag.configuration.SettingsTemplate.flag;

/** Client 설정만 왕복한다. Secret과 실제 거래 권한, 차단 상태는 양식에 포함하지 않는다. */
public final class ClientWorkbookTemplate implements SettingsTemplate<@NonNull ClientDocument> {
    private static final @NonNull Column ID=new Column("id","Client ID",26);
    private static final List<Tab> TABS=List.<Tab>of(
        new Tab("DATA","신규는 미사용입니다. Access 정책을 생략하면 서버 기본 정책을 따릅니다. 인가 코드는 S256 고정입니다.",
            List.<Column>of(ID,new Column("name","Client 이름",32),new Column("type","Client 유형",22),
                    new Column("method","인증 방식",26),new Column("server","인증 서버 ID",26),
                    new Column("system","시스템 코드",22),new Column("channel","채널 코드",18),
                    new Column("policy","Access 정책 ID",26),new Column("idp","업무 IdP ID",26),
                    new Column("virtual","가상 응답 이용 코드",26),new Column("enabled","사용 여부",16)),
            List.of("CLI-ORD-001","주문 연계","CONFIDENTIAL","SECRET_BASIC","ATH-COM-001","ORD","API","","","DENY","미사용"),
            Set.of("id","type"),Set.of("policy","idp")),
        child("GRANT","허용 Grant","CLIENT_CREDENTIALS","허용할 Grant 코드를 한 행에 하나씩 입력하세요."),
        child("SCOPE_REF","Scope ID","orders.read","DATA에서 선택한 인증 서버의 활성 Scope만 지정하세요."),
        child("AUDIENCE","Audience 코드","jag-api","Access 정책에 등록된 Audience를 지정하세요."),
        child("NETWORK","허용 IP/CIDR","192.0.2.1/32","CONFIDENTIAL은 하나 이상의 허용 IP 또는 네트워크를 입력하세요."),
        child("REDIRECT","Redirect URI","https://example.invalid/callback","인가 코드 방식만 사용합니다. 와일드카드와 프래그먼트를 허용하지 않습니다."),
        child("CERT","호출자 인증서 ID","KEY-ORD-001","TLS_CLIENT_AUTH에서만 공개 인증서 참조를 지정하세요. 개인 키는 입력하지 않습니다."));

    private static Tab child(String name,String title,String example,String guide) {
        return new Tab(name,guide,List.<Column>of(ID,new Column("value",title,54)),
                List.of("CLI-ORD-001",example),Set.of("id","value"),Set.of());
    }

    private final ClientQuery query;
    private final ConfigurationAuthority authority;
    private final Map<String,UUID> issuers;

    /** 요청별 권한을 공유 인스턴스에 담지 않는다. */
    @org.springframework.beans.factory.annotation.Autowired
    public ClientWorkbookTemplate(ClientQuery query,ConfigurationAuthority authority) {
        this(query,authority,Map.of());
    }

    private ClientWorkbookTemplate(ClientQuery query,ConfigurationAuthority authority,Map<String,UUID> issuers) {
        this.query=query;
        this.authority=authority;
        this.issuers=issuers;
    }

    @Override public SettingsTemplate<@NonNull ClientDocument> forWorkbook(ManagementActor actor) {
        var access=actor.scope("auth-policies:view");
        var servers=new HashMap<String,UUID>();
        for (var server:authority.operating(actor).all(OAuthPolicyDocument.SERVER)) {
            if (server.document().enabled() && access.allows(server.id())) servers.put(server.code(),server.id());
        }
        return new ClientWorkbookTemplate(query,authority,Map.copyOf(servers));
    }

    @Override public ConfigurationType<@NonNull ClientDocument> type() { return ClientDocument.TYPE; }
    @Override public String title() { return "Client 관리"; }
    @Override public List<Tab> tabs() { return TABS; }
    @Override public List<Selection<@NonNull ClientDocument>> select(ManagementActor actor,ObjectAccess scope,
            Map<String,List<String>> filters,int limit) {
        return query.select(actor,scope,filters,limit).items().stream()
                .map(row->new Selection<>(type(),row.code())).toList();
    }

    private static List<List<String>> rows(String id,List<String> values) {
        return values.stream().map(value->List.of(id,value)).toList();
    }

    @Override public Map<String,List<List<String>>> flatten(String id,@NonNull ClientDocument doc) {
        var p=doc.registration();
        if (p==null) throw SafeFailure.forbidden();
        var data=List.of(id,doc.name(),p.type().name(),p.method().name(),p.server(),p.system(),p.channel(),
                Objects.toString(p.accessPolicy(),""),Objects.toString(p.identityProvider(),""),p.virtualUse().name(),flag(doc.enabled()));
        return Map.of("DATA",List.of(data),"GRANT",rows(id,p.grants().stream().map(g->g.name()).toList()),
                "SCOPE_REF",rows(id,p.scopes()),"AUDIENCE",rows(id,p.audiences()),"NETWORK",rows(id,p.networks()),
                "REDIRECT",rows(id,p.redirects()),"CERT",rows(id,doc.certificates()));
    }

    private static List<String> values(Map<String,List<Row>> children,String tab) {
        return children.getOrDefault(tab,List.of()).stream().map(row->row.required("value")).toList();
    }

    private static String optional(Row parent,String key) {
        return parent.get(key).isBlank()?null:parent.get(key);
    }

    @Override public @NonNull ClientDocument assemble(Row parent,Map<String,List<Row>> children) {
        var server=parent.required("server");
        var id=issuers.get(server);
        if (id==null) throw parent.error("server","조회할 수 있는 활성 인증 서버를 지정하세요.");
        var grants=children.getOrDefault("GRANT",List.of()).stream().<Grant>map(row->row.choice("value",Grant.class)).toList();
        var profile=new ClientRegistration(id,server,parent.choice("type",ClientRegistration.Type.class),
                parent.choice("method",ClientRegistration.Method.class),grants,parent.required("system"),parent.required("channel"),
                values(children,"NETWORK"),values(children,"SCOPE_REF"),values(children,"AUDIENCE"),
                optional(parent,"policy"),optional(parent,"idp"),values(children,"REDIRECT"),
                parent.choice("virtual",ClientRegistration.VirtualUse.class));
        return new ClientDocument(parent.required("name"),parent.flag("enabled"),values(children,"CERT"),profile);
    }
}
