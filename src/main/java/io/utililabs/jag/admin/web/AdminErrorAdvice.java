package io.utililabs.jag.admin.web;

import org.jspecify.annotations.NonNull;
import java.io.IOException;

import io.utililabs.jag.shared.ManagementApi;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** 관리 API Controller에서 나온 실패를 공통 형식으로 응답한다. 업무 거래의 응답에는 관여하지 않는다. */
@RestControllerAdvice(annotations = ManagementApi.class)
class AdminErrorAdvice {
    private final AdminErrorResponse errors;

    AdminErrorAdvice(AdminErrorResponse errors) {
        this.errors = errors;
    }

    /** 처리되지 않은 예외가 컨테이너 오류 화면으로 나가지 않게 한다. */
    @ExceptionHandler(Exception.class)
    void handle(Exception failure, @NonNull HttpServletRequest request, @NonNull HttpServletResponse response) throws IOException {
        errors.write(failure, request, response);
    }
}
