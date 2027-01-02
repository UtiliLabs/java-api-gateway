package io.utililabs.jag.operations.control;

import io.utililabs.jag.configuration.CodeBook;
import io.utililabs.jag.shared.RestrictedXml;
import io.utililabs.jag.shared.SafeFailure;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.Charset;
import javax.xml.parsers.ParserConfigurationException;
import org.xml.sax.InputSource;
import org.xml.sax.SAXException;
import tools.jackson.core.JacksonException;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/** 차단 응답 후보를 검증한다. 알림 발송이나 외부 요청은 하지 않는다. */
record ControlResponse(Mode mode,Integer status,String contentType,String charset,String body) {
    enum Mode { DEFAULT, CUSTOM }

    private static final JsonMapper JSON=JsonMapper.builder()
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();

    /** 기본 응답에는 숨은 직접 입력값이 남지 않게 한다. */
    ControlResponse {
        if (mode==null) throw SafeFailure.invalid("response","응답 방식을 선택하세요.");
        if (mode==Mode.DEFAULT && (status!=null || contentType!=null || charset!=null || body!=null))
            throw SafeFailure.invalid("response","기본 응답에는 직접 입력값을 함께 저장할 수 없습니다.");
        if (mode==Mode.CUSTOM && (status==null || status<400 || status>599))
            throw SafeFailure.invalid("status","차단 사유에 맞는 4xx 또는 5xx 상태 코드를 입력하세요.");
    }

    /** 기본 응답은 통제 계약의 HTTP 서비스 일시 중단이다. 직접 설정 시 검증된 응답 코드를 쓴다. */
    int effectiveStatus() {
        return mode==Mode.DEFAULT ? org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE.value() : status;
    }

    /** 검토 화면의 메시지 계약과 같은 200자 한도다. 출력 시 템플릿 평가 없이 검증한 본문만 사용한다. */
    void validate(CodeBook codes) {
        require(codes,"CONTROL_RESPONSE",mode.name());
        if (mode==Mode.DEFAULT) return;
        require(codes,"CONTENT_TYPE",contentType);
        require(codes,"CHARSET",charset);
        if (body==null || body.isBlank() || body.length()>200 || body.indexOf(0)>=0)
            throw SafeFailure.invalid("body","응답 본문은 1~200자로 입력하세요.");
        var encoding=encoding();
        if (!encoding.newEncoder().canEncode(body))
            throw SafeFailure.invalid("charset","응답 본문을 손실 없이 표현할 문자셋을 선택하세요.");
        validateFormat(encoding);
    }

    // 코드 표시명은 운영자가 바꿀 수 있으므로 헤더나 임의의 문자셋 이름으로 사용하지 않는다.
    private Charset encoding() {
        return switch (charset) {
            case "UTF_8" -> java.nio.charset.StandardCharsets.UTF_8;
            case "US_ASCII" -> java.nio.charset.StandardCharsets.US_ASCII;
            case "EUC_KR" -> Charset.forName("EUC-KR");
            case "MS949" -> Charset.forName("MS949");
            default -> throw SafeFailure.invalid("charset","지원하는 문자셋을 선택하세요.");
        };
    }

    private void validateFormat(Charset encoding) {
        try {
            switch (contentType) {
                case "TEXT" -> { /* 본문은 text/plain으로만 전달한다. */ }
                case "JSON" -> {
                    if (!encoding.equals(java.nio.charset.StandardCharsets.UTF_8))
                        throw SafeFailure.invalid("charset","JSON 응답의 문자셋은 UTF-8입니다.");
                    JSON.readTree(body);
                }
                case "XML" -> {
                    var input=new InputSource(new ByteArrayInputStream(body.getBytes(encoding)));
                    input.setEncoding(encoding.name());
                    var xml=RestrictedXml.parser().parse(input);
                    if (xml.getXmlEncoding()!=null && !encoding.equals(Charset.forName(xml.getXmlEncoding())))
                        throw SafeFailure.invalid("body","XML 선언과 선택한 문자셋이 다릅니다.");
                }
                default -> throw SafeFailure.invalid("contentType","지원하는 응답 형식을 선택하세요.");
            }
        } catch (JacksonException | SAXException | IOException | IllegalArgumentException invalid) {
            // 파서 메시지에 운영자가 입력한 본문이 들어가므로 응답·로그로 내보내지 않는다.
            throw SafeFailure.invalid("body","응답 본문과 형식, 문자셋을 확인하세요.");
        } catch (ParserConfigurationException unavailable) {
            throw new IllegalStateException("안전한 XML 파서를 준비할 수 없습니다.",unavailable);
        }
    }

    private static void require(CodeBook codes,String group,String value) {
        if (value==null || !codes.codes(group).contains(value))
            throw SafeFailure.invalid("response","활성 응답 방식·본문 형식·문자셋을 선택하세요.");
    }

    /** 로그에 통제 메시지 본문이 노출되지 않도록 방식만 표시한다. */
    @Override public String toString() { return mode.name(); }
}
