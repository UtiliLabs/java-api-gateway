package io.utililabs.jag.adapter;

import io.utililabs.jag.adapter.management.AdapterManagementQuery;
import io.utililabs.jag.adapter.management.AdapterManagementService;
import io.utililabs.jag.adapter.management.web.AdapterManagementController;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 관리 노드에만 Adapter 설정 API를 조립한다. 실행 자원을 직접 생성하지 않는다. */
@Configuration(proxyBeanMethods = false)
@Import({io.utililabs.jag.adapter.management.AdapterWorkbookTemplate.class, AdapterManagementQuery.class,AdapterManagementService.class,AdapterManagementController.class})
public class AdapterManagementConfiguration {}
