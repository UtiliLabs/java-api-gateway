package io.utililabs.jag.operations.control;

import io.utililabs.jag.shared.ManagementApi;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

/** 계획 점검의 영향 확인은 운영 명령을 만들거나 실제 거래를 전송하지 않는다. */
@ManagementApi
public class ServiceControlController {
    private final MaintenancePreview preview;

    private final MaintenanceReservations reservations;

    ServiceControlController(MaintenancePreview preview,MaintenanceReservations reservations) {
        this.reservations=reservations;
        this.preview=preview;
    }

    @PostMapping("/service-controls/maintenance")
    MaintenanceReservations.Receipt schedule(@RequestBody MaintenanceReservations.Request request) {
        return reservations.schedule(request);
    }

    @PostMapping("/service-controls/maintenance/preview")
    MaintenancePreview.Result inspect(@RequestBody MaintenanceDraft draft) {
        return preview.inspect(draft);
    }
}
