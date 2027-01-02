package io.utililabs.jag.notification;

import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Semaphore;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;

/**
 * 설치자가 지정한 SMTP 중계 서버에만 단일 수신자 텍스트 메일을 보낸다.
 * 운영 알림과 계정 전달은 별도 인스턴스로 격리한다. DB 트랜잭션을 마친 뒤 호출한다.
 */
public final class MailRelay {
    private final JavaMailSender sender;
    private final String from;
    private final Semaphore slots = new Semaphore(4);

    MailRelay(JavaMailSender sender, String from) {
        this.sender = sender;
        this.from = from;
    }

    /** 연결을 열지 않고 TLS 전용 발송기를 구성한다. 인증 정보는 두 항목을 함께 지정하거나 모두 생략한다. */
    public static MailRelay create(String host, int port, boolean implicit, String from, String username, String password) {
        if (host == null || host.length() > 253 || !host.matches("[a-zA-Z0-9.-]+") || host.startsWith(".")
                || host.endsWith(".") || host.contains("..") || port < 1 || port > 65535 || !singleAddress(from)
                || (username == null) != (password == null)
                || username != null && username.isBlank() || password != null && password.isBlank()) {
            throw new IllegalArgumentException("메일 중계 설정을 확인하세요.");
        }
        var sender = new JavaMailSenderImpl();
        sender.setDefaultEncoding(StandardCharsets.UTF_8.name());
        sender.setHost(host);
        sender.setPort(port);
        sender.setUsername(username);
        sender.setPassword(password);
        var options = sender.getJavaMailProperties();
        options.setProperty("mail.smtp.auth", Boolean.toString(username != null));
        options.setProperty("mail.smtp.ssl.checkserveridentity", "true");
        options.setProperty("mail.smtp.ssl.enable", Boolean.toString(implicit));
        options.setProperty("mail.smtp.starttls.enable", Boolean.toString(!implicit));
        options.setProperty("mail.smtp.starttls.required", Boolean.toString(!implicit));
        // 중계 서버 지연 시 관리 요청을 무한 대기시키지 않는다. 단위는 밀리초다.
        options.setProperty("mail.smtp.connectiontimeout", "3000");
        options.setProperty("mail.smtp.timeout", "5000");
        options.setProperty("mail.smtp.writetimeout", "5000");
        return new MailRelay(sender, from);
    }

    /** 표시 이름·그룹·복수 주소·줄바꿈이 섞인 값은 거절한다. */
    public static boolean singleAddress(String address) {
        if (address == null || address.length() > 254 || address.chars().anyMatch(Character::isISOControl)) {
            return false;
        }
        try {
            var parsed = new InternetAddress(address, true);
            return !parsed.isGroup() && address.equals(parsed.getAddress()) && parsed.getPersonal() == null;
        } catch (AddressException invalid) {
            return false;
        }
    }

    /** 중계 서버가 접수한 경우만 참이다. 한도 초과나 결과 불명 시 원문을 보관하거나 자동 재발송하지 않는다. */
    public boolean send(String to, String subject, String body) {
        if (!singleAddress(to) || subject == null || subject.chars().anyMatch(Character::isISOControl)
                || body == null || !slots.tryAcquire()) return false;
        try {
            var message = new SimpleMailMessage();
            message.setFrom(from);
            message.setTo(to);
            message.setSubject(subject);
            message.setText(body);
            sender.send(message);
            return true;
        } catch (RuntimeException failure) {
            // 공급자 예외에는 메일 주소와 메시지 원문이 들어갈 수 있다.
            return false;
        } finally {
            slots.release();
        }
    }
}
