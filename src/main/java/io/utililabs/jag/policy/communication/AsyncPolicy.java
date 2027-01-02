package io.utililabs.jag.policy.communication;

import io.utililabs.jag.configuration.*;
import java.util.ArrayList;
import java.util.List;

/** 업무 접수·실행과 별도 결과 전달의 기한 및 시도 횟수를 분리한다. 모든 시간은 밀리초다. */
public record AsyncPolicy(String name,boolean enabled,int maxJobs,int concurrency,long maxBodyBytes,
                          int jobTtlMs,long resultTtlMs,int retries,Integer backoffMs,String idempotencyHeader,String idempotencyItem,
                          boolean polling,Callback callback) implements CommunicationPolicy {
    /** 인증 프로필은 해당 송신 통신 설정 소유다. 외부 요청의 주소나 인증값을 받지 않는다. */
    public record Callback(String adapter,String channel,String path,String authentication,int deadlineMs,
                           int retries,Integer backoffMs) {
        public Callback {
            ConfigurationCode.require(adapter);
            ConfigurationCode.require(authentication);
            if (channel==null || channel.isBlank() || channel.codePoints().anyMatch(Character::isISOControl))
                throw new IllegalArgumentException("Callback 송신 통신 설정을 지정하세요.");
            HealthPolicy.requirePath(path);
            RetryPolicy.requireSchedule(retries,backoffMs,deadlineMs);
        }
    }

    /** 결과 보존은 작업 종료부터 계산하며 전달 기한보다 짧을 수 없다. */
    public AsyncPolicy {
        CommunicationPolicy.checkName(name);
        if ((idempotencyHeader==null)==(idempotencyItem==null))
            throw new IllegalArgumentException("멱등 키는 등록된 헤더 또는 요청 항목 하나만 선택하세요.");
        if (idempotencyItem!=null) ConfigurationCode.require(idempotencyItem);
        if (idempotencyHeader!=null) ConfigurationCode.require(idempotencyHeader);
        if (maxJobs<1 || concurrency<1 || concurrency>maxJobs || maxBodyBytes<1 || maxBodyBytes>9_007_199_254_740_991L)
            throw new IllegalArgumentException("대기·실행 예산과 본문 바이트 상한을 확인하세요.");
        if (jobTtlMs<1000 || jobTtlMs>86_400_000 || resultTtlMs<60_000 || resultTtlMs>2_592_000_000L)
            throw new IllegalArgumentException("작업 기한은 1초~24시간, 결과 보존은 1분~30일입니다.");
        RetryPolicy.requireSchedule(retries,backoffMs,jobTtlMs);
        if (!polling && callback==null) throw new IllegalArgumentException("결과 조회 또는 Callback을 선택하세요.");
        if (callback!=null && callback.deadlineMs()>resultTtlMs)
            throw new IllegalArgumentException("결과 보존을 Callback 전달 기한 이상으로 지정하세요.");
    }

    @Override public List<ConfigurationLink> links() {
        var links=new ArrayList<ConfigurationLink>();
        if (idempotencyItem!=null) links.add(ConfigurationLink.to("IDEMPOTENCY",ConfigurationKind.VALUE_ITEM,idempotencyItem));
        if (callback!=null) links.add(new ConfigurationLink("TGT","CALLBACK",ConfigurationKind.ADAPTER,
                callback.adapter(),callback.channel()));
        return List.copyOf(links);
    }
}
