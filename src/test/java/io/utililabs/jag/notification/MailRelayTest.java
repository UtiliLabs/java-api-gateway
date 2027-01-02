package io.utililabs.jag.notification;

import org.junit.jupiter.api.Test;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** SMTP에 보내기 전에 단일 주소와 발신 경계를 확인한다. 외부에 실제로 발송하지 않는다. */
class MailRelayTest {
    @Test
    void onlyOneRecipientPerMessage() {
        var sender = mock(JavaMailSender.class);
        var relay = new MailRelay(sender, "gateway@example.invalid");
        for (String address : new String[]{"a@example.invalid,b@example.invalid", "a@example.invalid\r\nBcc: b@example.invalid",
                "Team <a@example.invalid>", "team:a@example.invalid;", ""}) {
            assertFalse(relay.send(address, "안내", "시험"));
        }
        verifyNoInteractions(sender);
        assertTrue(relay.send("operator@example.invalid", "안내", "시험"));
        var expected = new SimpleMailMessage();
        expected.setFrom("gateway@example.invalid");
        expected.setTo("operator@example.invalid");
        expected.setSubject("안내");
        expected.setText("시험");
        verify(sender).send(expected);
    }
}
