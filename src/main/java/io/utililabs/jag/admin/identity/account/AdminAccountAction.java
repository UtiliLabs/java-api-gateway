package io.utililabs.jag.admin.identity.account;

import java.util.Arrays;
import java.util.Optional;

import io.utililabs.jag.audit.AuditAction;

/** 계정 상세에서 실행하는 조치다. 조치마다 필요한 권한과 작업 이력의 종류가 정해져 있다. */
public enum AdminAccountAction {
    /** 로그인 실패 잠금 해제. */ UNLOCK("unlock", "operate", AuditAction.UNLOCK, "잠금 해제"),
    /** 비밀번호 초기화. */ PASSWORD_RESET("password-reset", "operate", AuditAction.PASSWORD, "비밀번호 초기화"),
    /** 추가 인증 재등록. */ MFA_RESET("mfa-reset", "operate", AuditAction.MFA, "추가 인증 재등록"),
    /** 모든 세션 종료. */ SESSION_REVOKE("session-revoke", "operate", AuditAction.SESSION, "세션 강제 종료"),
    /** 사용 중지. */ DISABLE("disable", "status", AuditAction.STATUS, "사용 중지"),
    /** 사용 재개. */ ENABLE("enable", "edit", AuditAction.STATUS, "사용 재개"),
    /** 계정 삭제. */ RETIRE("retire", "delete", AuditAction.DELETE, "계정 삭제"),
    /** 가린 개인정보 일시 조회. */ REVEAL("reveal", "sensitive", AuditAction.REVEAL, "개인정보 조회");

    private final String path;
    private final String permission;
    private final AuditAction audit;
    private final String title;

    AdminAccountAction(String path, String permission, AuditAction audit, String title) {
        this.path = path;
        this.permission = "admin-accounts:" + permission;
        this.audit = audit;
        this.title = title;
    }

    /** 경로에 적힌 이름으로 찾는다. 없는 조치면 비어 있다. */
    public static Optional<AdminAccountAction> of(String path) {
        return Arrays.<AdminAccountAction>stream(values()).filter(action -> action.path.equals(path)).findFirst();
    }

    /** 실행에 필요한 권한 키다. */
    public String permission() {
        return permission;
    }

    AuditAction audit() {
        return audit;
    }

    String title() {
        return title;
    }
}
