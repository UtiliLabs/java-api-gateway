package io.utililabs.jag.transfer.manifest;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HexFormat;
import tools.jackson.core.JacksonException;
import tools.jackson.core.StreamReadConstraints;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.core.json.JsonFactory;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/** 고정 헤더·본문 SHA-256·UTF-8 JSON의 단일 파일이다. 요약값은 전송 오류를 검출하며 권한을 증명하지 않는다. */
public final class TransferPackageCodec {
    /** 파일 전체가 상한을 넘으면 본문 역직렬화 전에 중단한다. */
    public static final int LIMIT = 8 * 1024 * 1024;
    private static final String MAGIC = "JAGPKG/1\n";
    private static final int OFFSET = MAGIC.length()+65;
    private static final JsonMapper JSON = JsonMapper.builder(JsonFactory.builder()
            .streamReadConstraints(StreamReadConstraints.builder().maxNestingDepth(32).maxStringLength(65536)
                    .maxNumberLength(32).maxDocumentLength(LIMIT).maxTokenCount(250000).build())
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION).build())
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,DeserializationFeature.FAIL_ON_TRAILING_TOKENS,
                    DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES,DeserializationFeature.FAIL_ON_MISSING_CREATOR_PROPERTIES)
            .build();

    private TransferPackageCodec() {}

    /** 검증할 바이트 자체를 해시한다. 파일과 보호 저장소의 해시 범위는 호출자가 구분한다. */
    public static byte[] digest(byte[] data) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(data);
        } catch (NoSuchAlgorithmException unavailable) {
            throw new IllegalStateException("파일 무결성 검사를 수행할 수 없습니다.");
        }
    }

    /** 파일을 만들기 전에 각 설정 문서를 소유 모듈의 허용 타입으로 변환한다. */
    public static byte[] encode(TransferPackage data) {
        var body = JSON.writeValueAsBytes(data);
        try {
            if (body.length>LIMIT-OFFSET) throw TransferPackage.invalid();
            var header = (MAGIC + HexFormat.of().formatHex(digest(body)) + "\n").getBytes(StandardCharsets.US_ASCII);
            var file = Arrays.copyOf(header,OFFSET+body.length);
            System.arraycopy(body,0,file,OFFSET,body.length);
            return file;
        } finally {
            Arrays.fill(body,(byte)0);
        }
    }

    /** 외부 파일은 해시를 확인한 뒤 깊이·문자열·토큰 수와 중복 필드를 제한해 읽는다. */
    public static TransferPackage decode(byte[] file) {
        if (file==null || file.length<=OFFSET || file.length>LIMIT || file[OFFSET]!='{' || file[OFFSET-1]!='\n'
                || !MAGIC.equals(new String(file,0,MAGIC.length(),StandardCharsets.US_ASCII))) throw TransferPackage.invalid();
        var body = Arrays.copyOfRange(file,OFFSET,file.length);
        try {
            byte[] hash = HexFormat.of().parseHex(new String(file,MAGIC.length(),64,StandardCharsets.US_ASCII));
            if (!MessageDigest.isEqual(hash,digest(body))) throw TransferPackage.invalid();
            return JSON.readValue(body,TransferPackage.class);
        } catch (JacksonException | IllegalArgumentException invalid) {
            throw TransferPackage.invalid();
        } finally {
            Arrays.fill(body,(byte)0);
        }
    }
}
