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
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS,DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS).build();
    static final Set<String> PROTECTED=Set.of("authorization","proxy-authorization","cookie",
            "set-cookie","x-api-key","x-auth-token","password","access_token","refresh_token","private_key");
    private final Map<String,List<String>> headers;
    private final byte[] body;
    private final String client;
    private final Map<String,String> claims;
    // 같은 요청에서 여러 항목이 문자 기준으로 읽어도 허용된 문자셋별로 한 번만 디코딩한다.
    private Map<Charset,String> decoded;
    private Map<Selector,String> xml;
    private XmlValuePlan combinedXml;
    private boolean xmlInvalid;

    /** 추적과 검증의 경로를 합친 계획은 읽기 전에만 연결한다. */
    void useXml(XmlValuePlan plan) { combinedXml=plan; }
    private Map<TextValueReader.Dialect,List<String>> records;
    private JsonNode json;
    private boolean parsed;
    private Issue issue;

    /** 선택 실패를 구분하되 원문·오류 메시지는 저장하지 않는다. */
    enum Issue {
        ABSENT("누락"), EMPTY("빈 값"), INVALID("해석 불가"), NULL("null"), DUPLICATE("중복값"),
        SHAPE("단일값 아님"), TOO_LONG("최대 길이 초과"), TYPE("타입 불일치");
        final String label;
        Issue(String label) { this.label=label; }
    }

    /** 추출 시험과 업무 처리에서 동일한 선택 기준을 사용한다. */
    String select(Reader reader,ValueItemDocument document) {
        issue=null;
        String value=reader.read(this);
        if (value==null) return fail(issue==null?Issue.ABSENT:issue);
        if (value.isBlank()) return fail(Issue.EMPTY);
        if (value.codePointCount(0,value.length())>document.maxLength()) return fail(Issue.TOO_LONG);
        if (!document.valueType().accepts(value)) return fail(Issue.TYPE);
        return value;
    }

    Issue issue() { return issue; }

    boolean stop(ValueItemDocument.Selector selector) {
        return issue==Issue.DUPLICATE || issue!=null && selector.missing()==ValueItemDocument.Missing.ERROR;
    }

    private String fail(Issue reason) { issue=reason; return null; }


    RequestValueReader(Map<String,List<String>> headers,byte[] body) {
        this(headers,body,null,Map.of());
    }

    RequestValueReader(Map<String,List<String>> headers,byte[] body,String client,Map<String,String> claims) {
        this.client=client;
        this.claims=claims;
        this.headers=headers;
        this.body=body==null || body.length==0?null:body;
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
        if (selector.format()!=ValueItemDocument.Format.FIXED && selector.format()!=ValueItemDocument.Format.TEXT
                && selector.format()!=ValueItemDocument.Format.DELIMITED &&
                (selector.offset()!=0 || selector.length()!=0 || selector.charset()!=null && !selector.charset().isBlank()))
            throw new IllegalArgumentException("이 출처에는 문자셋·바이트 위치를 지정할 수 없습니다.");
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
            case IDENTITY -> {
                var key=selector.location();
                if (!"client_id".equals(key) && (key==null || !key.matches("claim[.][A-Za-z0-9_-]{1,128}")
                        || PROTECTED.contains(key.substring(6).toLowerCase(Locale.ROOT))))
                    throw new IllegalArgumentException("인증 정보는 client_id 또는 허용된 claim.이름을 입력하세요.");
            }
            case XML -> XmlValuePlan.check(selector);
            case TEXT, DELIMITED -> {
                charset(selector.charset());
                if (selector.offset()!=0 || selector.length()!=0)
                    throw new IllegalArgumentException("시작 위치·길이는 고정길이에서만 사용합니다.");
                if (selector.format()==ValueItemDocument.Format.TEXT) TextValueReader.pattern(selector.location());
                else if (selector.location()!=null) throw new IllegalArgumentException("구분자 형식은 필드 순번으로 지정하세요.");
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
        return compile(selector,new XmlValuePlan());
    }

    static Reader compile(Selector selector,XmlValuePlan plan) {
        return switch (selector.format()) {
            case XML -> {
                plan.register(selector);
                yield input->input.xml(plan,selector);
            }
            case DELIMITED -> {
                var charset=charset(selector.charset());
                var spec=selector.delimited();
                var dialect=new TextValueReader.Dialect(charset,spec.delimiter().charAt(0),spec.escape(),spec.quote());
                var format=dialect.format();
                yield input->{
                    if (input.records==null) input.records=new java.util.HashMap<>();
                    var fields=input.records.computeIfAbsent(dialect,_->TextValueReader.fields(input.decode(charset),format));
                    return fields.size()<spec.index()?null:fields.get(spec.index()-1);
                };
            }
            case TEXT -> {
                var charset=charset(selector.charset());
                var pattern=TextValueReader.pattern(selector.location());
                yield input->TextValueReader.match(input.decode(charset),pattern);
            }
            case IDENTITY -> {
                if ("client_id".equals(selector.location())) yield input->input.client;
                var key=selector.location().substring(6);
                yield input->input.claims.get(key);
            }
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

    private String xml(XmlValuePlan plan,Selector selector) {
        if (xmlInvalid) return fail(Issue.INVALID);
        if (xml==null) {
            try { xml=(combinedXml==null?plan:combinedXml).read(body); }
            catch (IllegalArgumentException invalid) {
                xmlInvalid=true;
                return fail(Issue.INVALID);
            }
        }
        if (xml.containsKey(selector) && xml.get(selector)==null) return fail(Issue.SHAPE);
        return xml.get(selector);
    }

    private String header(String name) {
        var values=headers.get(name);
        if (values==null || values.isEmpty()) return null;
        return values.size()==1?values.getFirst():fail(Issue.DUPLICATE);
    }

    JsonNode writableJson() {
        // 자동 문자셋 감지로 다른 인코딩의 원본이 UTF-8로 바뀌지 않게 한다.
        if (body==null || decode(StandardCharsets.UTF_8)==null) return null;
        for (byte value:body) if (value==0) return null;
        return jsonRoot();
    }

    private JsonNode jsonRoot() {
        if (body==null) return null;
        if (!parsed) {
            parsed=true;
            try { json=JSON.readTree(body); }
            catch (JacksonException invalid) { json=null; }
        }
        return json;
    }

    private String json(JsonPointer pointer) {
        if (body==null) return null;
        if (jsonRoot()==null) return fail(Issue.INVALID);
        var value=json.at(pointer);
        if (value.isMissingNode()) return null;
        if (value.isNull()) return fail(Issue.NULL);
        if (value.isString()) return value.stringValue();
        return value.isNumber() || value.isBoolean()?value.asString():fail(Issue.SHAPE);
    }

    private String characters(int offset,int length,Charset charset) {
        if (body==null || offset+length>body.length) return null;
        var text=decode(charset);
        if (text==null || offset+length>text.codePointCount(0,text.length())) return null;
        int start=text.offsetByCodePoints(0,offset);
        return text.substring(start,text.offsetByCodePoints(start,length)).stripTrailing();
    }

    private String decode(Charset charset) {
        if (body==null || body.length>RequestTracePlan.MAX_BODY_BYTES) return null;
        if (decoded==null) decoded=new java.util.HashMap<>();
        if (!decoded.containsKey(charset)) {
            try { decoded.put(charset,charset.newDecoder().decode(ByteBuffer.wrap(body)).toString()); }
            catch (CharacterCodingException invalid) { decoded.put(charset,null); }
        }
        return decoded.get(charset);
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

    static Charset charset(String code) {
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
