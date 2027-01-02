package io.utililabs.jag.shared;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Optional;
import java.util.function.Supplier;
import org.jspecify.annotations.NonNull;
import org.jspecify.annotations.Nullable;

/** JDBC의 행 부재와 열의 SQL NULL을 구분한다. 조회에 사용한 트랜잭션과 자원은 호출자가 관리한다. */
public final class JdbcRows {
    private JdbcRows() {}

    /** 필수 열로 매핑한 단일 결과를 반환한다. 행 부재와 중복 판정은 Spring에 맡긴다. */
    public static <T> Optional<T> optional(org.springframework.jdbc.core.simple.JdbcClient.MappedQuerySpec<? extends T> query) {
        return org.springframework.dao.support.DataAccessUtils.optionalResult(query.list());
    }

    /** 조회 범위 안에 없는 객체는 존재 여부를 노출하지 않는다. */
    public static <T> @NonNull T existing(Optional<? extends T> row) {
        return required(row,SafeFailure::missing);
    }

    /** 조회에 성공했으나 행이 없을 때만 업무별 오류를 생성한다. */
    public static <T> @NonNull T required(Optional<? extends T> row,Supplier<? extends RuntimeException> failure) {
        return java.util.Objects.requireNonNull(row.orElseThrow(failure));
    }

    /** 선택 열은 SQL NULL을 보존한다. JDBC 매핑 실패는 SQLException 그대로 전달한다. */
    public static <T> @Nullable T value(ResultSet row,String column,Class<? extends T> type) throws SQLException {
        return row.getObject(column,type);
    }

    /** 순번으로 읽는 선택 열도 누락된 일시 등을 기본값으로 바꾸지 않는다. */
    public static <T> @Nullable T value(ResultSet row,int column,Class<? extends T> type) throws SQLException {
        return row.getObject(column,type);
    }

    /** 선택 행은 값이 없을 때만 null이다. 잘못된 매핑이나 중복 행 오류를 흡수하지 않는다. */
    public static <T> @Nullable T nullable(Optional<? extends T> row) {
        return row.isPresent() ? row.get() : null;
    }

    /** 필수 열 누락 시 원문 값을 기록하지 않고 매핑을 중단한다. */
    public static <T> @NonNull T required(ResultSet row,String column,Class<? extends T> type) throws SQLException {
        return present(value(row,column,type));
    }

    /** 열 이름이 없는 계산식과 순번 기반 조회도 필수 열 규칙이 같다. */
    public static <T> @NonNull T required(ResultSet row,int column,Class<? extends T> type) throws SQLException {
        return present(row.getObject(column,type));
    }

    private static <T> @NonNull T present(@Nullable T value) throws SQLException {
        if (value==null) throw new SQLException("조회 결과에서 필수 열의 값이 누락되었습니다.");
        return value;
    }
}
