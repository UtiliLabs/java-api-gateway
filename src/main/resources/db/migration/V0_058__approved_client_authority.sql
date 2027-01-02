-- Client 신청본은 권한 원장에 쓰지 않는다. 운영 포인터 교체와 같은 트랜잭션에서만 발급 대상을 확정한다.
-- 내장 인증서 전용 등록(registration 없음)은 별도의 호출자 등록을 유지한다.
GRANT INSERT, UPDATE (caller_system_code,client_type,grants,redirect_uris,scopes,audience,
    allowed_channels,allowed_cidrs,server_policy_version_id,access_policy_version_id,
    refresh_policy_version_id,auth_epoch,state) ON oauth_client TO "${jagRuntimeRole}";

-- 새 운영 세대에 고정된 정책만 읽는다. 과거 참조의 to_version_id나 신청 중인 최신 revision을 따라가지 않는다.
CREATE FUNCTION project_approved_clients() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    previous_snapshot uuid;
BEGIN
    IF TG_OP='UPDATE' AND OLD.snapshot_id<>NEW.snapshot_id THEN
        previous_snapshot:=OLD.snapshot_id;
    END IF;
    -- 일반 설정 변경으로 권한 세대가 올라가거나 모든 노드가 인증 정보를 다시 읽는 일을 피한다.
    IF NOT EXISTS (
        SELECT 1 FROM config_object o
        LEFT JOIN config_reference before_row ON before_row.snapshot_id=previous_snapshot AND before_row.object_id=o.object_id
        LEFT JOIN config_reference after_row ON after_row.snapshot_id=NEW.snapshot_id AND after_row.object_id=o.object_id
        WHERE o.environment=NEW.environment AND o.object_type IN ('CLIENT','AUTH_SERVER','ACCESS_POLICY')
          AND before_row.to_version_id IS DISTINCT FROM after_row.to_version_id
    ) THEN RETURN NULL; END IF;

    -- 폐기된 호출자의 과거 토큰은 재등록·롤백으로 되살리지 않는다. 긴급 차단 해제는 별도 명령이다.
    -- 기존 행부터 같은 순서로 잠근다. 차단 작업과 권한 변경 알림의 잠금 순서를 일치시킨다.
    PERFORM c.client_id FROM oauth_client c JOIN config_object o ON o.object_id=c.object_id
      JOIN config_reference old_ref ON old_ref.snapshot_id=previous_snapshot AND old_ref.object_id=o.object_id
      LEFT JOIN config_reference fresh ON fresh.snapshot_id=NEW.snapshot_id AND fresh.object_id=o.object_id
     WHERE o.environment=NEW.environment AND (fresh.to_version_id IS DISTINCT FROM old_ref.to_version_id
        OR (c.server_policy_version_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM config_version pv JOIN config_reference policy ON policy.object_id=pv.object_id
              AND policy.to_version_id=pv.version_id WHERE policy.snapshot_id=NEW.snapshot_id
              AND pv.version_id=c.server_policy_version_id))
        OR (c.access_policy_version_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM config_version pv JOIN config_reference policy ON policy.object_id=pv.object_id
              AND policy.to_version_id=pv.version_id WHERE policy.snapshot_id=NEW.snapshot_id
              AND pv.version_id=c.access_policy_version_id)))
     ORDER BY c.object_id FOR UPDATE OF c;
    IF previous_snapshot IS NOT NULL THEN
        UPDATE oauth_client c SET auth_epoch=c.auth_epoch+1,
               state=CASE WHEN c.state='BLOCKED' THEN c.state ELSE 'INACTIVE' END
          FROM config_reference old_ref JOIN config_version v ON v.version_id=old_ref.to_version_id
         WHERE old_ref.snapshot_id=previous_snapshot AND old_ref.object_id=c.object_id
           AND v.document->>'registration' IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM config_reference r JOIN config_version nv ON nv.version_id=r.to_version_id
                           WHERE r.snapshot_id=NEW.snapshot_id AND r.object_id=c.object_id
                             AND nv.document->>'registration' IS NOT NULL);
    END IF;

    WITH registered AS (
        SELECT o.object_id,o.object_code,r.to_version_id AS version_id,v.document->'registration' AS profile,
               v.document->>'enabled' AS enabled,prev.to_version_id AS prior_version
          FROM config_reference r JOIN config_object o ON o.object_id=r.object_id
          JOIN config_version v ON v.version_id=r.to_version_id
          LEFT JOIN config_reference prev ON prev.snapshot_id=previous_snapshot AND prev.object_id=o.object_id
         WHERE r.snapshot_id=NEW.snapshot_id AND o.environment=NEW.environment AND o.object_type='CLIENT'
           AND v.document->>'registration' IS NOT NULL
    ), resolved AS (
        SELECT x.*,srv.version_id AS server_version,pol.to_version_id AS access_version
          FROM registered x
          LEFT JOIN config_reference sr ON sr.snapshot_id=NEW.snapshot_id AND sr.object_id=(x.profile->>'serverId')::uuid
          LEFT JOIN config_version srv ON srv.version_id=sr.to_version_id AND srv.kind='AUTH_SERVER'
          LEFT JOIN config_object a ON a.environment=NEW.environment AND a.object_type='ACCESS_POLICY'
               AND a.object_code=COALESCE(x.profile->>'accessPolicy',srv.document#>>'{server,defaultPolicy}')
          LEFT JOIN config_reference pol ON pol.snapshot_id=NEW.snapshot_id AND pol.object_id=a.object_id
    )
    INSERT INTO oauth_client AS current_client
        (client_id,object_id,client_identifier,caller_system_code,client_type,grants,redirect_uris,scopes,audience,
         allowed_channels,allowed_cidrs,server_policy_version_id,access_policy_version_id,refresh_policy_version_id,state)
    SELECT gen_random_uuid(),x.object_id,x.object_code,x.profile->>'system',x.profile->>'type',x.profile->'grants',
           x.profile->'redirects',x.profile->'scopes',x.profile->'audiences',
           jsonb_build_array(x.profile->>'channel'),x.profile->'networks',x.server_version,x.access_version,
           CASE WHEN (x.profile->'grants') ? 'REFRESH_TOKEN' THEN x.access_version END,
           CASE WHEN x.enabled='true' AND x.server_version IS NOT NULL AND x.access_version IS NOT NULL
                THEN 'ACTIVE' ELSE 'INACTIVE' END
      FROM resolved x LEFT JOIN oauth_client prior ON prior.object_id=x.object_id
     WHERE x.version_id IS DISTINCT FROM x.prior_version OR prior.client_id IS NULL
        OR prior.server_policy_version_id IS DISTINCT FROM x.server_version
        OR prior.access_policy_version_id IS DISTINCT FROM x.access_version
     ORDER BY x.object_id
    ON CONFLICT (object_id) DO UPDATE SET
        caller_system_code=excluded.caller_system_code,client_type=excluded.client_type,grants=excluded.grants,
        redirect_uris=excluded.redirect_uris,scopes=excluded.scopes,audience=excluded.audience,
        allowed_channels=excluded.allowed_channels,allowed_cidrs=excluded.allowed_cidrs,
        server_policy_version_id=excluded.server_policy_version_id,access_policy_version_id=excluded.access_policy_version_id,
        refresh_policy_version_id=excluded.refresh_policy_version_id,auth_epoch=current_client.auth_epoch+1,
        state=CASE WHEN current_client.state='BLOCKED' THEN current_client.state ELSE excluded.state END;
    RETURN NULL;
END;
$$;

-- 최초 설치·업그레이드에서도 현재 운영본만 반영한다. 기존 세대 번호나 변경 시각은 바꾸지 않는다.
CREATE TRIGGER project_client_install AFTER UPDATE OF snapshot_id ON active_release
    FOR EACH ROW EXECUTE FUNCTION project_approved_clients();
UPDATE active_release SET snapshot_id=snapshot_id;
DROP TRIGGER project_client_install ON active_release;
CREATE TRIGGER project_client_activation AFTER UPDATE OF snapshot_id ON active_release
    FOR EACH ROW WHEN (OLD.snapshot_id IS DISTINCT FROM NEW.snapshot_id) EXECUTE FUNCTION project_approved_clients();
