package io.utililabs.jag.gateway.core;

import io.utililabs.jag.adapter.HttpClientChannel;
import io.utililabs.jag.adapter.HttpServerChannel;
import io.utililabs.jag.shared.SourceNetworks;
import io.utililabs.jag.apicatalog.TradeDocument;
import java.util.UUID;
import io.utililabs.jag.policy.response.ResponsePlans;
import io.utililabs.jag.policy.AssignmentPlans;
import io.utililabs.jag.policy.RequestTracePlan;

/**
 * 수신 설정 하나와 거래 하나가 공유하는 실행 계획이다. 코드·버전을 함께 고정해 처리 중 설정이 바뀌어도 같은 대상으로 보낸다.
 * 자원을 직접 소유하지 않으며 연결 풀은 대상 버전과 통신 설정 키로 구분한다.
 */
public record ExecutionPlan(String code, UUID version, TradeDocument trade, TradeDocument.ChannelRef source,
                            UUID sourceVersion, HttpServerChannel receiver, SourceNetworks networks,
                            UUID targetVersion, HttpClientChannel sender,io.utililabs.jag.policy.RequestTracePlan tracePlan,
                            boolean sourceEnabled,boolean targetEnabled,
                            io.utililabs.jag.policy.ValidationPlans.Bound requestCheck,
                            io.utililabs.jag.policy.ValidationPlans.Bound responseCheck,
                            AssignmentPlans.Bound requestAssignment,AssignmentPlans.Bound responseAssignment,
                            RequestTracePlan responseInputs,ResponsePlans.Bound responses) {
    /** 검증 참조가 하나라도 빠진 계획으로는 서비스할 수 없다. */
    public ExecutionPlan {
        if ((trade.requestAssignment()==null)!=(requestAssignment==null)
                || (trade.responseAssignment()==null)!=(responseAssignment==null) || responseInputs==null || responses==null)
            throw new IllegalArgumentException("거래의 요청·응답 값 설정 계획을 확인하세요.");
        if ((trade.requestValidation()==null)!=(requestCheck==null) || (trade.responseValidation()==null)!=(responseCheck==null))
            throw new IllegalArgumentException("거래의 요청·응답 검증 계획을 확인하세요.");
    }

    /** 검증 참조가 없는 기존 거래도 같은 완전성 검사를 거친다. */
    public ExecutionPlan(String code,UUID version,TradeDocument trade,TradeDocument.ChannelRef source,
                         UUID sourceVersion,HttpServerChannel receiver,SourceNetworks networks,
                         UUID targetVersion,HttpClientChannel sender,io.utililabs.jag.policy.RequestTracePlan tracePlan,
                         boolean sourceEnabled,boolean targetEnabled) {
        this(code,version,trade,source,sourceVersion,receiver,networks,targetVersion,sender,tracePlan,
                sourceEnabled,targetEnabled,null,null,null,null,RequestTracePlan.EMPTY,ResponsePlans.Bound.EMPTY);
    }

    /** 일반 수신 경로와 같은 실행 계약을 사용하는 매핑 없는 호출이다. */
    public ExecutionPlan(String code,UUID version,TradeDocument trade,TradeDocument.ChannelRef source,
                         UUID sourceVersion,HttpServerChannel receiver,SourceNetworks networks,
                         UUID targetVersion,HttpClientChannel sender) {
        this(code,version,trade,source,sourceVersion,receiver,networks,targetVersion,sender,
                io.utililabs.jag.policy.RequestTracePlan.EMPTY,true,true);
        if (!receiver.traceBindings().isEmpty()) throw new IllegalArgumentException("수신 추출 계획이 필요합니다.");
    }

    /** 수신 경로와 송신 대상의 상태는 거래를 접수한 세대에서 고정한다. */
    public boolean available() { return sourceEnabled && targetEnabled; }

    /** 업무 Connector와 거래 중 더 작은 입력 상한을 사용한다. */
    public long requestLimit() {
        return Math.min(receiver.maxBodyBytes(), trade.requestBytes());
    }

    /** 대상 서버 기본 경로와 거래 경로를 결합한다. 연결 검사와 실제 송신에서 같은 규칙을 쓴다. */
    public String outboundPath(java.net.URI base) {
        String prefix = base.getPath();
        if (prefix.endsWith("/")) prefix = prefix.substring(0, prefix.length() - 1);
        return prefix + (trade.targetPath() == null ? trade.inboundPath() : trade.targetPath());
    }

    /** 일반 응답은 최종 기록을 확정한 뒤 보내고 다운로드는 완료 시점에 기록한다. */
    public boolean streamingResponse() {
        return trade.transfer() == TradeDocument.Transfer.DOWNLOAD;
    }
}
