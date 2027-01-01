package io.utililabs.jag.audit;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * 작업 이력 한 건의 안전한 내용이다. 비밀번호·토큰·개인정보 원문은 넣지 않는다. 개인정보가 바뀌면 칸 이름만 적는다.
 *
 * @param objectType 대상 종류. 화면 이동과 검색에 쓰는 고정 코드다
 * @param objectId 대상의 내부 식별자. 생성 전 거절처럼 대상이 없으면 null이다
 * @param target 사용자에게 보이는 대상 ID
 * @param code 실패 사유 코드. 성공이면 null이다
 * @param reason 사용자가 입력한 사유. 필요 없는 작업이면 null이다
 * @param changes 변경된 칸의 전후 값
 */
public record AuditEntry(AuditAction action, String objectType, UUID objectId, String target, AuditOutcome outcome,
                         String code, String reason, String summary, List<Change> changes,
                         UUID approvalId, UUID jobId, UUID deploymentId) {
    private static final int MAX_VALUE = 1000;
    private static final int MAX_CHANGES = 200;

    /** 종류와 행위는 필수다. 목록은 호출 이후 바뀌지 않게 복사한다. */
    public AuditEntry {
        Objects.requireNonNull(action);
        Objects.requireNonNull(objectType);
        Objects.requireNonNull(outcome);
        changes = List.copyOf(changes);
    }

    /** 성공한 작업의 기본 기록을 만든다. 나머지 내용은 with 메서드로 더한다. */
    public static AuditEntry of(AuditAction action, String objectType, UUID objectId, String target) {
        return new AuditEntry(action, objectType, objectId, target, AuditOutcome.SUCCESS, null, null, null, List.of(),
                null, null, null);
    }

    /** 변경되지 않은 작업의 결과와 안전한 사유 코드를 적는다. */
    public AuditEntry failed(AuditOutcome result, String failure) {
        return new AuditEntry(action, objectType, objectId, target, result, failure, reason, summary, changes,
                approvalId, jobId, deploymentId);
    }

    /** 사용자가 입력한 사유를 더한다. */
    public AuditEntry reason(String value) {
        return new AuditEntry(action, objectType, objectId, target, outcome, code, value, summary, changes,
                approvalId, jobId, deploymentId);
    }

    /** 목록에서 바로 이해할 한 줄 설명을 더한다. */
    public AuditEntry summary(String value) {
        return new AuditEntry(action, objectType, objectId, target, outcome, code, reason, value, changes,
                approvalId, jobId, deploymentId);
    }

    /** 값이 실제로 바뀐 칸만 더한다. 너무 긴 값은 잘라 저장한다. */
    public AuditEntry change(String field, Object before, Object after) {
        if (Objects.equals(before, after) || changes.size() >= MAX_CHANGES) {
            return this;
        }
        var next = new ArrayList<>(changes);
        next.add(new Change(field, shorten(before), shorten(after)));
        return new AuditEntry(action, objectType, objectId, target, outcome, code, reason, summary, next,
                approvalId, jobId, deploymentId);
    }

    /** 승인·작업·적용 회차 원천을 연결한다. 해당하지 않으면 null이다. */
    public AuditEntry linked(UUID approval, UUID job, UUID deployment) {
        return new AuditEntry(action, objectType, objectId, target, outcome, code, reason, summary, changes,
                approval, job, deployment);
    }

    private static String shorten(Object value) {
        if (value == null) {
            return null;
        }
        String text = value.toString();
        return text.length() <= MAX_VALUE ? text : text.substring(0, MAX_VALUE) + "…";
    }

    /** 바뀐 칸 하나. 값을 기록할 수 없는 보호 칸은 전후를 모두 null로 둔다. */
    public record Change(String field, String before, String after) {}
}
