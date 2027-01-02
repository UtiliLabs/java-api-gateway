package io.utililabs.jag.policy.response;

import io.utililabs.jag.configuration.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import tools.jackson.databind.json.JsonMapper;

/** 외부에 표시할 오류 메시지 한 버전이다. 등록된 안전한 자리만 치환하고 업무 전문이나 예외를 받지 않는다. */
public record ErrorMessageDocument(String name,boolean enabled,String internal,String language,
                                   int status,String template,List<String> variables) implements ResponseSetting {

    /** 같은 변수 이름은 한 번만 선언한다. 본문에는 여러 번 사용할 수 있다. */
    public ErrorMessageDocument {
        ResponseDocument.requireName(name);
        ResponseDocument.requireInternal(internal);
        if (language==null || language.isBlank() || status<400 || status>599 || template==null || variables==null)
            throw new IllegalArgumentException("오류 메시지 언어·상태·본문을 확인하세요.");
        variables=List.copyOf(variables);
        if (new HashSet<>(variables).size()!=variables.size()
                || !Set.of("tid","code","status").containsAll(variables)
                || MessageBook.problem(template,variables)!=null)
            throw new IllegalArgumentException("오류 문구와 허용 변수 이름을 확인하세요.");
    }

    /** 승인본의 상태와 코드만 사용한다. 화면 미리보기와 실제 오류 응답의 직렬화가 같다. */
    public Renderer compile() { return new Renderer(this,new MessageBook(Map.of(internal,template))); }

    /** 저널의 거래 ID 외에 실행 중의 동적 정보를 참조하지 않는다. */
    public static final class Renderer {
        private final ErrorMessageDocument message;
        private final MessageBook book;
        private Renderer(ErrorMessageDocument message,MessageBook book) {
            this.message=message;
            this.book=book;
        }

        /** 허용된 문자열 값만 표준 JSON 직렬화기로 출력한다. */
        public byte[] render(String tid) {
            if (tid==null || tid.isBlank() || tid.length()>100 || tid.codePoints().anyMatch(Character::isISOControl))
                throw new IllegalArgumentException("시험 거래 ID를 확인하세요.");
            var values=Map.of("tid",tid,"code",message.internal(),"status",Integer.toString(message.status()));
            var result=new LinkedHashMap<String,Object>();
            result.put("status",message.status());
            result.put("code",message.internal());
            result.put("message",book.text(message.internal(),values));
            result.put("tid",tid);
            return JsonMapper.shared().writeValueAsString(result).getBytes(StandardCharsets.UTF_8);
        }
    }
}
