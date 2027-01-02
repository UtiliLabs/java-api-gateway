package io.utililabs.jag.policy;

import io.utililabs.jag.policy.ValueItemDocument.Selector;
import java.io.ByteArrayInputStream;
import java.util.*;
import javax.xml.XMLConstants;
import javax.xml.namespace.QName;
import javax.xml.stream.*;

/** 스냅샷 구성 중에만 경로를 등록한다. 요청마다 원문을 한 번 순회하고 등록된 단일값만 보유한다. */
final class XmlValuePlan {
    // 추적 본문에 대한 구조 보호 한도다. 깊은 중첩으로 인한 파서 메모리 증폭을 차단한다.
    private static final int DEPTH=64;
    private final Node root=new Node();

    private static final class Node {
        private final Map<QName,Node> children=new HashMap<>();
        private final Set<Selector> targets=new LinkedHashSet<>();
    }

    static void check(Selector selector) {
        var uri=selector.namespace();
        if (uri!=null && (uri.length()>512 || !java.net.URI.create(uri).isAbsolute()))
            throw new IllegalArgumentException("XML 이름 공간은 절대 URI로 입력하세요.");
        var path=selector.location();
        if (path==null || path.length()>512 || !path.startsWith("/"))
            throw new IllegalArgumentException("XML 경로는 루트부터 입력하세요.");
        var parts=path.substring(1).split("/",-1);
        if (parts.length>DEPTH) throw new IllegalArgumentException("XML 경로가 너무 깊습니다.");
        for (var name:parts) {
            if (!name.matches("[\\p{L}_][\\p{L}\\p{N}_.-]*") ||
                    RequestValueReader.PROTECTED.contains(name.toLowerCase(Locale.ROOT)))
                throw new IllegalArgumentException("접두사 없이 허용된 XML 요소 이름을 지정하세요.");
        }
    }

    void register(Selector selector) {
        check(selector);
        var node=root;
        for (var name:selector.location().substring(1).split("/"))
            node=node.children.computeIfAbsent(new QName(selector.namespace(),name),_->new Node());
        node.targets.add(selector);
    }

    Map<Selector,String> read(byte[] body) {
        if (body==null || body.length==0 || body.length>RequestTracePlan.MAX_BODY_BYTES) return Map.of();
        var factory=XMLInputFactory.newDefaultFactory();
        factory.setProperty(XMLInputFactory.SUPPORT_DTD,false);
        factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES,false);
        factory.setProperty(XMLConstants.ACCESS_EXTERNAL_DTD,"");
        factory.setProperty("jdk.xml.maxElementDepth",Integer.toString(DEPTH));
        try {
            var reader=factory.createXMLStreamReader(new ByteArrayInputStream(body));
            try { return collect(reader); }
            finally { reader.close(); }
        } catch (XMLStreamException invalid) {
            // 후반부가 손상된 경우 앞에서 발견한 값도 남기지 않는다.
            throw new IllegalArgumentException("XML 본문을 해석할 수 없습니다.");
        }
    }

    private Map<Selector,String> collect(XMLStreamReader reader) throws XMLStreamException {
        var values=new HashMap<Selector,String>();
        var stack=new Node[DEPTH+1];
        stack[0]=root;
        int depth=0;
        StringBuilder text=null;
        while (reader.hasNext()) {
            switch (reader.next()) {
                case XMLStreamConstants.DTD,XMLStreamConstants.ENTITY_REFERENCE -> throw new IllegalArgumentException("허용되지 않은 XML 문서입니다.");
                case XMLStreamConstants.START_ELEMENT -> {
                    if (depth==DEPTH) throw new IllegalArgumentException("XML 깊이를 확인하세요.");
                    var parent=stack[depth];
                    var current=parent==null?null:parent.children.get(reader.getName());
                    stack[++depth]=current;
                    // 자식이 있으면 부모는 단일값이 아니다. 중복은 첫 값까지 무효화한다.
                    text=null;
                    if (current!=null && !current.targets.isEmpty()) {
                        if (!values.containsKey(current.targets.iterator().next())) text=new StringBuilder();
                        for (var target:current.targets) values.put(target,null);
                    }
                }
                case XMLStreamConstants.CHARACTERS,XMLStreamConstants.CDATA,XMLStreamConstants.SPACE -> {
                    if (text!=null) text.append(reader.getText());
                }
                case XMLStreamConstants.END_ELEMENT -> {
                    if (text!=null) {
                        String result=text.toString();
                        for (var target:stack[depth].targets) values.put(target,result);
                    }
                    text=null;
                    depth--;
                }
                default -> { /* 주석·처리 지시문은 값으로 읽지 않는다. */ }
            }
        }
        return values;
    }
}
