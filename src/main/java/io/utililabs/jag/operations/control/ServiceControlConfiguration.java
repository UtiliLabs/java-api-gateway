package io.utililabs.jag.operations.control;

import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 서비스 통제 입력·조회 기능은 관리 역할에서만 등록한다. */
@Configuration(proxyBeanMethods=false)
@Import({MaintenancePreview.class,MaintenanceReservations.class,ServiceControlController.class})
public class ServiceControlConfiguration {}
