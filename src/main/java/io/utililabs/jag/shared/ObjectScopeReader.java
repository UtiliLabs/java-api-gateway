package io.utililabs.jag.shared;

import java.util.Map;
import java.util.UUID;

/** 승인 시점에 기존 관리 트랜잭션 안에서 신청자와 승인자의 현재 권한을 다시 읽는다. */
@FunctionalInterface
public interface ObjectScopeReader {
    /** 그룹·개별 허용과 거부를 반영한 권한 키별 범위다. 누락은 거부로 처리한다. */
    Map<String,ObjectAccess> objectScopes(UUID user);
}
