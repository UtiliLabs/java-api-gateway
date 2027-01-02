package io.utililabs.jag.shared.excel;

import io.utililabs.jag.shared.ManagementActor;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.function.BiFunction;
import java.util.function.Function;

/** 업무 조회기가 제공하는 보고용 열과 검색 계약이다. 화면에서 SQL·값·포맷을 지정할 수 없다. */
public interface ListReport<T> {
    /** 서버가 소유한 메뉴 권한 키의 접두사다. */
    String menu();
    /** 동일 메뉴 안의 별도 목록을 구분한다. 권한은 항상 소유 메뉴에서 판정한다. */
    default String reportId() { return menu(); }
    /** 엑셀 시트의 이름으로 사용할 한글 메뉴명이다. */
    String title();
    /** 개인정보나 감사 내역처럼 사유를 필수로 받는 메뉴인지 결정한다. */
    boolean reasonRequired();
    /** 전체 목록용 기본 계약이다. 객체별 권한을 지원하는 업무는 조회와 전송 직전에 각각 검사한다. */
    default void authorize(ManagementActor actor) {
        actor.require(menu()+":view");
        actor.require(menu()+":export");
    }
    /** 원본·비밀은 제외하고 한글 열과 표시 값을 고정한다. */
    List<ExcelTable.Column<T>> columns(BiFunction<String,String,String> label);
    /** 현재 사용자 범위와 검색 조건에 맞는 행을 읽는다. 일부만 반환하지 않는다. */
    List<T> exportRows(ManagementActor actor, Map<String,List<String>> request, int maximum);

    /** 열 추출 함수에는 권한과 표시 처리를 마친 목록 한 행만 전달한다. */
    static <T> ExcelTable.Column<T> column(String name,int width,Function<T,?> value) {
        return new ExcelTable.Column<>(name,width,value);
    }

    /** 관리 화면의 한국 시각을 초 단위로 표시하고 누락 값은 빈 칸으로 둔다. */
    static String time(Instant at) {
        return at == null ? null : DISPLAY.format(at);
    }
    /** 모든 내보내기가 같은 시각 표현을 쓴다. */
    DateTimeFormatter DISPLAY = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss").withZone(ZoneId.of("Asia/Seoul"));
}
