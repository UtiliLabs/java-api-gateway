package io.utililabs.jag.bootstrap;

import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.sql.SQLException;
import java.util.Arrays;
import io.utililabs.jag.bootstrap.setup.SetupOptions;
import io.utililabs.jag.bootstrap.setup.SetupProcedure;
import io.utililabs.jag.bootstrap.setup.SetupRefused;
import io.utililabs.jag.bootstrap.setup.SetupReport;
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor;
import org.springframework.core.env.StandardEnvironment;

/**
 * 설치 전용 명령 진입점. Spring 외부 설정만 바인딩한다. 애플리케이션 컨텍스트, 리스너, 배치 작업은 열지 않는다.
 * CLI 인자로 비밀을 받지 않으며 실패 메시지에 원래 예외·SQL·접속 문자열을 포함하지 않는다.
 */
public final class SetupCommand {
    private static final String USAGE = """
            jag setup <명령> [--json]

              check    [--tomcat 경로]            설치 전 점검. 아무것도 바꾸지 않습니다
              init     [--profile quickstart] [--tomcat 경로]  테이블·기본 데이터·최초 관리자를 만듭니다
                       [--mfa required|optional] 기본은 필수입니다. 인증 기기를 쓸 수 없는 망에서만 선택 설치합니다.
                       [--setup-link email|handover] 기본은 이메일입니다. 메일이 없으면 handover를 명시해 재인증 후 직접 전달합니다.
              status                              설치 상태와 남은 단계
              verify   [--host 이름] [--ca 파일]   배포한 서버가 실제로 응답하는지 확인
              upgrade  --backup-ref 백업 --drain-ref 중지근거
              takeover --instance ID --reason 사유 --operator 확인자    폐기한 서버의 인스턴스 ID를 새 서버가 이어 씁니다
              recover  --backup-ref 백업 --reason 사유 --operator 확인자  DB를 백업에서 복원한 뒤 한 번 실행합니다

            jag journal <recover|replay-held> --path 저널루트 --instance ID --reason 사유 --operator 확인자
              recover는 중지한 노드의 기록만 적재합니다. replay-held는 보류한 기록을 원래 큐로 옮깁니다.

            init·upgrade·takeover·recover와 저널 복구는 대상을 확인받고 실행합니다.
            무인 실행은 check가 알려 준 대상으로 --target 환경/DB/스키마 --approve <명령>을 함께 적습니다.
            비밀번호는 인자로 받지 않습니다. 보호된 설정 파일이나 환경 변수에 둡니다.
            """;

    private SetupCommand() {}

    /** 명령을 한 번 실행한다. 정상 0, 사용법 2, 환경·계약 오류 3, 대상 미확인 4, 적용 실패 5를 반환한다. */
    public static int run(String[] args) {
        var output = new PrintWriter(System.err, true, StandardCharsets.UTF_8);
        var report = new SetupReport(output, Arrays.asList(args).contains("--json"));
        if (args.length == 0 || Arrays.asList(args).contains("--help")) {
            output.print(USAGE);
            output.flush();
            return args.length == 0 ? 2 : 0;
        }
        SetupOptions options;
        try {
            options = SetupOptions.parse(args);
        } catch (IllegalArgumentException invalid) {
            return report.finish(2, "USAGE", "setup --help");
        }
        var env = new StandardEnvironment();
        var procedure = new SetupProcedure(options, report, env);
        try {
            ConfigDataEnvironmentPostProcessor.applyTo(env);
            return procedure.run();
        } catch (SetupRefused refused) {
            return report.finish(3, refused.state(), refused.getMessage());
        } catch (SQLException | RuntimeException failure) {
            // 연결 실패에는 원인이 비밀번호나 주소를 포함할 수 있어 단계와 다음 조치만 공개한다.
            return procedure.applying() ? report.finish(5, "APPLY_INCOMPLETE", "setup status")
                    : report.finish(3, "SETUP_CONFIGURATION_OR_DB", "보호 설정·TLS·DB 권한 확인");
        }
    }
}
