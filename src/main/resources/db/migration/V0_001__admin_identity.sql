-- 관리 주체의 UUID와 로그인용 비개인 코드를 분리한다. 보호 값과 검색 인덱스는 한 행에서 교체한다.
CREATE TABLE admin_user (
    user_id uuid PRIMARY KEY,
    login_id varchar(64) NOT NULL CHECK (login_id COLLATE "C" ~ '^[a-z][a-z0-9._-]{2,31}$'),
    employee_name_enc bytea,
    employee_name_bidx bytea,
    employee_no_enc bytea,
    employee_no_bidx bytea UNIQUE,
    email_enc bytea,
    email_bidx bytea,
    phone_enc bytea,
    phone_bidx bytea,
    org_enc bytea,
    org_bidx bytea,
    password_hash text,
    enabled boolean NOT NULL,
    state varchar NOT NULL,
    failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
    locked_until timestamptz,
    last_login_at timestamptz,
    password_changed_at timestamptz NOT NULL,
    password_expires_at timestamptz,
    auth_epoch bigint NOT NULL DEFAULT 1 CHECK (auth_epoch >= 1),
    mfa_enabled boolean NOT NULL DEFAULT false,
    mfa_secret_enc bytea,
    mfa_last_step bigint,
    recovery_hashes bytea[],
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by uuid REFERENCES admin_user,
    updated_at timestamptz,
    updated_by uuid REFERENCES admin_user,
    CHECK (NOT mfa_enabled OR mfa_secret_enc IS NOT NULL),
    CHECK ((employee_name_enc IS NULL) = (employee_name_bidx IS NULL)),
    CHECK ((employee_no_enc IS NULL) = (employee_no_bidx IS NULL)),
    CHECK ((email_enc IS NULL) = (email_bidx IS NULL)),
    CHECK ((phone_enc IS NULL) = (phone_bidx IS NULL)),
    CHECK ((org_enc IS NULL) = (org_bidx IS NULL))
);
CREATE UNIQUE INDEX admin_user_login ON admin_user (login_id);
CREATE INDEX admin_user_name ON admin_user (employee_name_bidx);
CREATE INDEX admin_user_email ON admin_user (email_bidx);
CREATE INDEX admin_user_phone ON admin_user (phone_bidx);
CREATE INDEX admin_user_org ON admin_user (org_bidx);

CREATE TABLE admin_ui_preference (
    user_id uuid NOT NULL REFERENCES admin_user ON DELETE CASCADE,
    environment varchar NOT NULL,
    screen_code varchar NOT NULL,
    preference jsonb NOT NULL,
    schema_version integer NOT NULL CHECK (schema_version > 0),
    updated_at timestamptz NOT NULL,
    PRIMARY KEY (user_id, environment, screen_code)
);

CREATE TABLE admin_role (
    role_id uuid PRIMARY KEY,
    role_code varchar NOT NULL,
    environment varchar NOT NULL,
    name varchar NOT NULL,
    description text,
    enabled boolean NOT NULL,
    state varchar NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by uuid REFERENCES admin_user,
    updated_at timestamptz,
    updated_by uuid REFERENCES admin_user,
    UNIQUE (environment, role_code)
);

CREATE TABLE admin_user_role (
    assignment_id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES admin_user,
    role_id uuid NOT NULL REFERENCES admin_role,
    scope_type varchar NOT NULL,
    scope_id uuid,
    valid_from timestamptz NOT NULL,
    valid_to timestamptz,
    CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE INDEX admin_user_role_validity ON admin_user_role (user_id, valid_from, valid_to);
CREATE INDEX admin_user_role_members ON admin_user_role (role_id, user_id);

-- 초기화 링크는 세션으로 사용할 수 없다. CSRF 바인딩과 토큰은 원문을 보관하지 않는다.
CREATE TABLE admin_session (
    session_id uuid PRIMARY KEY,
    session_hash bytea UNIQUE NOT NULL,
    user_id uuid NOT NULL REFERENCES admin_user,
    kind varchar NOT NULL,
    purpose varchar,
    issued_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    consumed_at timestamptz,
    revoked_at timestamptz,
    last_seen timestamptz,
    auth_epoch bigint NOT NULL,
    mfa_verified boolean NOT NULL DEFAULT false,
    csrf_hash bytea,
    CHECK (expires_at > issued_at),
    CHECK ((kind = 'SESSION' AND purpose IS NULL AND consumed_at IS NULL
            AND last_seen IS NOT NULL AND csrf_hash IS NOT NULL)
        OR (kind = 'RESET' AND purpose IS NOT NULL AND last_seen IS NULL
            AND NOT mfa_verified AND csrf_hash IS NULL))
);
CREATE INDEX admin_session_live ON admin_session (user_id, kind) WHERE revoked_at IS NULL;
CREATE INDEX admin_session_expiry ON admin_session (expires_at);

CREATE TABLE admin_menu (
    menu_code varchar(64) PRIMARY KEY,
    parent_code varchar(64) REFERENCES admin_menu ON UPDATE CASCADE,
    display_name varchar(80) NOT NULL,
    icon_code varchar,
    sort_order integer NOT NULL,
    enabled boolean NOT NULL,
    route_key varchar UNIQUE,
    revision bigint NOT NULL CHECK (revision > 0),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by uuid REFERENCES admin_user,
    updated_at timestamptz,
    updated_by uuid REFERENCES admin_user,
    CHECK (parent_code IS DISTINCT FROM menu_code),
    UNIQUE NULLS NOT DISTINCT (parent_code, display_name) DEFERRABLE INITIALLY DEFERRED,
    UNIQUE NULLS NOT DISTINCT (parent_code, sort_order) DEFERRABLE INITIALLY DEFERRED
);

-- 메뉴 표시 설정은 권한 매핑을 바꾸지 않는다. 실행 가능한 행위는 제품에서 등록한 쌍으로 한정한다.
CREATE TABLE admin_menu_action (
    menu_code varchar(64) NOT NULL REFERENCES admin_menu ON UPDATE CASCADE,
    action_code varchar(128) NOT NULL,
    PRIMARY KEY (menu_code, action_code)
);

CREATE TABLE admin_role_permission (
    role_id uuid NOT NULL REFERENCES admin_role,
    menu_code varchar(64) NOT NULL,
    action_code varchar(128) NOT NULL,
    effect varchar NOT NULL CHECK (effect IN ('ALLOW', 'DENY')),
    scope_kind varchar NOT NULL,
    scope_ref varchar,
    FOREIGN KEY (menu_code, action_code) REFERENCES admin_menu_action ON UPDATE CASCADE,
    UNIQUE NULLS NOT DISTINCT (role_id, menu_code, action_code, scope_kind, scope_ref)
);
CREATE INDEX admin_role_permission_action ON admin_role_permission (menu_code, action_code);
