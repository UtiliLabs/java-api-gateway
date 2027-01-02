package io.utililabs.jag.bootstrap.setup;

import static java.util.Objects.requireNonNull;
import java.sql.SQLException;
import io.utililabs.jag.transaction.JournalMaintenance;
import java.util.List;
import java.util.Map;
import org.springframework.core.env.MapPropertySource;
import io.utililabs.jag.admin.FirstAdministrator;
import io.utililabs.jag.admin.RestoredSessions;
import io.utililabs.jag.bootstrap.setup.SetupOptions.Command;
import io.utililabs.jag.configuration.DatabaseTarget;
import io.utililabs.jag.configuration.DeploymentEnvironment;
import io.utililabs.jag.configuration.InstanceRecovery;
import io.utililabs.jag.configuration.InstanceRecovery.Instance;
import io.utililabs.jag.configuration.SchemaInstallation;
import io.utililabs.jag.configuration.SchemaInstallation.Change;
import io.utililabs.jag.configuration.SchemaInstallation.State;
import org.springframework.core.env.ConfigurableEnvironment;

/**
 * 설치 명령 하나의 실행 순서다. 어느 명령이든 설정과 대상 DB를 먼저 확인하고, 실패한 항목이 있으면 바꾸지 않는다.
 * 대상을 확인받은 뒤에만 변경을 시작하며 실제 변경은 각 소유 모듈이 자기 트랜잭션에서 한다.
 */
public final class SetupProcedure {
    private final SetupOptions options;
    private final SetupReport report;
    private final ConfigurableEnvironment env;
    private boolean applying;

    /** 외부 설정을 읽은 환경을 받는다. 대화형 입력은 이 환경에 더해진다. */
    public SetupProcedure(SetupOptions options, SetupReport report, ConfigurableEnvironment env) {
        this.options = options;
        this.report = report;
        this.env = env;
    }

    /** 변경을 시작한 뒤 실패했으면 참이다. 호출자가 결과를 다시 확인하라고 안내한다. */
    public boolean applying() {
        return applying;
    }

    /** 정상 0, 환경·계약 오류 3, 대상 미확인 4를 돌려준다. */
    public int run() throws SQLException {
        var command = options.command();
        // 설치 대상과 저널의 기준 디렉터리가 달라지지 않게 명시한 BASE를 이 명령의 환경에만 적용한다.
        String tomcat = options.value(SetupOptions.TOMCAT);
        if (tomcat != null) {
            env.getPropertySources().addFirst(new MapPropertySource("jagSetupTomcat", requireNonNull(Map.of("catalina.base", tomcat))));
        }
        if (command == Command.INIT && options.interactive()) {
            SetupDialogue.complete(env, options.trial());
        }
        var host = new HostInspection(env, report);
        if (!host.settings()) {
            return report.finish(3, "SETTINGS_REQUIRED", "빠진 설정을 추가한 뒤 다시 실행");
        }
        var environment = DeploymentEnvironment.valueOf(env.getRequiredProperty("jag.environment"));
        if (command == Command.CHECK || command == Command.INIT || command == Command.UPGRADE) {
            host.inspect(environment);
        }
        if (command == Command.CHECK || command == Command.INIT) {
            report.addAll(TomcatInspection.inspect(env, options.value(SetupOptions.TOMCAT)));
        }
        var database = database(environment);
        var examined = database.examine();
        report.addAll(examined.findings());
        if (!examined.passed()) {
            return report.finish(3, "DATABASE_NOT_READY", "DB 항목을 고친 뒤 setup check");
        }
        var installation = database.installation();
        var state = installation.inspect();
        if (state == State.CONFLICT) {
            return report.finish(3, "SCHEMA_CONFLICT", "비어 있는 JAG 전용 스키마인지, WAR와 DB의 버전·환경이 맞는지 확인");
        }
        if (command != Command.STATUS && (state == State.INSTALLED || state == State.UPGRADE_REQUIRED)
                && !report.blocked()) {
            host.verifyStoredKeys(database.installationDataSource(), environment);
            if (report.blocked()) {
                return report.finish(3, "KEYS_NOT_READY", "기존 키 저장소·버전과 DB 백업의 일치 여부 확인");
            }
        }
        return switch (command) {
            case STATUS -> status(installation, state);
            case CHECK -> check(database, state, examined.target());
            case VERIFY -> verify(database, environment, state);
            case INIT -> init(database, environment, state, examined.target());
            case UPGRADE -> upgrade(database, environment, state, examined.target());
            case JOURNAL_GAP, JOURNAL_RECOVER, JOURNAL_REPLAY, JOURNAL_IMPORT -> journal(database, environment, state, examined.target());
            case TAKEOVER, RECOVER -> restore(database, environment, state, examined.target());
        };
    }

    private int status(SchemaInstallation installation, State state) {
        report.say("스키마 버전: " + (installation.version().isEmpty() ? "없음" : installation.version()));
        describe(installation.pending());
        if (state == State.INSTALLED && installation.trial()) {
            report.say("시험용 Quick Start로 설치한 DB입니다. 운영으로 바꿔 쓸 수 없습니다.");
        }
        return report.finish(0, state.name(), next(state));
    }

    private int check(DatabaseTarget database, State state, String target) {
        if (state == State.INSTALLED) {
            report.add(database.privileges());
        }
        return report.blocked() ? report.finish(3, "NOT_READY", "실패 항목을 고친 뒤 setup check")
                : report.finish(0, state.name(), next(state) + " (대상 " + target + ")");
    }

    private int verify(DatabaseTarget database, DeploymentEnvironment environment, State state) {
        if (state != State.INSTALLED) {
            return report.finish(3, state.name(), next(state));
        }
        report.add(database.privileges());
        new DeploymentInspection(env, report, options.value(SetupOptions.HOST), options.value(SetupOptions.CA))
                .inspect(instances(database, environment));
        return report.blocked() ? report.finish(3, "NOT_READY", "실패 항목을 고친 뒤 setup verify")
                : report.finish(0, "VERIFIED", "관리 화면에 로그인");
    }

    private int init(DatabaseTarget database, DeploymentEnvironment environment, State state, String target) throws SQLException {
        var installation = database.installation();
        refuseTrial(installation, environment, state);
        if (state == State.INSTALLED) {
            report.add(database.privileges());
            return report.blocked() ? report.finish(3, "NOT_READY", "DB 권한 확인") : report.finish(0, "ALREADY_INSTALLED", "setup verify");
        }
        if (state == State.UPGRADE_REQUIRED || report.blocked()) {
            return report.finish(3, report.blocked() ? "NOT_READY" : state.name(),
                    report.blocked() ? "실패 항목을 고친 뒤 setup init" : next(state));
        }
        report.say("\n대상: " + target + (options.trial() ? " · 시험용 Quick Start" : ""));
        describe(installation.pending());
        report.say("인증 앱 " + ("optional".equals(options.value(SetupOptions.MFA)) ? "선택" : "필수")
                + " · 설정 링크 " + ("handover".equals(options.value(SetupOptions.SETUP_LINK)) ? "직접 전달" : "본인 이메일"));
        report.say("최초 관리자 admin은 설치 안내의 초기 비밀번호로 로그인한 뒤 즉시 변경해야 합니다.");
        if (!options.confirmed(target)) {
            return unconfirmed(target);
        }
        var trial = options.trial() ? TrialHttpPlan.read() : null;
        applying = true;
        var administrator = new FirstAdministrator(database.installationDataSource());
        installation.install(() -> administrator.create(environment,
                "optional".equals(options.value(SetupOptions.MFA)), "handover".equals(options.value(SetupOptions.SETUP_LINK)),
                () -> {
                    if (trial != null) {
                        installation.markTrial();
                        trial.install(database.installationDataSource(), environment);
                    }
                }));
        if (trial != null) trial.describe(report);
        report.add(database.privileges());
        if (report.blocked()) {
            return report.finish(5, "PRIVILEGES_INCOMPLETE", "실행 계정 권한을 확인한 뒤 setup check");
        }
        return report.finish(0, State.INSTALLED.name(), "WAR를 배포하고 기동한 뒤 setup verify");
    }

    /** 시험용 설치는 비운영 환경의 새 DB에서만 시작한다. 쓰던 DB를 나중에 시험용으로 바꾸지 않는다. */
    private void refuseTrial(SchemaInstallation installation, DeploymentEnvironment environment, State state) {
        if (!options.trial()) {
            return;
        }
        if (environment == DeploymentEnvironment.PROD) {
            throw new SetupRefused("PROFILE_NOT_ALLOWED", "운영 환경에는 시험용 Quick Start를 설치할 수 없습니다.");
        }
        if (state == State.UPGRADE_REQUIRED || state == State.INSTALLED && !installation.trial()) {
            throw new SetupRefused("PROFILE_NOT_ALLOWED", "이미 쓰고 있는 DB입니다. 시험용 Quick Start에는 빈 전용 DB를 준비하십시오.");
        }
    }

    private int upgrade(DatabaseTarget database, DeploymentEnvironment environment, State state, String target) throws SQLException {
        if (report.blocked()) {
            return report.finish(3, "NOT_READY", "사전 점검 실패 항목을 고친 뒤 setup check");
        }
        if (state != State.UPGRADE_REQUIRED) {
            return report.finish(state == State.INSTALLED ? 0 : 3, state == State.INSTALLED ? "ALREADY_CURRENT" : state.name(), next(state));
        }
        var installation = database.installation();
        var changes = installation.pending();
        report.say("\n대상: " + target + " · 현재 버전 " + installation.version());
        describe(changes);
        var running = instances(database, environment).stream().filter(element -> element.alive()).map(element -> element.name()).toList();
        if (!running.isEmpty() && !changes.stream().allMatch(element -> element.rolling())) {
            throw new SetupRefused("INSTANCES_RUNNING", "이전 버전과 함께 실행할 수 없는 변경입니다. 모든 인스턴스를 중지한 뒤 다시 실행하십시오: "
                    + String.join(", ", running));
        }
        if (!options.confirmed(target)) {
            return unconfirmed(target);
        }
        applying = true;
        installation.upgrade(options.value(SetupOptions.BACKUP), options.value(SetupOptions.DRAIN));
        report.add(database.privileges());
        if (report.blocked()) {
            return report.finish(5, "PRIVILEGES_INCOMPLETE", "실행 계정 권한을 확인한 뒤 setup check");
        }
        return report.finish(0, State.INSTALLED.name(), "인스턴스를 한 대씩 새 WAR로 교체");
    }

    private int restore(DatabaseTarget database, DeploymentEnvironment environment, State state, String target) {
        if (state != State.INSTALLED) {
            return report.finish(3, state.name(), next(state));
        }
        boolean takeover = options.command() == Command.TAKEOVER;
        report.say(takeover ? "\n이전 서버를 중지하고 다시 켜지지 않게 했는지 확인하십시오. 두 서버가 같은 ID를 쓰면 거래 ID가 겹칩니다."
                : "\nDB와 키를 같은 시점의 백업으로 복원했고 모든 인스턴스를 중지했는지 확인하십시오.");
        if (!options.confirmed(target)) {
            return unconfirmed(target);
        }
        var recovery = new InstanceRecovery(database.installationDataSource(), environment);
        applying = true;
        try {
            if (takeover) {
                recovery.takeover(options.value(SetupOptions.INSTANCE), options.value(SetupOptions.REASON), options.value(SetupOptions.OPERATOR));
                return report.finish(0, "TAKEN_OVER", "새 서버에서 같은 인스턴스 ID로 기동");
            }
            long epoch = recovery.restored(options.value(SetupOptions.BACKUP), options.value(SetupOptions.REASON),
                    options.value(SetupOptions.OPERATOR), new RestoredSessions(database.installationDataSource())::revoke);
            return report.finish(0, "RECOVERED", "복구 세대 " + epoch + " · 한 대씩 기동한 뒤 setup verify");
        } catch (IllegalStateException refused) {
            // 복구 규칙의 거절 문구에는 비밀이 없다. 거절하면 트랜잭션이 통째로 취소된다.
            throw new SetupRefused("NOT_ALLOWED", refused.getMessage());
        }
    }

    private int journal(DatabaseTarget database, DeploymentEnvironment environment, State state, String target) {
        if (state != State.INSTALLED) return report.finish(3, state.name(), next(state));
        String instance = options.value(SetupOptions.INSTANCE);
        if (options.command() == Command.JOURNAL_GAP) {
            var gap = new io.utililabs.jag.transaction.JournalGapConfirmation.Range(
                    java.util.UUID.fromString(options.value(SetupOptions.BOOT)),
                    Long.parseLong(options.value(SetupOptions.FIRST)), Long.parseLong(options.value(SetupOptions.LAST)),
                    options.value(SetupOptions.LOSS));
            String scope = target + "/" + instance + "/" + gap.scope();
            report.say("회수 불가 구간 확정 " + scope);
            if (!options.confirmed(scope)) return unconfirmed(scope);
            applying = true;
            try {
                new io.utililabs.jag.transaction.JournalGapConfirmation(database.runtimeDataSource())
                        .confirm(environment.name(), instance, gap, options.value(SetupOptions.OPERATOR),
                                options.value(SetupOptions.REASON));
                return report.finish(0, "GAP_RECORDED", "거래 상대 원장과 영향 범위 확인");
            } catch (RuntimeException conflict) {
                return report.finish(5, "GAP_UNCONFIRMED", "노드 중지·회차·적재 순번·기존 구간·감사를 확인하십시오.");
            }
        }
        boolean replay = options.command() == Command.JOURNAL_REPLAY;
        report.say("저널 작업 대상 " + target + " · " + instance);
        String identity = target + "/" + instance;
        if (!options.confirmed(identity)) return unconfirmed(identity);
        var operation = new JournalMaintenance(database.runtimeDataSource(),
                env.getProperty("jag.stats.enabled", Boolean.class, true));
        var request = new JournalMaintenance.Request(environment.name(), instance,
                java.nio.file.Path.of(options.value(SetupOptions.PATH)), options.value(SetupOptions.OPERATOR),
                options.value(SetupOptions.REASON), replay,
                options.command() == Command.JOURNAL_IMPORT
                        ? io.utililabs.jag.bootstrap.node.NodeSettingsReader.directory(env, instance) : null);
        applying = true;
        try {
            var result = operation.execute(request);
            report.add(io.utililabs.jag.configuration.InstallationFinding.passed("JOURNAL_COUNTS",
                    "처리 " + result.processed() + " · 대기 " + result.pending() + " · 보류 " + result.held()));
            if (result.held() != 0 || !replay && result.pending() != 0) {
                return report.finish(5, "JOURNAL_PENDING", "보류 원인과 지연 재전달 기록 확인");
            }
            return report.finish(0, replay ? "REPLAYED" : "LOADED", replay ? "journal recover 또는 원래 노드 재기동" : "거래 대조");
        } catch (RuntimeException failure) {
            return report.finish(5, "JOURNAL_INCOMPLETE", "노드 중지와 경로·권한·보류 원인·감사 확인 후 잔여 기록 대조");
        }
    }

    private int unconfirmed(String target) {
        return report.finish(4, "TARGET_NOT_CONFIRMED", "--target " + target + " --approve " + options.command().code());
    }

    private void describe(List<Change> changes) {
        changes.forEach(change -> report.say("적용할 변경 " + change.version() + " " + change.description()
                + (change.rolling() ? " · 인스턴스를 켠 채 적용 가능" : "")));
    }

    private static List<Instance> instances(DatabaseTarget database, DeploymentEnvironment environment) {
        return new InstanceRecovery(database.installationDataSource(), environment).instances();
    }

    private DatabaseTarget database(DeploymentEnvironment environment) {
        try {
            return new DatabaseTarget(env.getRequiredProperty("spring.datasource.url"), env.getRequiredProperty("jag.setup.schema"),
                    environment, env.getRequiredProperty("jag.setup.root-certificate"),
                    env.getRequiredProperty("jag.setup.migration.username"), env.getRequiredProperty("jag.setup.migration.password"),
                    env.getRequiredProperty("spring.datasource.username"), env.getRequiredProperty("spring.datasource.password"));
        } catch (IllegalArgumentException invalid) {
            throw new SetupRefused("SETTINGS_INVALID", invalid.getMessage());
        }
    }

    private static String next(State state) {
        return switch (state) {
            case EMPTY, NEEDS_MIGRATION, NEEDS_ADMIN -> "setup init";
            case INSTALLED -> "setup verify";
            case UPGRADE_REQUIRED -> "setup upgrade";
            case CONFLICT -> "스키마·이력 확인";
        };
    }
}
