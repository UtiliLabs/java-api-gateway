package io.utililabs.jag.policy;

import io.utililabs.jag.policy.validation.ValidationPlan;
import io.utililabs.jag.shared.SafeFailure;
import java.util.*;
import org.springframework.http.HttpMethod;

/** 인증 정보 없이 메모리 안에서만 평가한다. 프로토콜별 조치는 예상 표시이며 실제 송신이나 재처리는 없다. */
public record ValidationSample(Protocol protocol,String method,String path,Integer status,boolean expectedPass,ValueSample sample) {
    /** 수신 프로토콜별 검증 실패 표시다. */
    public enum Protocol { HTTP, HTTPS, TCP, KAFKA, RABBITMQ }

    /** 편집 화면에만 돌려주는 결과로 샘플 원문과 인증 정보는 담지 않는다. */
    public record Result(String digest,List<ValidationInputs.Observation> items,List<ValidationPlan.Preview> rules,
                         List<String> states,ValidationPlan.Failure failure,String invalidItem,
                         boolean passed,boolean expected,String action,long elapsedMicros) {}

    /** 입력 크기와 방향을 먼저 확인한 뒤 같은 승인 세대의 추출 항목으로 시험한다. */
    public Result evaluate(ValidationDocument document,Map<String,ValueItemDocument> items,String digest) {
        boolean request=document.direction()==ValueItemDocument.Direction.REQUEST;
        check(request);
        var plan=ValidationPlans.Bound.compile(document,items);
        var input=new RequestValueReader(sample.parseHeaders(),sample.encode());
        var observations=new ArrayList<ValidationInputs.Observation>();
        long start=System.nanoTime();
        var values=plan.inputs().extract(input,observations);
        var trial=values.invalidItem()==null?plan.rules().inspect(values):
                new ValidationPlan.Trial(Collections.nCopies(plan.rules().previews().size(),"미실행"),null);
        boolean pass=values.invalidItem()==null && trial.failure()==null;
        return new Result(digest,List.copyOf(observations),plan.rules().previews(),trial.states(),trial.failure(),
                values.invalidItem(),pass,expectedPass==pass,pass?"통과":action(request),(System.nanoTime()-start)/1000);
    }

    private String action(boolean request) {
        if (!request) return "응답 검증 실패 · 재송신 없음";
        return switch (protocol) {
            case HTTP, HTTPS -> "HTTP 400";
            case TCP -> "오류 응답 전문";
            case KAFKA -> "Kafka DLT";
            case RABBITMQ -> "RabbitMQ DLQ";
        };
    }

    private void check(boolean request) {
        if (protocol==null || sample==null) throw SafeFailure.invalid("sample","프로토콜과 샘플 전문을 입력하세요.");
        String headers=Objects.toString(sample.headers(),"");
        String body=Objects.toString(sample.body(),"");
        if (headers.isBlank() && body.isEmpty() || (long)headers.length()+body.length()>16_384
                || headers.replace("\r\n","").contains("\r"))
            throw SafeFailure.invalid("sample","헤더와 본문을 합쳐 16,384자 이내로 입력하고 줄바꿈을 확인하세요.");
        if (protocol!=Protocol.HTTP && protocol!=Protocol.HTTPS) return;
        if (request && (Arrays.stream(HttpMethod.values()).noneMatch(m->m.name().equals(method))
                || path==null || !path.startsWith("/") || path.length()>2048 || path.chars().anyMatch(Character::isISOControl)))
            throw SafeFailure.invalid("method","요청 메서드와 경로를 확인하세요.");
        if (!request && (status==null || status<100 || status>599))
            throw SafeFailure.invalid("status","응답 상태는 100부터 599까지입니다.");
    }
}
