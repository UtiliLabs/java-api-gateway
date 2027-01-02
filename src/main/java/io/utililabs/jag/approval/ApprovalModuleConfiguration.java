package io.utililabs.jag.approval;

import io.utililabs.jag.approval.request.TradeApprovalQuery;
import io.utililabs.jag.approval.request.TradeCandidateQuery;
import io.utililabs.jag.approval.request.TradeApprovalService;
import io.utililabs.jag.approval.web.TradeApprovalController;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 관리 역할에서만 승인 목록과 결정을 등록한다. 거래 실행 노드는 관리 API를 노출하지 않는다. */
@Configuration(proxyBeanMethods = false)
@Import({io.utililabs.jag.approval.request.PendingScheduleWorker.class,
        io.utililabs.jag.approval.web.PendingDeploymentController.class,
        io.utililabs.jag.approval.request.PendingDeploymentQuery.class,
        io.utililabs.jag.approval.request.PendingDeploymentService.class,TradeApprovalController.class, TradeApprovalService.class, TradeApprovalQuery.class, TradeCandidateQuery.class,
        io.utililabs.jag.approval.request.TradeWorkbookTemplate.class})
public class ApprovalModuleConfiguration {}
