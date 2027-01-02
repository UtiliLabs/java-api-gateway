package io.utililabs.jag.operations.control;

import io.utililabs.jag.shared.ManagementApi;
import io.utililabs.jag.shared.PageResult;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.RequestParam;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

/** 계획 점검의 영향 확인은 운영 명령을 만들거나 실제 거래를 전송하지 않는다. */
@ManagementApi
public class ServiceControlController {
    private final ServiceControlQuery query;
    private final ControlInspection inspection;
    private final MaintenancePreview preview;
    private final MaintenanceDraftActions drafts;

    private final MaintenanceReservations reservations;
    private final MaintenanceCancellation cancellation;

    ServiceControlController(ControlInspection inspection,ServiceControlQuery query,MaintenancePreview preview,MaintenanceReservations reservations,
                             MaintenanceCancellation cancellation,MaintenanceDraftActions drafts) {
        this.inspection=inspection;
        this.query=query;
        this.drafts=drafts;
        this.cancellation=cancellation;
        this.reservations=reservations;
        this.preview=preview;
    }

    @GetMapping("/service-controls/maintenance/targets")
    ControlInspection.Options targets(@RequestParam ControlTargets.Kind kind,@RequestParam String text,
                                       @RequestParam int size) {
        return inspection.planned(kind,text,size);
    }

    @GetMapping("/service-controls/emergency/targets")
    ControlInspection.Options emergencyTargets(@RequestParam ControlTargets.Kind kind,@RequestParam String text,
                                               @RequestParam int size) {
        return inspection.emergency(kind,text,size);
    }

    @PostMapping("/service-controls/emergency/preview")
    ControlInspection.Impact emergencyPreview(@RequestBody ControlInspection.Emergency request) {
        return inspection.preview(request);
    }

    @GetMapping("/service-controls")
    PageResult<ServiceControlQuery.Row> list(@RequestParam MultiValueMap<String,String> parameters) {
        return query.list(parameters);
    }

    @GetMapping("/service-controls/maintenance/drafts/{group}")
    MaintenanceDraftActions.Detail draft(@PathVariable UUID group) {
        return drafts.detail(group);
    }

    @PostMapping("/service-controls/maintenance/drafts/{group}/preview")
    MaintenancePreview.Result previewDraft(@PathVariable UUID group,@RequestBody UUID version) {
        return drafts.inspect(group,version);
    }

    @PostMapping("/service-controls/maintenance/drafts/{group}/schedule")
    MaintenanceReservations.Receipt scheduleDraft(@PathVariable UUID group,
                                                   @RequestBody MaintenanceDraftActions.Confirmation request) {
        return drafts.schedule(group,request);
    }

    @PostMapping("/service-controls/maintenance/drafts/{group}/delete")
    UUID deleteDraft(@PathVariable UUID group,@RequestBody MaintenanceDraftActions.Deletion request) {
        return drafts.delete(group,request);
    }

    @GetMapping("/service-controls/maintenance/{group}")
    MaintenanceSchedule.Detail status(@PathVariable UUID group) {
        return cancellation.inspect(group);
    }

    @PostMapping("/service-controls/maintenance/{group}/cancel")
    MaintenanceSchedule.Status cancel(@PathVariable UUID group,@RequestBody MaintenanceCancellation.Request request) {
        return cancellation.cancel(group,request);
    }

    @PostMapping("/service-controls/maintenance")
    MaintenanceReservations.Receipt schedule(@RequestBody MaintenanceReservations.Request request) {
        return reservations.schedule(request,null);
    }

    @PostMapping("/service-controls/maintenance/{group}/revisions/{revision}/preview")
    MaintenancePreview.Result checkChange(@PathVariable UUID group,@PathVariable long revision,
                                          @RequestBody MaintenanceDraft draft) {
        return preview.replacement(new MaintenanceSchedule.Previous(group,revision),draft);
    }

    @PostMapping("/service-controls/maintenance/{group}/revisions/{revision}")
    MaintenanceReservations.Receipt change(@PathVariable UUID group,@PathVariable long revision,
                                           @RequestBody MaintenanceReservations.Request request) {
        return reservations.schedule(request,new MaintenanceSchedule.Previous(group,revision));
    }

    @PostMapping("/service-controls/maintenance/preview")
    MaintenancePreview.Result inspect(@RequestBody MaintenanceDraft draft) {
        return preview.inspect(draft);
    }
}
