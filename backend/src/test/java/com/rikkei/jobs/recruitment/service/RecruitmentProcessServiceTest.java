package com.rikkei.jobs.recruitment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.company.dto.JobRecruitmentInfoDto;
import com.rikkei.jobs.company.service.JobRecruitmentQueryService;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.recruitment.dto.ApplicationProcessDetailResponse;
import com.rikkei.jobs.recruitment.dto.CreateInterviewRoundRequest;
import com.rikkei.jobs.recruitment.dto.TransitionApplicationRequest;
import com.rikkei.jobs.recruitment.dto.UpdateInterviewRoundRequest;
import com.rikkei.jobs.recruitment.exception.InvalidTransitionException;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.InterviewResult;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.ApplicationStatusHistoryRepository;
import com.rikkei.jobs.recruitment.repository.EmploymentRecordRepository;
import com.rikkei.jobs.recruitment.repository.InterviewRoundRepository;
import com.rikkei.jobs.recruitment.repository.OfferRepository;
import com.rikkei.jobs.recruitment.service.impl.RecruitmentMailService;
import com.rikkei.jobs.recruitment.service.impl.RecruitmentProcessServiceImpl;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("UT-02 RecruitmentProcessService Unit Tests")
class RecruitmentProcessServiceTest {

    @Mock private ApplicationRepository applicationRepository;
    @Mock private InterviewRoundRepository interviewRoundRepository;
    @Mock private ApplicationStatusHistoryRepository historyRepository;
    @Mock private OfferRepository offerRepository;
    @Mock private EmploymentRecordRepository employmentRecordRepository;
    @Mock private JobRecruitmentQueryService jobRecruitmentQueryService;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private RecruitmentMailService recruitmentMailService;

    private RecruitmentProcessServiceImpl service;

    @BeforeEach
    void setUp() {
        service =
                new RecruitmentProcessServiceImpl(
                        applicationRepository,
                        interviewRoundRepository,
                        historyRepository,
                        offerRepository,
                        employmentRecordRepository,
                        jobRecruitmentQueryService,
                        identityPublicService,
                        recruitmentMailService);
    }

    @Test
    @DisplayName("Blocks invalid status transition INTERVIEW -> OFFER with 409 INVALID_TRANSITION")
    void blocksInvalidTransition() {
        Application app =
                new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(5L);
        UserPrincipal hr = new UserPrincipal(4L, "hr@company.test", "HR", 1L, false);
        JobRecruitmentInfoDto job =
                new JobRecruitmentInfoDto(
                        1L, "Java Dev", 1L, "ABC Company", "HN", "20M", "APPROVED", null);

        when(applicationRepository.findById(5L)).thenReturn(Optional.of(app));
        when(jobRecruitmentQueryService.getJobById(1L)).thenReturn(job);

        assertThrows(
                InvalidTransitionException.class,
                () ->
                        service.transitionStatus(
                                5L,
                                hr,
                                new TransitionApplicationRequest(
                                        ApplicationStatus.OFFER, "Bypass")));
    }

    @Test
    @DisplayName("HR of a different company receives 404 on application detail (OwnershipGuard)")
    void crossCompanyHrGets404() {
        Application app =
                new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.SCREENING);
        app.setId(5L);
        UserPrincipal otherHr = new UserPrincipal(5L, "hr2@other.test", "HR", 2L, false);
        JobRecruitmentInfoDto job =
                new JobRecruitmentInfoDto(
                        1L, "Java Dev", 1L, "ABC Company", "HN", "20M", "APPROVED", null);

        when(applicationRepository.findById(5L)).thenReturn(Optional.of(app));
        when(jobRecruitmentQueryService.getJobById(1L)).thenReturn(job);

        assertThrows(
                ResourceNotFoundException.class, () -> service.getApplicationDetail(5L, otherHr));
    }

    @Test
    @DisplayName("Evaluates canSendOffer=true for STAFF/HR only when INTERVIEW and last round PASS")
    void detailComputesCanSendOffer() {
        Application app =
                new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(5L);
        UserPrincipal staff = new UserPrincipal(7L, "staff@rikkei.test", "STAFF", null, false);
        JobRecruitmentInfoDto job =
                new JobRecruitmentInfoDto(
                        1L, "Java Dev", 1L, "ABC Company", "HN", "20M", "APPROVED", null);

        InterviewRound r1 = new InterviewRound(5L, 1, "Tech", "t@a.vn", OffsetDateTime.now());
        r1.setResult(InterviewResult.PASS);

        when(applicationRepository.findById(5L)).thenReturn(Optional.of(app));
        when(jobRecruitmentQueryService.getJobById(1L)).thenReturn(job);
        when(identityPublicService.getUserById(10L))
                .thenReturn(new UserSummaryDto(10L, "An", "an@test.vn"));
        when(interviewRoundRepository.findByApplicationIdOrderByRoundNoAsc(5L))
                .thenReturn(List.of(r1));
        when(historyRepository.findByApplicationIdOrderByCreatedAtAscIdAsc(5L))
                .thenReturn(List.of());
        when(offerRepository.findByApplicationId(5L)).thenReturn(Optional.empty());

        ApplicationProcessDetailResponse detail = service.getApplicationDetail(5L, staff);
        assertTrue(detail.canSendOffer());

        r1.setResult(InterviewResult.FAIL);
        ApplicationProcessDetailResponse failDetail = service.getApplicationDetail(5L, staff);
        assertFalse(failDetail.canSendOffer());
    }

    @Test
    @DisplayName("HR can add and update interview round score and result")
    void addAndUpdateRound() {
        Application app =
                new Application(1L, 10L, 100L, "cv.pdf", null, ApplicationStatus.INTERVIEW);
        app.setId(5L);
        UserPrincipal hr = new UserPrincipal(4L, "hr@company.test", "HR", 1L, false);
        JobRecruitmentInfoDto job =
                new JobRecruitmentInfoDto(
                        1L, "Java Dev", 1L, "ABC Company", "HN", "20M", "APPROVED", null);

        when(applicationRepository.findById(5L)).thenReturn(Optional.of(app));
        when(jobRecruitmentQueryService.getJobById(1L)).thenReturn(job);
        when(interviewRoundRepository.countByApplicationId(5L)).thenReturn(1);
        when(interviewRoundRepository.save(any(InterviewRound.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        var created =
                service.addInterviewRound(
                        5L, hr, new CreateInterviewRoundRequest("Round 2", "lead@a.vn", null));
        assertEquals(2, created.roundNo());
        assertEquals(InterviewResult.PENDING, created.result());

        InterviewRound existing = new InterviewRound(5L, 2, "Round 2", "lead@a.vn", null);
        existing.setId(22L);
        when(interviewRoundRepository.findByIdAndApplicationId(22L, 5L))
                .thenReturn(Optional.of(existing));

        var updated =
                service.updateInterviewRound(
                        5L,
                        22L,
                        hr,
                        new UpdateInterviewRoundRequest(
                                InterviewResult.PASS, new BigDecimal("92.5"), "Excellent"));
        assertEquals(InterviewResult.PASS, updated.result());
        assertEquals(new BigDecimal("92.5"), updated.score());
        verify(interviewRoundRepository).save(existing);
    }
}
