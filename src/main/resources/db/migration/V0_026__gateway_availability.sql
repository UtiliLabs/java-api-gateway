-- 단일 서버에서도 운영할 수 있도록 신규 설치의 승인 최소 정상 업무 서버 수를 1대로 둔다.
-- 이중화 설치는 승인된 가용성 기준에 따라 양의 정수로 높인다. 관리 전용 서버는 세지 않는다.
-- 적용 요청에서는 이 기준보다 높게만 지정할 수 있다. 정상 수가 부족하면 설정 전환을 막고 기존 거래는 유지한다.
INSERT INTO system_setting(setting_key,value_type,safe_value,version)
VALUES ('gateway.minimumReady','NUMBER','1'::jsonb,1)
ON CONFLICT (setting_key) DO NOTHING;
