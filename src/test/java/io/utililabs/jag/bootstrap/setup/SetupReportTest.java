package io.utililabs.jag.bootstrap.setup;

import io.utililabs.jag.configuration.InstallationFinding;
import java.io.PrintWriter;
import java.io.StringWriter;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;

/** 무인 실행에서는 화면 전용 설명이 섞이지 않고 오류·종료 코드·재개 위치가 한 줄로 나온다. */
class SetupReportTest {
    @Test
    void jsonDoesNotIncludeInteractiveGuidance() {
        var buffer = new StringWriter();
        var report = new SetupReport(new PrintWriter(buffer), true);
        report.say("대화형 설치 전용");
        report.add(InstallationFinding.warned("TOMCAT", "위치 확인"));
        assertFalse(report.blocked());
        report.add(InstallationFinding.failed("DATABASE", "권한 확인"));
        assertTrue(report.blocked());
        assertEquals(3, report.finish(3, "NOT_READY", "setup check"));
        var output = buffer.toString();
        assertEquals(1, output.lines().count());
        assertFalse(output.contains("대화형"));
        var json = JsonMapper.shared().readTree(output);
        assertEquals(3, json.path("exit").asInt());
        assertEquals("NOT_READY", json.path("state").asString());
        assertEquals(2, json.path("items").size());
    }
}
