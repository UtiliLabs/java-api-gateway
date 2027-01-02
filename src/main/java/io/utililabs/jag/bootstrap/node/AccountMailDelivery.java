package io.utililabs.jag.bootstrap.node;

import io.utililabs.jag.admin.SetupLinkDelivery;
import io.utililabs.jag.notification.MailRelay;
import java.net.URI;
import org.springframework.core.env.Environment;

/** 인증 모듈에는 메일 설정이나 전송 객체를 노출하지 않는다. 요청 Host·프록시 헤더로 링크를 구성하지 않는다. */
final class AccountMailDelivery implements SetupLinkDelivery {
    private final MailRelay relay;
    private final String console;

    private AccountMailDelivery(MailRelay relay, String console) {
        this.relay = relay;
        this.console = console;
    }

    /** 직접 전달에는 호출되지 않는다. 설정 누락은 메일 발급만 중단하며 다른 관리 기능은 유지한다. */
    static SetupLinkDelivery configured(Environment env) {
        try {
            var url = consoleAddress(env.getRequiredProperty("jag.admin.console-url"));
            var implicit = env.getProperty("jag.mail.implicit-tls", Boolean.class, false);
            var relay = MailRelay.create(env.getRequiredProperty("jag.mail.host"),
                    env.getProperty("jag.mail.port", Integer.class, implicit ? 465 : 587), implicit,
                    env.getRequiredProperty("jag.mail.from"), env.getProperty("jag.mail.username"),
                    env.getProperty("jag.mail.password"));
            return new AccountMailDelivery(relay, url);
        } catch (IllegalArgumentException | IllegalStateException | org.springframework.core.convert.ConversionException invalid) {
            return SetupLinkDelivery.UNAVAILABLE;
        }
    }

    static String consoleAddress(String address) {
        URI uri = URI.create(address);
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getRawUserInfo() != null
                || uri.getPort() == 0 || uri.getPort() > 65535 || uri.getRawAuthority().endsWith(":")
                || uri.getRawQuery() != null || uri.getRawFragment() != null
                || !uri.getRawPath().matches("(/[A-Za-z0-9_-][A-Za-z0-9._-]*)*/admin/ui/")) {
            throw new IllegalArgumentException("관리 화면 HTTPS 주소를 확인하세요.");
        }
        return uri.toASCIIString();
    }

    /** 지정된 중계 서버 설정이 정상이다. 실제 접수는 저장 후에만 시도한다. */
    @Override
    public boolean available() {
        return true;
    }

    /** 일회용 토큰은 브라우저가 서버에 전송하지 않는 URL 조각으로만 전달한다. */
    @Override
    public boolean send(String login, String email, String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{32,128}")) return false;
        return relay.send(email, "JAG 관리자 비밀번호 설정",
                "본인이 요청한 경우에만 아래 주소에서 비밀번호를 설정하세요.\n"
                + "발급 후 30분 이내에 한 번만 사용할 수 있습니다. 다른 사람에게 전달하지 마세요.\n\n"
                + console + "#setup=" + token);
    }
}
