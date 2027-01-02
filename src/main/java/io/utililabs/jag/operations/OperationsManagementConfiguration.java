package io.utililabs.jag.operations;

import io.utililabs.jag.operations.control.ServiceControlConfiguration;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 운영 관리 API의 조립 경계다. 게이트웨이 전용 노드에서는 등록하지 않는다. */
@Configuration(proxyBeanMethods=false)
@Import(ServiceControlConfiguration.class)
public class OperationsManagementConfiguration {}
