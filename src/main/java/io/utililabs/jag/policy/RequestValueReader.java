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
    // 같은 요청에서 여러 항목이 문자 기준으로 읽어도 허용된 문자셋별로 한 번만 디코딩한다.
    private Map<Charset,String> decoded;
    private JsonNode json;
    private boolean parsed;

    RequestValueReader(Map<String,List<String>> headers,byte[] body) {
        this.headers=headers;
        this.body=body;
    }

    /** 시안에서 쓰는 단순 점 경로와 JSON Pointer를 같은 경로로 비교한다. 임의 식·와일드카드는 실행하지 않는다. */
    static String pointer(String path) {
        if (path==null || path.length()>512) throw new IllegalArgumentException("JSON 경로를 확인하세요.");
        if (path.startsWith("$.")) {
            var parts=path.substring(2).split("[.]",-1);
            for (var part:parts) {
                if (part.isBlank() || !part.codePoints().allMatch(c->Character.isLetterOrDigit(c) || c=='_' || c=='-'))
                    throw new IllegalArgumentException("복합 키는 JSON Pointer로 지정하세요.");
            }
            return "/"+String.join("/",parts);
        }
        if (!path.startsWith("/")) throw new IllegalArgumentException("JSON 경로를 확인하세요.");
        for (int i=0;i<path.length();i++) {
            if (path.charAt(i)=='~' && (++i==path.length() || (path.charAt(i)!='0' && path.charAt(i)!='1')))
                throw new IllegalArgumentException("JSON Pointer의 이스케이프를 확인하세요.");
        }
        return path;
    }

    static void check(Selector selector) {
        if (selector.format()==null) throw new IllegalArgumentException("추출 출처를 선택하세요.");
        if (selector.format()!=ValueItemDocument.Format.FIXED &&
                (selector.offset()!=0 || selector.length()!=0 || selector.charset()!=null && !selector.charset().isBlank()))
            throw new IllegalArgumentException("문자셋·바이트 위치는 고정길이에서만 사용합니다.");
        switch (selector.format()) {
            case HEADER -> {
                var key=selector.location();
                if (key==null || !key.matches("[A-Za-z0-9_-]{1,128}") || PROTECTED.contains(key.toLowerCase(Locale.ROOT)))
                    throw new IllegalArgumentException("추출할 수 있는 헤더 이름을 확인하세요.");
            }
            case JSON -> {
                var path=pointer(selector.location());
                for (var key:path.split("/")) if (PROTECTED.contains(key.toLowerCase(Locale.ROOT)))
                    throw new IllegalArgumentException("보호 항목은 로그에 연결할 수 없습니다.");
                JsonPointer.compile(path);
            }
            case FIXED -> {
                if (selector.location()!=null && !selector.location().isBlank())
                    throw new IllegalArgumentException("고정길이의 위치는 바이트로 입력하세요.");
                charset(selector.charset());
                if (selector.offset()<0 || selector.length()<1 || selector.offset()>Integer.MAX_VALUE-selector.length())
                    throw new IllegalArgumentException("고정길이 시작 위치와 길이를 확인하세요.");
            }
        }
    }

    /** 경로와 문자셋은 설정 적용 시 확정한다. */
    static Reader compile(Selector selector) {
        return switch (selector.format()) {
            case HEADER -> input->input.header(selector.location());
            case JSON -> {
                var pointer=JsonPointer.compile(pointer(selector.location()));
                yield input->input.json(pointer);
            }
            case FIXED -> {
                var charset=charset(selector.charset());
                if (selector.unit()==ValueItemDocument.Unit.CHAR)
                    yield input->input.characters(selector.offset(),selector.length(),charset);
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
        return value.isString()?value.stringValue():value.isIntegralNumber() || value.isBoolean()?value.asString():null;
    }

    private String characters(int offset,int length,Charset charset) {
        if (body==null || offset+length>body.length) return null;
        if (decoded==null) decoded=new java.util.HashMap<>();
        if (!decoded.containsKey(charset)) {
            try { decoded.put(charset,charset.newDecoder().decode(ByteBuffer.wrap(body)).toString()); }
            catch (CharacterCodingException invalid) { decoded.put(charset,null); }
        }
        var text=decoded.get(charset);
        if (text==null || offset+length>text.codePointCount(0,text.length())) return null;
        int start=text.offsetByCodePoints(0,offset);
        return text.substring(start,text.offsetByCodePoints(start,length)).stripTrailing();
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
