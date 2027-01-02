package io.utililabs.jag.oauth;

import java.net.URI;

/** 발급자와 인가 코드 반환 주소를 외부 조회 없이 검증한다. 비교에 쓰는 원문은 변환하지 않는다. */
final class OAuthAddress {
    // 기존 발급 서버와 Client 문서에서 동일하게 허용하는 주소 길이 상한이다.
    private static final int MAX_LENGTH=2048;

    private OAuthAddress() {}

    static void requireIssuer(String value) {
        var uri=parse(value,"issuer는 사용자 정보와 쿼리가 없는 HTTPS 주소로 입력하세요.");
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getRawQuery()!=null)
            throw new IllegalArgumentException("issuer는 쿼리가 없는 HTTPS 주소로 입력하세요.");
    }

    static void requireRedirect(String value) {
        var message="Redirect URI는 정확한 HTTPS 또는 로컬 루프백 주소로 입력하세요.";
        var uri=parse(value,message);
        boolean local="http".equalsIgnoreCase(uri.getScheme())
                && ("127.0.0.1".equals(uri.getHost()) || "[::1]".equals(uri.getHost()));
        if (!local && !"https".equalsIgnoreCase(uri.getScheme())) throw new IllegalArgumentException(message);
    }

    private static URI parse(String value,String message) {
        if (value==null || value.length()>MAX_LENGTH || value.contains("*"))
            throw new IllegalArgumentException(message);
        URI uri;
        try {
            uri=URI.create(value);
        } catch (IllegalArgumentException invalid) {
            // URI 예외에는 사용자 정보나 쿼리가 포함될 수 있어 오류 응답과 로그에 원문을 전달하지 않는다.
            throw new IllegalArgumentException(message);
        }
        if (uri.getHost()==null || uri.getRawUserInfo()!=null || uri.getRawFragment()!=null
                || uri.getPort()==0 || uri.getPort()>65535 || uri.getRawAuthority().endsWith(":"))
            throw new IllegalArgumentException(message);
        return uri;
    }
}
