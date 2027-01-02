package io.utililabs.jag.shared;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import org.xml.sax.helpers.DefaultHandler;

/** 설치 설정과 운영자가 입력한 응답 XML에서 외부 파일이나 네트워크 참조를 처리하지 않는다. */
public final class RestrictedXml {
    private RestrictedXml() {}

    /** 호출별 파서를 돌려준다. 보안 설정이 지원되지 않으면 예외를 전달하고 완화된 파서로 대체하지 않는다. */
    public static DocumentBuilder parser() throws ParserConfigurationException {
        var factory=DocumentBuilderFactory.newDefaultInstance();
        factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
        factory.setAttribute("jdk.xml.maxElementDepth", "64");
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);
        var parser = factory.newDocumentBuilder();
        parser.setErrorHandler(new DefaultHandler());
        return parser;
    }
}
