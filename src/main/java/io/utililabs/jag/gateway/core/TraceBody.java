package io.utililabs.jag.gateway.core;

import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.policy.RequestTracePlan;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

/** 검증 본문과 추적 입력을 같은 한도에서 보관한다. 모든 경로에서 사용 후 원문을 지우고 예산을 반환한다. */
final class TraceBody implements AutoCloseable {
    private final BodyBudget budget;
    private int blocks;
    private byte[] data;

    private TraceBody(BodyBudget budget,int blocks) {
        this.budget=budget;
        this.blocks=blocks;
    }

    static RequestTracePlan.Delivery capture(ExchangeContext context,Map<String,List<String>> headers,long length,BodyBudget budget)
            throws IOException {
        var plan=context.plan.tracePlan();
        var validation=context.plan.requestCheck();
        var assignment=context.plan.requestAssignment();
        if (plan==RequestTracePlan.EMPTY && validation==null && assignment==null) return null;
        boolean required=validation!=null && validation.inputs().needsBody() || assignment!=null && assignment.needsBody();
        if (required && encoded(headers)) return new RequestTracePlan.Delivery(null,"VALIDATION_ENCODING",null);
        if (required && length>0 && context.request==null) return new RequestTracePlan.Delivery(null,"VALIDATION_BODY",null);
        // 추적만 필요하면 미상 길이·압축·예산 부족일 때 본문을 소비하지 않는다.
        if (context.request!=null && (required || plan.needsBody() && length>0 && length<=RequestTracePlan.MAX_BODY_BYTES
                && context.plan.trade().transfer()==TradeDocument.Transfer.GENERAL && !encoded(headers)))
            context.traceBody=read(context.request,length,budget,required);
        var checked=prepare(context,headers,context.traceBody,true);
        context.receipt=context.receipt.withFlow(checked.captured().gid(),checked.captured().info());
        return checked;
    }

    static RequestTracePlan.Delivery prepare(ExchangeContext context,Map<String,List<String>> headers,
                                              TraceBody body,boolean request) throws BodyFailure {
        var plan=context.plan;
        var inputs=request?plan.tracePlan():plan.responseInputs();
        var validation=request?plan.requestCheck():plan.responseCheck();
        var assignment=request?plan.requestAssignment():plan.responseAssignment();
        var limit=request?plan.requestLimit():plan.trade().responseBytes();
        // 원본과 새 직렬화 버퍼·결과 배열이 동시에 존재하는 구간을 먼저 예약한다.
        if (body!=null && assignment!=null && assignment.rules().writesBody()) {
            long max=Math.min(limit,RequestTracePlan.MAX_BODY_BYTES);
            int extra=body.budget.tryCapture(Math.max(1,3L*max));
            if (extra==0) throw new BodyFailure(BodyFailure.Reason.CAPACITY);
            body.blocks+=extra;
        }
        var identity=context.identity();
        var receipt=context.receipt;
        var checked=inputs.prepare(headers,body==null?null:body.data,receipt.flow(),
                identity==null?null:identity.clientCode(),identity==null?Map.of():identity.claims(),
                validation,assignment,receipt.correlation(),receipt.txId(),plan.receiver().maxHeaderBytes(),limit);
        if (body!=null && checked.result()!=null && body.data!=checked.result().body()) {
            Arrays.fill(body.data,(byte)0);
            body.data=checked.result().body();
        }
        return checked;
    }

    static boolean encoded(Map<String,List<String>> headers) {
        return headers.entrySet().stream().anyMatch(e->"Content-Encoding".equalsIgnoreCase(e.getKey())
                && e.getValue().stream().anyMatch(v->!"identity".equalsIgnoreCase(v)));
    }

    static TraceBody read(BoundedBodyStream source,long length,BodyBudget budget,boolean required) throws IOException {
        if (length>RequestTracePlan.MAX_BODY_BYTES) throw new BodyFailure(BodyFailure.Reason.TOO_LARGE);
        // 길이 미상일 때만 원본 상한과 마지막 크기 조정에 필요한 임시 공간까지 먼저 확보한다.
        int limit=length<0?RequestTracePlan.MAX_BODY_BYTES:Math.toIntExact(length);
        int blocks=budget.tryCapture(length<0?2L*limit:Math.max(1,limit));
        if (blocks==0) {
            if (required) throw new BodyFailure(BodyFailure.Reason.CAPACITY);
            return null;
        }
        var body=new TraceBody(budget,blocks);
        boolean complete=false;
        try {
            body.data=new byte[limit];
            int count=source.readNBytes(body.data,0,limit);
            if (source.read()!=-1) throw new BodyFailure(BodyFailure.Reason.TOO_LARGE);
            if (count<limit) {
                var bytes=Arrays.copyOf(body.data,count);
                Arrays.fill(body.data,(byte)0);
                body.data=bytes;
            }
            complete=true;
            return body;
        } finally {
            if (!complete) body.close();
        }
    }

    byte[] bytes() { return data; }

    void writeTo(java.io.OutputStream output) throws IOException { output.write(data); }

    InputStream replay() { return new ByteArrayInputStream(data); }

    /** 송신 실패와 거래 최종 정리가 겹쳐도 한 번만 해제한다. */
    @Override public void close() {
        if (blocks==0) return;
        if (data!=null) Arrays.fill(data,(byte)0);
        budget.release(blocks);
        blocks=0;
        data=null;
    }
}
