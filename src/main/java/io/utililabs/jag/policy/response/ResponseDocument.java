package io.utililabs.jag.policy.response;

import io.utililabs.jag.configuration.*;
import java.util.*;
import java.util.regex.Pattern;

/** TGT의 원본 상태와 게이트웨이 오류는 독립적인 키를 쓴다. 본문·헤더 참조는 명시된 경우에만 해석한다. */
public record ResponseDocument(String name,boolean enabled,Scope scope,String trade,String adapter,String channel,
                               List<Mapping> mappings) implements ResponseSetting {
    private static final Pattern INTERNAL=Pattern.compile("[A-Za-z0-9][A-Za-z0-9._-]{0,63}");
    private static final Pattern HTTP=Pattern.compile("[1-5][0-9]{2}");

    /** 거래와 TGT 통신 설정 조합, 거래, 송신 Adapter, 환경 순서로 탐색한다. */
    public enum Scope { TGT, API, ADAPTER, SYSTEM }
    /** 애플리케이션의 실제 응답과 중계 실패를 구분한다. */
    public enum Stage { TARGET, GATEWAY }

    /** 메시지 ID가 없으면 대상 본문을 그대로 전달한다. 안내 문구를 대체 본문으로 사용하지 않는다. */
    public record Mapping(Stage stage,String original,int status,String internal,String message,
                          String messageId,String headerPolicy) {
        public Mapping {
            requireInternal(internal);
            if (stage==null || original==null || status<100 || status>599 || message==null
                    || MessageBook.problem(message,List.of())!=null) throw invalid();
            if (stage==Stage.TARGET) {
                if (!HTTP.matcher(original).matches()) throw invalid();
                int before=Integer.parseInt(original);
                if (before/100!=status/100 || before!=status && (before==502 || protectedStatus(before) || protectedStatus(status)))
                    throw new IllegalArgumentException("원본 HTTP 상태의 의미와 필수 헤더를 유지하세요.");
            } else {
                requireInternal(original);
                if (status<400) throw invalid();
            }
            if (messageId!=null) {
                if (status<400) throw new IllegalArgumentException("오류 응답에만 메시지를 지정할 수 있습니다.");
                ConfigurationCode.require(messageId);
            }
            if (headerPolicy!=null) ConfigurationCode.require(headerPolicy);
        }

        // 추가적인 프로토콜 조건이나 인증·재시도 의미가 있는 상태는 일반 상태로 바꾸지 않는다.
        private static boolean protectedStatus(int code) {
            return code<200 || code>=300 && code<400 || switch (code) {
                case 202,204,205,206,401,403,405,407,408,412,413,416,421,425,426,428,429,451,503,504 -> true;
                default -> false;
            };
        }
    }

    /** 한 범위에 동일한 원본이 두 번 등록되면 목록 순서로 임의 결정하지 않는다. */
    public ResponseDocument {
        requireName(name);
        if (scope==null || mappings==null || mappings.isEmpty()) throw invalid();
        if ((scope==Scope.API || scope==Scope.TGT)!=(trade!=null)
                || (scope==Scope.ADAPTER || scope==Scope.TGT)!=(adapter!=null)
                || (scope==Scope.TGT)!=(channel!=null)) throw invalid();
        if (trade!=null) ConfigurationCode.require(trade);
        if (adapter!=null) ConfigurationCode.require(adapter);
        if (channel!=null && (channel.isBlank() || channel.codePoints().anyMatch(Character::isISOControl))) throw invalid();
        mappings=List.copyOf(mappings);
        var keys=new HashSet<String>();
        for (var row:mappings) if (!keys.add(row.stage()+"/"+row.original()))
            throw new IllegalArgumentException("같은 오류 위치와 원본 코드가 중복되었습니다.");
    }

    @Override public List<ConfigurationLink> links() {
        var result=new ArrayList<ConfigurationLink>();
        if (trade!=null) result.add(ConfigurationLink.to("API",ConfigurationKind.TRADE,trade));
        if (adapter!=null) result.add(new ConfigurationLink("ADAPTER","",ConfigurationKind.ADAPTER,adapter,channel));
        for (int i=0;i<mappings.size();i++) {
            var row=mappings.get(i);
            if (row.messageId()!=null) result.add(new ConfigurationLink("MESSAGE",Integer.toString(i),
                    ConfigurationKind.MESSAGE,row.messageId(),null));
            if (row.headerPolicy()!=null) result.add(new ConfigurationLink("HEADER",Integer.toString(i),
                    ConfigurationKind.FORWARD,row.headerPolicy(),null));
        }
        return List.copyOf(result);
    }

    static void requireName(String value) {
        if (value==null || value.isBlank() || !value.equals(value.strip()) || value.length()>80
                || value.codePoints().anyMatch(Character::isISOControl)) throw invalid();
    }

    static void requireInternal(String value) {
        if (value==null || !INTERNAL.matcher(value).matches()) throw invalid();
    }

    private static IllegalArgumentException invalid() {
        return new IllegalArgumentException("응답 정책의 범위·원본·최종 상태·메시지를 확인하세요.");
    }
}
