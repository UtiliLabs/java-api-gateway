package io.utililabs.jag.shared;

import java.util.List;

/**
 * 외부에 그대로 보여도 되는 거절이다. 업무 모듈은 이 타입으로만 사유를 알리고 HTTP 경계가 상태 코드로 바꾼다.
 * SQL·예외 원문·내부 주소·입력 원문을 담지 않는다. 정상적인 거절 흐름에 쓰므로 호출 스택을 만들지 않는다.
 */
public final class SafeFailure extends RuntimeException {
    private static final long serialVersionUID = 1L;
    private final Kind kind;
    private final String code;
    private final transient List<FieldFailure> fields;

    /**
     * code는 화면이 분기에 쓰는 고정 값이고 message는 기본 안내 문구다. 둘 다 비울 수 없다. 코드 하나에는 문구도 하나만 쓴다.
     * 값을 끼워 넣지 않은 문구는 같은 ID의 공통 메시지로 등록되어 운영자가 고칠 수 있다.
     */
    public SafeFailure(Kind kind, String code, String message, List<FieldFailure> fields) {
        super(message, null, false, false);
        this.kind = java.util.Objects.requireNonNull(kind);
        this.code = java.util.Objects.requireNonNull(code);
        this.fields = List.copyOf(fields);
    }

    /** 세션·CSRF·보안 세대가 유효하지 않을 때 쓴다. 어느 조건이 어긋났는지 구별해 알리지 않는다. */
    public static SafeFailure unauthenticated() {
        return new SafeFailure(Kind.UNAUTHENTICATED, "AUTH.SESSION", "세션이 종료되었습니다. 다시 로그인하세요.", List.of());
    }

    /** 현재 권한으로는 할 수 없는 요청이다. 대상의 존재 여부는 밝히지 않는다. */
    public static SafeFailure forbidden() {
        return forbidden("API.ACCESS_DENIED", "요청을 처리할 권한이 없습니다.");
    }

    /** 권한은 있으나 보호 규칙(본인·마지막 관리자·더 넓은 권한) 때문에 거절할 때 사유를 밝힌다. */
    public static SafeFailure forbidden(String code, String message) {
        return new SafeFailure(Kind.FORBIDDEN, code, message, List.of());
    }

    /** 대상이 없거나 조회 범위 밖이다. 두 경우를 구별하지 않는다. */
    public static SafeFailure missing() {
        return new SafeFailure(Kind.MISSING, "API.NOT_FOUND", "대상을 찾을 수 없습니다. 다시 조회하세요.", List.of());
    }

    /** 형식·길이·범위·허용 값이 어긋난 입력이다. 칸별 사유를 함께 돌려준다. */
    public static SafeFailure invalid(List<FieldFailure> fields) {
        return new SafeFailure(Kind.INVALID, "API.INPUT", "입력값을 확인하세요.", fields);
    }

    /** 한 칸만 잘못된 입력이다. */
    public static SafeFailure invalid(String path, String message) {
        return invalid(List.<FieldFailure>of(new FieldFailure(path, null, message)));
    }

    /** 다른 사람이 먼저 바꾼 대상이다. 최신 값을 다시 조회해야 한다. */
    public static SafeFailure conflict() {
        return conflict("API.REVISION", "대상이 변경되었습니다. 다시 조회하세요.");
    }

    /** 중복 ID처럼 현재 저장 상태와 충돌하는 요청이다. */
    public static SafeFailure conflict(String code, String message) {
        return new SafeFailure(Kind.CONFLICT, code, message, List.of());
    }

    /** 입력 형식은 맞지만 대상의 상태나 참조 때문에 처리할 수 없다. */
    public static SafeFailure rejected(String code, String message) {
        return new SafeFailure(Kind.REJECTED, code, message, List.of());
    }

    /** 동시 실행 상한을 넘었다. 대기시키지 않고 바로 돌려준다. */
    public static SafeFailure limited() {
        return new SafeFailure(Kind.LIMITED, "API.LIMIT", "처리 중인 요청이 많습니다. 잠시 후 다시 시도하세요.", List.of());
    }

    /** 결과를 확정할 수 없거나 필요한 자원이 준비되지 않았다. 성공으로 해석하지 않는다. */
    public static SafeFailure unavailable(String code, String message) {
        return new SafeFailure(Kind.UNAVAILABLE, code, message, List.of());
    }

    /** HTTP 경계가 상태 코드로 바꿀 거절 종류다. */
    public Kind kind() {
        return kind;
    }

    /** 화면이 분기에 쓰는 고정 코드다. */
    public String code() {
        return code;
    }

    /** 칸별 거절 사유. 없으면 빈 목록이다. */
    public List<FieldFailure> fields() {
        return fields == null ? List.of() : fields;
    }

    /** 거절 종류와 HTTP 상태의 고정 대응이다. */
    public enum Kind {
        UNAUTHENTICATED(401), FORBIDDEN(403), MISSING(404), INVALID(400), CONFLICT(409),
        REJECTED(422), LIMITED(429), UNAVAILABLE(503);

        private final int status;

        Kind(int status) {
            this.status = status;
        }

        /** 관리 API가 응답할 HTTP 상태 코드다. */
        public int status() {
            return status;
        }
    }
}
