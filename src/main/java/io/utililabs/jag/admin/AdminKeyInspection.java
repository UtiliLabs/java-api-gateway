package io.utililabs.jag.admin;

import io.utililabs.jag.shared.JdbcRows;
import io.utililabs.jag.configuration.InstallationCheck;
import io.utililabs.jag.configuration.InstallationFinding;
import io.utililabs.jag.keymaterial.MfaProtection;
import io.utililabs.jag.keymaterial.PersonalDataProtection;
import io.utililabs.jag.keymaterial.PersonalDataProtection.Field;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * 설치 검사와 관리 노드 기동에서 DB에 남은 보호 값과 외부 키를 대조한다.
 * 용도와 버전마다 대표 암호문 하나만 확인한다. 화면·감사·예외에 원문이나 대상 ID를 내보내지 않는다.
 */
public final class AdminKeyInspection implements InstallationCheck {
    private final JdbcClient db;
    private final MfaProtection mfa;
    private final PersonalDataProtection personal;

    /** 실제 계정 서비스와 같은 키 객체를 사용한다. 관리 역할이 없는 서버에는 등록하지 않는다. */
    public AdminKeyInspection(JdbcClient db, MfaProtection mfa, PersonalDataProtection personal) {
        this.db = db;
        this.mfa = mfa;
        this.personal = personal;
    }

    /** 저장된 자격을 읽을 수 없거나 검색 색인이 다르면 실행과 변경을 거절한다. */
    @Override
    public InstallationFinding inspect() {
        try {
            db.sql("""
                    SELECT DISTINCT ON (v.field, substring(v.cipher FROM 1 FOR 4))
                           u.user_id, v.field, v.cipher, v.bidx
                      FROM admin_user u CROSS JOIN LATERAL (VALUES
                           -- 등록 도중의 키는 일회용 세션에 묶여 활성 키와 인증 문맥이 다르다.
                           ('MFA', CASE WHEN u.mfa_enabled THEN u.mfa_secret_enc END, NULL::bytea),
                           ('NAME', u.employee_name_enc, u.employee_name_bidx),
                           ('EMPLOYEE_NO', u.employee_no_enc, u.employee_no_bidx),
                           ('EMAIL', u.email_enc, u.email_bidx),
                           ('PHONE', u.phone_enc, u.phone_bidx),
                           ('ORGANIZATION', u.org_enc, u.org_bidx)
                      ) AS v(field, cipher, bidx)
                     WHERE v.cipher IS NOT NULL
                     ORDER BY v.field, substring(v.cipher FROM 1 FOR 4), u.user_id
                    """).query(row -> {
                var owner = JdbcRows.required(row, "user_id", UUID.class);
                var field = row.getString("field");
                var cipher = row.getBytes("cipher");
                if ("MFA".equals(field)) mfa.requireReadable(owner, cipher);
                else personal.requireReadable(Field.valueOf(field), owner, cipher, row.getBytes("bidx"));
            });
            return InstallationFinding.passed("ADMIN_KEYS", "관리자 보호 키와 저장 값 대조");
        } catch (IllegalStateException invalid) {
            return InstallationFinding.failed("ADMIN_KEYS", "DB에 저장된 관리자 보호 정보와 키가 맞지 않습니다. 같은 설치의 이전 키와 색인 키를 확인하십시오.");
        }
    }
}
