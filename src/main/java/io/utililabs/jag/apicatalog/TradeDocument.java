package io.utililabs.jag.apicatalog;

import org.jspecify.annotations.NonNull;
import io.utililabs.jag.shared.HttpPathTemplate;
import io.utililabs.jag.configuration.ConfigurationTopology;
import io.utililabs.jag.configuration.ConfigurationKind;
import io.utililabs.jag.configuration.ConfigurationLink;
import io.utililabs.jag.configuration.ConfigurationType;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import io.utililabs.jag.configuration.ScopeReference;
import com.fasterxml.jackson.annotation.JsonInclude;

/** 승인되는 거래 한 버전의 수신·송신 계약이다. 실행 자원이나 호출자 자격을 문서에 넣지 않는다. */
public record TradeDocument(String name, boolean enabled, List<ChannelRef> sources, ChannelRef target,
                            String inboundPath, Set<String> methods, String targetPath, Transfer transfer,
                            long requestBytes, long responseBytes, int timeoutMillis,
                            @JsonInclude(JsonInclude.Include.NON_NULL) ScopeReference requiredScope,
                            @JsonInclude(JsonInclude.Include.NON_NULL) String requestValidation,
                            @JsonInclude(JsonInclude.Include.NON_NULL) String responseValidation,
                            @JsonInclude(JsonInclude.Include.NON_NULL) String requestAssignment,
                            @JsonInclude(JsonInclude.Include.NON_NULL) String responseAssignment) implements ConfigurationTopology.Trade {
    /** 값 설정이 없는 기존 거래의 승인 해시를 유지한다. */
    public TradeDocument(String name,boolean enabled,List<ChannelRef> sources,ChannelRef target,
                         String inboundPath,Set<String> methods,String targetPath,Transfer transfer,
                         long requestBytes,long responseBytes,int timeoutMillis,ScopeReference requiredScope,
                         String requestValidation,String responseValidation) {
        this(name,enabled,sources,target,inboundPath,methods,targetPath,transfer,requestBytes,responseBytes,
                timeoutMillis,requiredScope,requestValidation,responseValidation,null,null);
    }

    /** 검증 규칙을 지정하지 않은 거래의 승인 해시는 그대로 유지한다. */
    public TradeDocument(String name,boolean enabled,List<ChannelRef> sources,ChannelRef target,
                         String inboundPath,Set<String> methods,String targetPath,Transfer transfer,
                         long requestBytes,long responseBytes,int timeoutMillis,ScopeReference requiredScope) {
        this(name,enabled,sources,target,inboundPath,methods,targetPath,transfer,requestBytes,responseBytes,
                timeoutMillis,requiredScope,null,null);
    }

    /** Scope가 없는 기존 거래는 직렬화 결과와 승인 해시를 유지한다. */
    public TradeDocument(String name, boolean enabled, List<ChannelRef> sources, ChannelRef target,
                         String inboundPath, Set<String> methods, String targetPath, Transfer transfer,
                         long requestBytes, long responseBytes, int timeoutMillis) {
        this(name,enabled,sources,target,inboundPath,methods,targetPath,transfer,requestBytes,responseBytes,timeoutMillis,null);
    }

    /** 거래는 승인된 버전만 실행 스냅샷에 들어간다. */
    public static final ConfigurationType<@NonNull TradeDocument> TYPE =
            new ConfigurationType<>(ConfigurationKind.TRADE, "apis", TradeDocument.class, 1, true, true);

    /** 업무 Adapter ID와 그 안에서 유지되는 통신 설정 키다. */
    public record ChannelRef(String adapter, String channel) implements ConfigurationTopology.Link {
        /** 첫 번째 통신 설정으로 암묵적으로 대체하지 않는다. */
        public ChannelRef {
            if (adapter.isBlank() || channel.isBlank()) throw new IllegalArgumentException("통신 설정을 지정하세요.");
        }

        private ConfigurationLink link(String relation, String slot) {
            return new ConfigurationLink(relation, slot, ConfigurationKind.ADAPTER, adapter, channel);
        }
    }

    /** 응답을 모으는 일반·업로드와 응답을 흘려보내는 다운로드를 구분한다. */
    public enum Transfer { GENERAL, UPLOAD, DOWNLOAD }

    /** 크기는 원본 바이트, 전체 제한은 밀리초다. 경로를 생략한 대상은 호출 URI를 이어받는다. */
    public TradeDocument {
        if (requestValidation!=null) io.utililabs.jag.configuration.ConfigurationCode.require(requestValidation);
        if (requestAssignment!=null) io.utililabs.jag.configuration.ConfigurationCode.require(requestAssignment);
        if (responseValidation!=null) io.utililabs.jag.configuration.ConfigurationCode.require(responseValidation);
        if (responseAssignment!=null) io.utililabs.jag.configuration.ConfigurationCode.require(responseAssignment);
        sources = List.copyOf(sources);
        methods = Set.copyOf(methods);
        if (name.isBlank() || name.length()>200 || sources.size()>256 || inboundPath.length()>2048
                || methods.size()>16 || targetPath!=null && targetPath.length()>2048 || sources.isEmpty() || sources.size() != Set.copyOf(sources).size()
                || target == null || sources.contains(target) || methods.isEmpty() || inboundPath.isBlank()
                || transfer == null || requestBytes < 0 || responseBytes < 0 || timeoutMillis < 1) {
            throw new IllegalArgumentException("거래 수신·송신 대상과 메서드·크기·시간을 확인하세요.");
        }
    }

    /** 송신 경로는 수신 경로에 선언한 변수만 사용할 수 있다. */
    public void validatePaths() {
        var inbound = new HttpPathTemplate(inboundPath);
        if (targetPath != null && !inbound.names().equals(new HttpPathTemplate(targetPath).names())) {
            throw new IllegalArgumentException("호출 URI와 대상 URI의 변수 이름을 맞추세요.");
        }
    }

    /** 내부 재호출 가능성을 적용 전에 검사한다. 메서드가 다른 경로는 연결되지 않는다. */
    public boolean reaches(String path, Set<String> incomingMethods) {
        return methods.stream().anyMatch(incomingMethods::contains)
                && new HttpPathTemplate(inboundPath).overlaps(new HttpPathTemplate(path));
    }

    /** 같은 Adapter의 다른 통신 설정을 구별하도록 각 참조에 세부 키를 붙인다. */
    @Override
    public List<ConfigurationLink> links() {
        var refs = new ArrayList<ConfigurationLink>();
        for (int i = 0; i < sources.size(); i++) refs.add(sources.get(i).link("SRC", Integer.toString(i)));
        refs.add(target.link("TGT", ""));
        if (requiredScope!=null) refs.add(requiredScope.link());
        if (requestValidation!=null) refs.add(new ConfigurationLink("VALIDATE","REQUEST",ConfigurationKind.CEL,requestValidation,null));
        if (requestAssignment!=null) refs.add(new ConfigurationLink("ASSIGN","REQUEST_FORWARD",ConfigurationKind.FORWARD,requestAssignment,null));
        if (responseValidation!=null) refs.add(new ConfigurationLink("VALIDATE","RESPONSE",ConfigurationKind.CEL,responseValidation,null));
        if (responseAssignment!=null) refs.add(new ConfigurationLink("ASSIGN","RESPONSE_FORWARD",ConfigurationKind.FORWARD,responseAssignment,null));
        return List.copyOf(refs);
    }
}
