package io.utililabs.jag.notification.channel;

import io.utililabs.jag.notification.MailRelay;
import io.utililabs.jag.shared.SafeFailure;
import java.net.URI;
import java.util.*;
import org.springframework.core.env.Environment;

/** 주소 입력 시 외부 DNS나 SMTP에 연결하지 않는다. 실제 HTTP 연결에서도 원점과 연결 대상을 재확인한다. */
public final class AlertAddresses {
    private final Set<Origin> allowed;
    private final Environment environment;
    private record Origin(String host,int port) {}

    /** 승인 원점은 전체 호스트명과 실효 포트가 일치해야 한다. 공란이면 HTTP 전달을 허용하지 않는다. */
    public AlertAddresses(Environment env) {
        environment=env;
        var origins=new HashSet<Origin>();
        for (String entry:env.getProperty("jag.alert.origins","").split(",")) {
            if (entry.isBlank()) continue;
            var uri=parse(entry.strip());
            if (!uri.getRawPath().isEmpty() || uri.getRawQuery()!=null) throw invalid();
            origins.add(origin(uri));
        }
        allowed=Set.copyOf(origins);
    }

    /** 메일은 설치자가 지정한 중계 서버만 사용한다. 채널에는 수신 주소만 입력한다. */
    public void validate(AlertDestination.Transport transport,String address) {
        if (address==null || address.isBlank() || address.length()>2048
                || address.codePoints().anyMatch(Character::isISOControl)) throw invalid();
        if (transport==AlertDestination.Transport.EMAIL) {
            if (!MailRelay.singleAddress(address)) throw invalid();
            mailRelay();
            return;
        }
        var uri=parse(address);
        if (!allowed.contains(origin(uri)) || uri.getRawPath().length()<2) throw invalid();
    }

    /** 계정 전달과 실행 자원을 공유하지 않고 같은 설치 프로필을 사용한다. */
    public MailRelay mailRelay() {
        try {
            var implicit=environment.getProperty("jag.mail.implicit-tls",Boolean.class,false);
            return MailRelay.create(environment.getRequiredProperty("jag.mail.host"),
                    environment.getProperty("jag.mail.port",Integer.class,implicit?465:587),implicit,
                    environment.getRequiredProperty("jag.mail.from"),environment.getProperty("jag.mail.username"),
                    environment.getProperty("jag.mail.password"));
        } catch (IllegalArgumentException | IllegalStateException failure) {
            throw SafeFailure.invalid("address","설치된 SMTP 중계 설정을 확인하세요.");
        }
    }

    private static URI parse(String value) {
        URI uri;
        try { uri=URI.create(value); }
        catch (IllegalArgumentException failure) { throw invalid(); }
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost()==null || uri.getRawUserInfo()!=null
                || uri.getRawFragment()!=null || uri.getPort()==0 || uri.getPort()>65535
                || uri.getRawAuthority().endsWith(":") || !uri.equals(uri.normalize())) throw invalid();
        return uri;
    }

    private static Origin origin(URI uri) {
        return new Origin(uri.getHost().toLowerCase(Locale.ROOT),uri.getPort()<0?443:uri.getPort());
    }

    private static SafeFailure invalid() {
        return SafeFailure.invalid("address","수신 주소 또는 승인된 HTTPS 목적지를 확인하세요.");
    }
}
