package io.utililabs.jag.admin.web;

import org.jspecify.annotations.NonNull;
import java.io.IOException;
import java.util.List;

import io.utililabs.jag.admin.session.web.AdminRequestTrace;
import io.utililabs.jag.admin.session.web.AdminSessionCookies;
import io.utililabs.jag.configuration.ActiveConfiguration;
import io.utililabs.jag.configuration.MessageBook;
import io.utililabs.jag.shared.FieldFailure;
import io.utililabs.jag.shared.SafeFailure;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.transaction.TransactionException;
import org.springframework.transaction.TransactionTimedOutException;
import org.springframework.web.bind.ServletRequestBindingException;
import tools.jackson.databind.json.JsonMapper;

/**
 * 관리 API의 모든 실패를 같은 형식으로 응답한다. 예외 원문·SQL·입력 값은 내보내지 않고 추적 값으로 서버 로그와 잇는다.
 * 보안 필터와 Controller가 같은 변환을 쓰므로 어느 단계에서 거절되어도 화면의 처리 방법이 같다.
 */
final class AdminErrorResponse {
    private static final Logger LOG = LoggerFactory.getLogger(AdminErrorResponse.class);
    private final AdminSessionCookies cookies;
    private final ActiveConfiguration active;

    AdminErrorResponse(AdminSessionCookies cookies, ActiveConfiguration active) {
        this.cookies = cookies;
        this.active = active;
    }

    /** 이미 응답을 보내기 시작했으면 덧붙이지 않는다. 브라우저가 잘린 응답을 성공으로 읽지 않게 연결을 그대로 끝낸다. */
    void write(Exception failure, @NonNull HttpServletRequest request, @NonNull HttpServletResponse response) throws IOException {
        var safe = translate(failure);
        report(failure, safe);
        if (response.isCommitted()) {
            return;
        }
        response.resetBuffer();
        if (safe.code().equals("AUTH.SESSION")) {
            cookies.clear(request, response);
        }
        response.setStatus(safe.kind().status());
        response.setHeader("Cache-Control", "no-store");
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getOutputStream().write(JsonMapper.shared().writeValueAsBytes(
                new Body(safe.code(), message(safe), safe.fields(), AdminRequestTrace.of(request))));
    }

    /** 거절 코드와 같은 ID의 공통 메시지가 있으면 운영자가 고친 문구를 쓴다. 설정을 적재하기 전에는 기본 문구를 쓴다. */
    private String message(SafeFailure safe) {
        return active.current().previous(MessageBook.class).map(book -> book.texts().get(safe.code())).orElse(safe.getMessage());
    }

    /** 예상한 거절은 그대로, 나머지는 사용자가 할 일이 같은 종류로 묶는다. */
    private static SafeFailure translate(Exception failure) {
        return switch (failure) {
            case SafeFailure safe -> safe;
            case HttpMessageNotReadableException _ -> malformed();
            case ServletRequestBindingException _ -> malformed();
            case TypeMismatchException _ -> malformed();
            case DuplicateKeyException _ ->
                    SafeFailure.conflict("API.EXISTS", "이미 등록된 값입니다. 다시 조회한 뒤 시도하세요.");
            case PessimisticLockingFailureException _ ->
                    SafeFailure.conflict("API.BUSY", "다른 변경과 겹쳤습니다. 다시 조회한 뒤 시도하세요.");
            case QueryTimeoutException _ -> timeout();
            case TransactionTimedOutException _ -> timeout();
            case DataAccessException _ -> unavailable();
            case TransactionException _ -> unavailable();
            default -> SafeFailure.unavailable("API.INTERNAL", "요청을 처리하지 못했습니다. 추적 값으로 서버 로그를 확인하세요.");
        };
    }

    private static SafeFailure malformed() {
        return new SafeFailure(SafeFailure.Kind.INVALID, "API.FORMAT", "요청 형식을 확인하세요.", List.of());
    }

    private static SafeFailure timeout() {
        return SafeFailure.unavailable("API.TIMEOUT", "처리 시간이 초과되었습니다. 조회 조건을 좁혀 다시 시도하세요.");
    }

    private static SafeFailure unavailable() {
        return SafeFailure.unavailable("API.DATABASE", "저장소에 연결하지 못했습니다. 잠시 후 다시 시도하세요.");
    }

    /** DB 예외의 문구에는 저장하려던 값이 들어갈 수 있어 종류만 남긴다. 거절은 감사와 화면이 이미 알린다. */
    private static void report(Exception failure, SafeFailure safe) {
        if (failure instanceof DataAccessException || failure instanceof TransactionException) {
            LOG.error("관리 API 저장소 오류 {} {}", safe.code(), failure.getClass().getSimpleName());
        } else if (safe.code().equals("API.INTERNAL")) {
            LOG.error("관리 API 처리 오류 {} {}", safe.code(), failure.getClass().getSimpleName());
        }
    }

    /**
     * 화면이 받는 실패 본문이다.
     *
     * @param code 화면이 분기에 쓰는 고정 코드
     * @param fields 칸별 사유. 없으면 빈 목록이다
     */
    record Body(String code, String message, List<FieldFailure> fields, String traceId) {}
}
