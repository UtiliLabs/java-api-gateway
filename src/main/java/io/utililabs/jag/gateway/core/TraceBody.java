package io.utililabs.jag.gateway.core;

import io.utililabs.jag.apicatalog.TradeDocument;
import io.utililabs.jag.policy.RequestTracePlan;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

/** 길이가 확정된 일반 요청만 일시 보관한다. 동일 바이트를 송신한 직후 초기화하고 응답 처리 전에 예산을 반환한다. */
final class TraceBody implements AutoCloseable {
    private final BodyBudget budget;
    private int blocks;
    private byte[] data;

    private TraceBody(BodyBudget budget,int blocks) {
        this.budget=budget;
        this.blocks=blocks;
    }

    static void capture(ExchangeContext context,Map<String,List<String>> headers,long length,BodyBudget budget)
            throws IOException {
        var plan=context.plan.tracePlan();
        if (plan==RequestTracePlan.EMPTY) return;
        // 파일·길이 미상·압축 본문은 추적을 위해 풀거나 소비하지 않는다.
        if (plan.needsBody() && context.request!=null && context.plan.trade().transfer()==TradeDocument.Transfer.GENERAL
                && !headers.containsKey("Content-Encoding") && length<=RequestTracePlan.MAX_BODY_BYTES) {
            var blocks=budget.tryCapture(length);
            if (blocks>0) {
                context.traceBody=new TraceBody(budget,blocks);
                context.traceBody.read(context.request,Math.toIntExact(length));
            }
        }
        var identity=context.identity();
        var captured=plan.capture(headers,context.traceBody==null?null:context.traceBody.data,context.receipt.flow(),
                identity==null?null:identity.clientCode(),identity==null?Map.of():identity.claims());
        context.receipt=context.receipt.withFlow(captured.gid(),captured.info());
    }

    private void read(BoundedBodyStream source,int length) throws IOException {
        data=new byte[length];
        if (source.readNBytes(data,0,length)!=length || source.read()!=-1)
            throw new BodyFailure(BodyFailure.Reason.TRUNCATED);
    }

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
