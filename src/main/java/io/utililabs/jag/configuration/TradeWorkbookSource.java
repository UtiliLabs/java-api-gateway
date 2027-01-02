package io.utililabs.jag.configuration;

import io.utililabs.jag.shared.ManagementActor;
import io.utililabs.jag.shared.ObjectAccess;
import java.util.List;
import java.util.Map;

/** 거래 양식은 승인 업무의 내부 조회기 대신 목록과 같은 권한 필터를 거친 거래 코드만 받는다. */
public interface TradeWorkbookSource {
    /** 엑셀 내려받기 범위와 검색 조건을 적용한 거래 코드를 반환한다. */
    List<String> codes(ManagementActor actor,ObjectAccess scope,Map<String,List<String>> filters,int limit);

    /** 편집 양식 한 파일에 적용할 발급자별 참조를 같은 운영 세대에서 가져온다. */
    List<ScopeReference> scopes(ManagementActor actor);

    /** 거래 목록의 표시 이름이다. */
    String title();
}
