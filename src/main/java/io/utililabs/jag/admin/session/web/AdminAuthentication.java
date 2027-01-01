package io.utililabs.jag.admin.session.web;

import io.utililabs.jag.admin.session.AdminSessionService.Subject;
import io.utililabs.jag.admin.session.SessionCredential;
import io.utililabs.jag.shared.SafeFailure;
import java.util.List;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * 필터가 확인한 세션이다. 메뉴 권한은 담지 않는다. 권한은 실행 트랜잭션에서 DB로 다시 계산한다.
 * 추가 인증이나 비밀번호 변경이 남은 세션은 로그인 단계 경로만 쓸 수 있다.
 */
public final class AdminAuthentication extends AbstractAuthenticationToken {
    /** 인증을 모두 마친 세션. */
    public static final String SESSION = "ADMIN_SESSION";
    /** 추가 인증이나 비밀번호 변경을 기다리는 제한 세션. */
    public static final String STAGE = "ADMIN_STAGE";
    private static final long serialVersionUID = 1L;
    private final transient Subject subject;
    private final transient SessionCredential credential;

    AdminAuthentication(Subject subject, SessionCredential credential) {
        super(List.of(new SimpleGrantedAuthority(subject.complete() ? SESSION : STAGE)));
        this.subject = subject;
        this.credential = credential;
        setAuthenticated(true);
    }

    /** 현재 요청의 인증 결과다. 보안 체인을 거치지 않았거나 로그인하지 않았으면 거절한다. */
    public static AdminAuthentication current() {
        if (SecurityContextHolder.getContext().getAuthentication() instanceof AdminAuthentication found) {
            return found;
        }
        throw SafeFailure.unauthenticated();
    }

    /** 현재 요청이 모든 인증 단계를 마쳤는지 확인한다. 로그인 전에도 열리는 경로에서만 쓴다. */
    public static boolean completed() {
        return SecurityContextHolder.getContext().getAuthentication() instanceof AdminAuthentication found
                && found.subject.complete();
    }

    /** 실행 트랜잭션에서 세션을 다시 확인할 때 쓰는 다이제스트다. */
    public SessionCredential credential() {
        return credential;
    }

    /** 필터 시점에 확인한 주체다. 변경 권한의 근거로 쓰지 않는다. */
    public Subject subject() {
        return subject;
    }

    @Override
    public Object getCredentials() {
        return null;
    }

    @Override
    public Object getPrincipal() {
        return subject.login();
    }
}
