package io.utililabs.jag.operations.control;

import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** 서비스 통제 입력·조회 기능은 관리 역할에서만 등록한다. */
@Configuration(proxyBeanMethods=false)
@Import({ControlInspection.class,ServiceControlQuery.class,MaintenanceWriter.class,MaintenanceDraftQuery.class,MaintenanceDraftActions.class,
        MaintenanceWorkbook.class,MaintenanceSchedule.class,
        MaintenancePreview.class,MaintenanceReservations.class,MaintenanceCancellation.class,ServiceControlController.class})
public class ServiceControlConfiguration {}
