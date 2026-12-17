package com.rikkei.jobs.internship.service;

import com.rikkei.jobs.internship.dto.CompanyInternDetailResponse;
import com.rikkei.jobs.internship.dto.CompanyInternResponse;
import com.rikkei.jobs.internship.dto.CreateInternshipPlacementRequest;
import com.rikkei.jobs.internship.dto.InternshipDemandResponse;
import com.rikkei.jobs.internship.dto.InternshipPlacementResponse;
import java.util.List;

/**
 * Service contract for STAFF internship placement management and HR company intern tracking
 * (`TT-02` & `TT-03`).
 */
public interface InternshipPlacementService {

    List<InternshipDemandResponse> getInternshipDemands();

    InternshipPlacementResponse createPlacement(
            CreateInternshipPlacementRequest request, Long staffUserId);

    InternshipPlacementResponse cancelPlacement(Long placementId);

    List<CompanyInternResponse> getCompanyInterns(Long companyId);

    CompanyInternDetailResponse getCompanyInternDetail(Long companyId, Long userId);
}
