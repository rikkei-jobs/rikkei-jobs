package com.rikkei.jobs.internship.controller;

import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.internship.dto.*;
import com.rikkei.jobs.internship.service.InternshipPlacementService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/staff")
@PreAuthorize("hasRole('STAFF')")
public class StaffInternshipPlacementController {

    private final InternshipPlacementService service;

    public StaffInternshipPlacementController(InternshipPlacementService service) {
        this.service = service;
    }

    @GetMapping("/internship-demands")
    public List<InternshipDemandResponse> getInternshipDemands() {
        return service.getInternshipDemands();
    }

    @PostMapping("/internship-placements")
    @ResponseStatus(HttpStatus.CREATED)
    public InternshipPlacementResponse createPlacement(
            @Valid @RequestBody CreateInternshipPlacementRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {

        return service.createPlacement(request, principal.getId());
    }

    @PostMapping("/internship-placements/{id}/cancel")
    public InternshipPlacementResponse cancelPlacement(@PathVariable Long id) {

        return service.cancelPlacement(id);
    }
}
