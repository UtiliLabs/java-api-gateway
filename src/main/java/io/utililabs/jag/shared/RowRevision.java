package io.utililabs.jag.shared;

/**
 * 수정 시각으로 만든 행 버전이다. 버전 열이 없는 표에서도 다른 사람이 먼저 바꾼 대상을 가려낸다.
 * 화면은 조회 때 받은 값을 {@code If-Match} 헤더로 돌려보내고, 저장은 {@link #TOUCHED}로 반드시 커지는 시각을 쓴다.
 */
public final class RowRevision {
    /** 저장할 때 {@code updated_at}에 넣는 식이다. 시계가 뒤로 가거나 같은 순간에 저장해도 버전이 커진다. */
    public static final String TOUCHED =
            "GREATEST(clock_timestamp(), COALESCE(updated_at, created_at) + interval '1 microsecond')";

    private RowRevision() {}

    /** 조회 SQL에 넣는 버전 식이다. alias는 고정된 표 별칭만 받는다. */
    public static String column(String alias) {
        return "(EXTRACT(EPOCH FROM COALESCE(" + alias + ".updated_at, " + alias + ".created_at)) * 1000000)::bigint";
    }

    /** 헤더에서 버전을 읽는다. 없거나 형식이 틀리면 최신 여부를 판단할 수 없으므로 거절한다. */
    public static long parse(String header) {
        String digits = header == null ? "" : header.strip().replaceAll("^\"|\"$", "");
        if (!digits.matches("[0-9]{1,18}")) {
            throw SafeFailure.invalid("revision", "조회한 버전이 없습니다. 다시 조회하세요.");
        }
        return Long.parseLong(digits);
    }

    /** 저장된 버전과 화면이 본 버전이 다르면 덮어쓰지 않고 거절한다. 대상 행을 잠근 뒤에 부른다. */
    public static void require(long stored, long seen) {
        if (stored != seen) {
            throw SafeFailure.conflict();
        }
    }
}
