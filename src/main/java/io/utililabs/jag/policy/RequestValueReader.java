package io.utililabs.jag.policy;

import io.utililabs.jag.policy.ValueItemDocument.Selector;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import tools.jackson.core.JacksonException;
import tools.jackson.core.JsonPointer;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** 등록된 경로만 조회한다. 중복 헤더·중복 JSON 키·문자 경계 오류를 임의의 단일값으로 바꾸지 않는다. */
final class RequestValueReader {
    private static final JsonMapper JSON=JsonMapper.builder()
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();
    private static final Set<String> PROTECTED=Set.of("authorization","proxy-authorization","cookie",
            "set-cookie","x-api-key","x-auth-token","password","access_token","refresh_token","private_key");
    private final Map<String,List<String>> headers;
    private final byte[] body;
    private JsonNode json;
    private boolean parsed;

    RequestValueReader(Map<String,List<String>> headers,byte[] body) {
        this.headers=headers;
        this.body=body;
    }

    static void check(Selector selector) {
        switch (selector.format()) {
            case HEADER -> {
                var key=selector.location();
                if (key==null || !key.matches("[A-Za-z0-9_-]{1,128}") || PROTECTED.contains(key.toLowerCase(Locale.ROOT)))
                    throw new IllegalArgumentException("추출할 수 있는 헤더 이름을 확인하세요.");
            }
            case JSON -> {
                var path=selector.location();
                if (path==null || !path.startsWith("/") || path.length()>512)
                    throw new IllegalArgumentException("JSON Pointer 경로를 확인하세요.");
                for (var key:path.split("/")) if (PROTECTED.contains(key.toLowerCase(Locale.ROOT)))
                    throw new IllegalArgumentException("보호 항목은 로그에 연결할 수 없습니다.");
                JsonPointer.compile(path);
            }
            case FIXED -> {
                charset(selector.charset());
                if (selector.offset()<0 || selector.length()<1 || selector.offset()>Integer.MAX_VALUE-selector.length())
                    throw new IllegalArgumentException("고정길이 시작 위치와 바이트 길이를 확인하세요.");
            }
        }
    }

    /** 경로와 문자셋은 설정 적용 시 확정한다. */
    static Reader compile(Selector selector) {
        return switch (selector.format()) {
            case HEADER -> input->input.header(selector.location());
            case JSON -> {
                var pointer=JsonPointer.compile(selector.location());
                yield input->input.json(pointer);
            }
            case FIXED -> {
                var charset=charset(selector.charset());
                yield input->input.fixed(selector.offset(),selector.length(),charset);
            }
        };
    }

    interface Reader { String read(RequestValueReader input); }

    private String header(String name) {
        var values=headers.get(name);
        return values!=null && values.size()==1?values.getFirst():null;
    }

    private String json(JsonPointer pointer) {
        if (body==null) return null;
        if (!parsed) {
            parsed=true;
            try { json=JSON.readTree(body); }
            catch (JacksonException invalid) { return null; }
        }
        if (json==null) return null;
        var value=json.at(pointer);
        return value.isString()?value.stringValue():value.isIntegralNumber()?value.asString():null;
    }

    private String fixed(int offset,int length,Charset charset) {
        if (body==null || offset+length>body.length) return null;
        try {
            var buffer=ByteBuffer.wrap(body,offset,length);
            return charset.newDecoder().decode(buffer).toString().stripTrailing();
        } catch (CharacterCodingException invalid) {
            return null;
        }
    }

    private static Charset charset(String code) {
        if (code==null) throw new IllegalArgumentException("문자셋을 지정하세요.");
        return switch (code) {
            case "UTF_8" -> StandardCharsets.UTF_8;
            case "US_ASCII" -> StandardCharsets.US_ASCII;
            case "EUC_KR" -> Charset.forName("EUC-KR");
            case "MS949" -> Charset.forName("MS949");
            default -> throw new IllegalArgumentException("허용된 문자셋을 확인하세요.");
        };
    }
}
