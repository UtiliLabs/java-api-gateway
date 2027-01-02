package io.utililabs.jag.approval.request;

/** 승인 요청의 대표·묶음 구성원에 같은 보호 경계를 적용한다. SQL 별칭 o는 객체, v는 후보, b는 운영본이다. */
final class ApprovalDocuments {
    private ApprovalDocuments() {}

    // 주소와 인증정보를 별도 보호하는 알림 채널만 허용한다. 그 밖의 보호 자료는 일반 승인함에 노출하지 않는다.
    static final String CANDIDATE = """
            (v.secret_cipher IS NULL OR (o.object_type='ALERT_CHANNEL' AND v.document->>'kind'='CHANNEL'))
            """;
    static final String VISIBLE = CANDIDATE + """
            AND (b.secret_cipher IS NULL OR (o.object_type='ALERT_CHANNEL' AND b.document->>'kind'='CHANNEL'))
            """;

    // 승인용 JSON을 DB에서 허용 필드로만 구성한다. 암호문 자체는 결과 집합으로 가져오지 않는다.
    static final String COMPARISON = """
            CASE WHEN b.secret_cipher IS NULL THEN b.document ELSE
                jsonb_build_object('name',b.document->'name','enabled',b.document->'enabled',
                                   'transport',b.document->'transport','보호 설정','등록됨') END AS original,
            CASE WHEN v.secret_cipher IS NULL THEN v.document ELSE
                jsonb_build_object('name',v.document->'name','enabled',v.document->'enabled',
                                   'transport',v.document->'transport','보호 설정',
                                   CASE WHEN b.secret_cipher IS NULL THEN '신규'
                                        WHEN v.secret_cipher IS DISTINCT FROM b.secret_cipher THEN '변경'
                                        ELSE '등록됨' END) END AS candidate
            """;
}
