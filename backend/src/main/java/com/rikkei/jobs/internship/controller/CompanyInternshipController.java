package com.rikkei.jobs.internship.controller;

import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.internship.dto.CompanyInternResponse;
import com.rikkei.jobs.internship.service.InternshipPlacementService;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/companies/me")
@PreAuthorize("hasRole('HR')")
public class CompanyInternshipController {

    private final InternshipPlacementService service;

    public CompanyInternshipController(InternshipPlacementService service) {
        this.service = service;
    }

    @GetMapping("/interns")
    public List<CompanyInternResponse> getCompanyInterns(
            @AuthenticationPrincipal UserPrincipal principal) {

        return service.getCompanyInterns(principal.getCompanyId());
    }
}
