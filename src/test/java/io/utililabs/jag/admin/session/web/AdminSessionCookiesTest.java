package io.utililabs.jag.admin.session.web;

import io.utililabs.jag.admin.session.AdminSessionService;
import io.utililabs.jag.admin.session.AdminSessionService.Subject;
import io.utililabs.jag.admin.session.AdminSessionService.Ticket;
import io.utililabs.jag.admin.session.SessionCredential;
import io.utililabs.jag.admin.session.SessionDevice;
import jakarta.servlet.http.Cookie;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.*;

/** 인증 단계의 혼동, 관리 경로 밖 쿠키 전달과 진단 문자열 노출을 막는 계약이다. */
class AdminSessionCookiesTest {
    @Test
    void completeRequiresExactlyOneValidProofAndCurrentPassword() {
        var id = UUID.randomUUID();
        for (int flags = 0; flags < 16; flags++) {
            var subject = new Subject(id, id, "operator", (flags & 1) != 0, (flags & 2) != 0,
                    (flags & 4) != 0, (flags & 8) != 0);
            assertEquals(flags == 3 || flags == 8, subject.complete());
            var token = new AdminAuthentication(subject, SessionCredential.of(id.toString(), UUID.randomUUID().toString()));
            assertEquals(subject.complete() ? AdminAuthentication.SESSION : AdminAuthentication.STAGE,
                    token.getAuthorities().iterator().next().getAuthority());
        }
    }

    @Test
    void bindCookiesToDeploymentAndClearOnlySessionOnLogout() {
        var cookies = new AdminSessionCookies("/jag");
        var request = new MockHttpServletRequest();
        request.setSecure(true);
        var response = new MockHttpServletResponse();
        var ticket = new Ticket(UUID.randomUUID(), UUID.randomUUID().toString());
        var csrf = cookies.newCsrf(request);
        cookies.write(request, response, ticket, csrf);
        var headers = response.getHeaders("Set-Cookie");
        assertTrue(headers.stream().anyMatch(h -> h.startsWith("__Secure-jag-admin=")
                && h.contains("Path=/jag/admin/api/v1") && h.contains("Secure")
                && h.contains("HttpOnly") && h.contains("SameSite=Strict")));
        assertTrue(headers.stream().anyMatch(h -> h.startsWith("__Secure-jag-csrf=")
                && h.contains("Path=/jag/admin;") && !h.contains("HttpOnly") && h.contains("SameSite=Strict")));
        var session = new Cookie("__Secure-jag-admin", ticket.raw());
        request.setCookies(session);
        assertTrue(cookies.read(request).isEmpty());
        request.setCookies(session, new Cookie("__Secure-jag-csrf", csrf.getToken()));
        var credential = cookies.read(request).orElseThrow();
        assertArrayEquals(AdminSessionService.hash(ticket.raw()), credential.session());
        assertArrayEquals(AdminSessionService.hash(csrf.getToken()), credential.csrf());
        assertFalse(ticket.toString().contains(ticket.raw()));
        assertFalse(credential.toString().contains(csrf.getToken()));
        var cleared = new MockHttpServletResponse();
        cookies.clear(request, cleared);
        var removed = cleared.getHeaders("Set-Cookie");
        assertEquals(1, removed.size());
        assertTrue(removed.getFirst().startsWith("__Secure-jag-admin=") && removed.getFirst().contains("Max-Age=0"));
    }

    @Test
    void classifyWithoutSavingHeadersOrVersion() {
        assertEquals("Edge · Windows", SessionDevice.from("Windows NT 10.0 Chrome/140.0 Safari/11 Edg/141").label());
        assertEquals("Chrome · Android", SessionDevice.from("Android Linux Chrome/140").label());
        assertEquals("Safari · iOS", SessionDevice.from("iPhone Macintosh Version/18 Safari/604").label());
        assertEquals("미확인", SessionDevice.from(null).label());
        assertEquals("미확인", SessionDevice.from("unrecognized 123").label());
        assertEquals("미확인", SessionDevice.from("Chrome/1" + "x".repeat(1024)).label());
    }
}
