package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportResponse;
import java.time.LocalDate;

/** Service contract for UT-05 recruitment analytics and Excel (.xlsx) export. */
public interface RecruitmentReportService {

    RecruitmentReportResponse getRecruitmentReport(
            LocalDate from,
            LocalDate to,
            Long companyId,
            Long jobId,
            String courseName,
            UserPrincipal principal);

    ExcelExportPayload exportRecruitmentReport(
            LocalDate from,
            LocalDate to,
            Long companyId,
            Long jobId,
            String courseName,
            UserPrincipal principal);

    record ExcelExportPayload(byte[] bytes, String filename) {}
}
