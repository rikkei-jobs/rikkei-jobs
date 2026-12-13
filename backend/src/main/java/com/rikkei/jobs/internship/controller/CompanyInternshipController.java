package com.rikkei.jobs.internship.controller;

import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.internship.dto.CompanyInternDetailResponse;
import com.rikkei.jobs.internship.dto.CompanyInternResponse;
import com.rikkei.jobs.internship.service.InternshipPlacementService;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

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

    @GetMapping("/interns/{userId}")
    public CompanyInternDetailResponse getCompanyInternDetail(
            @PathVariable Long userId, @AuthenticationPrincipal UserPrincipal principal) {
        return service.getCompanyInternDetail(principal.getCompanyId(), userId);
    }
}
