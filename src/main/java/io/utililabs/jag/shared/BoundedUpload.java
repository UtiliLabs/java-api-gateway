package io.utililabs.jag.shared;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Arrays;
import tools.jackson.core.StreamReadConstraints;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.core.json.JsonFactory;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/** 관리 파일 요청의 JSON을 크기·구조 제한 아래 읽고 본문 배열을 폐기한다. */
public final class BoundedUpload {
    private BoundedUpload() {}
    private static final int LIMIT = 12 * 1024 * 1024;
    private static final JsonMapper JSON = JsonMapper.builder(JsonFactory.builder()
            .streamReadConstraints(StreamReadConstraints.builder().maxDocumentLength(LIMIT).maxStringLength(LIMIT)
                    .maxTokenCount(20000).maxNumberLength(32).maxNestingDepth(12).build())
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION).build())
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();

    /** 상한은 Base64와 부가 필드를 합친 바이트 수다. 반환된 파일은 호출자가 사용 직후 지운다. */
    public static <T> T read(HttpServletRequest request, Class<T> type, int maximum) {
        if (maximum < 1 || maximum > LIMIT) throw invalid();
        if (request.getContentLengthLong()>maximum) throw invalid();
        try {
            // 길이 헤더가 없는 분할 전송에도 동일한 상한을 적용한다.
            byte[] bytes = request.getInputStream().readNBytes(maximum+1);
            try {
                if (bytes.length>maximum) throw invalid();
                var input = JSON.readValue(bytes,type);
                if (input==null) throw invalid();
                return input;
            } finally {
                Arrays.fill(bytes,(byte)0);
            }
        } catch (java.io.IOException | tools.jackson.core.JacksonException error) {
            throw invalid();
        }
    }

    private static SafeFailure invalid() {
        return SafeFailure.invalid("file","파일 요청 형식과 크기를 확인하세요.");
    }
}
