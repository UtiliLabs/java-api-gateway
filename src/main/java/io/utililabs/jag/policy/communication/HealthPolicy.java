package io.utililabs.jag.policy.communication;

import io.utililabs.jag.apicatalog.routing.HttpPathTemplate;
import java.util.*;

/** 주소를 입력받지 않는다. 실제 연결은 등록된 대상에 한정하며 이 설정은 조회 경로만 정의한다. */
public record HealthPolicy(String name,boolean enabled,Mode mode,Integer intervalMs,Integer timeoutMs,
                           Integer failures,Integer successes,String path,Method method,List<Integer> statuses)
        implements CommunicationPolicy {
    /** HTTP_HEALTH 코드에 대응하는 점검 방식이다. */
    public enum Mode { NONE, CONNECT, HTTP }
    /** 상태 조회에서는 업무를 변경하는 메서드를 허용하지 않는다. */
    public enum Method { GET, HEAD }

    /** 점검을 끄거나 TCP로 바꿀 때 기존 HTTP 입력을 숨겨 보관하지 않는다. */
    public HealthPolicy {
        CommunicationPolicy.checkName(name);
        if (mode==null) throw new IllegalArgumentException("상태 확인 방식을 선택하세요.");
        if (mode==Mode.NONE) {
            if (intervalMs!=null || timeoutMs!=null || failures!=null || successes!=null)
                throw new IllegalArgumentException("미사용 시 점검 주기와 연속 횟수를 비우세요.");
        } else if (timeoutMs==null || timeoutMs<1 || intervalMs==null || intervalMs<timeoutMs
                || failures==null || failures<1 || successes==null || successes<1)
            throw new IllegalArgumentException("점검 주기 이내의 제한 시간과 양의 연속 실패·성공 횟수를 지정하세요.");
        if (mode==Mode.HTTP) {
            requirePath(path);
            if (method==null || statuses==null || statuses.isEmpty() || statuses.size()>500
                    || statuses.stream().anyMatch(s->s==null || s<100 || s>599)
                    || new HashSet<>(statuses).size()!=statuses.size())
                throw new IllegalArgumentException("상태 확인 메서드와 중복되지 않는 HTTP 상태를 지정하세요.");
            statuses=List.copyOf(statuses);
        } else if (path!=null || method!=null || statuses!=null)
            throw new IllegalArgumentException("HTTP 점검을 선택한 경우에만 경로·메서드·정상 코드를 지정하세요.");
    }

    static void requirePath(String path) {
        if (path==null || path.length()>2048 || path.contains("{"))
            throw new IllegalArgumentException("등록된 대상의 고정 경로만 지정하세요.");
        if (new HttpPathTemplate(path).variables()!=0) throw new IllegalArgumentException("고정 경로를 입력하세요.");
    }
}
