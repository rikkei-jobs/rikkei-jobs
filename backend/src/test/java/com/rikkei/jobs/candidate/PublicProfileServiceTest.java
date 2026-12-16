package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView.AcceptedTaskView;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView.MentorCommentView;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView.WeeklyAcceptedTaskView;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.SkillLevel;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.CvRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.candidate.service.CandidateInternshipProvider;
import com.rikkei.jobs.candidate.service.PublicProfileService;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class PublicProfileServiceTest {
    @Mock private CvRepository cvs;
    @Mock private CandidateProfileRepository profiles;
    @Mock private SkillScoreRepository scores;
    @Mock private SkillCatalogService catalog;
    @Mock private CandidateInternshipProvider internships;
    @InjectMocks private PublicProfileService service;

    @Test
    void loadsVerifiedSkillsInOneBatchAndUsesCvOrdering() {
        OffsetDateTime now = OffsetDateTime.now();
        CandidateProfile profile = new CandidateProfile(1L);
        profile.submitForReview(now);
        profile.approve(now);
        when(cvs.findUserIdByPublicToken("token")).thenReturn(Optional.of(1L));
        when(profiles.findById(1L)).thenReturn(Optional.of(profile));
        SkillScore basic = new SkillScore(1L, 1);
        basic.update(new BigDecimal("20"), null, SkillLevel.BASIC, now);
        SkillScore expert = new SkillScore(1L, 2);
        expert.update(new BigDecimal("90"), null, SkillLevel.EXPERT, now);
        when(scores.findByUserId(1L)).thenReturn(List.of(basic, expert));
        when(catalog.findByIds(List.of(1, 2)))
                .thenReturn(
                        Map.of(
                                1, new SkillDto(1, "JAVA", "Java", "TECH"),
                                2, new SkillDto(2, "SQL", "SQL", "TECH")));
        when(internships.findInternships(1L)).thenReturn(List.of());

        var result = service.byToken("token");

        verify(catalog).findByIds(List.of(1, 2));
        assertEquals(
                List.of("SQL", "JAVA"),
                result.verifiedSkills().stream().map(skill -> skill.code()).toList());
    }

    @Test
    void privateProfilesNeverLoadPublicDetails() {
        when(cvs.findUserIdByPublicToken("token")).thenReturn(Optional.of(1L));
        when(profiles.findById(1L)).thenReturn(Optional.of(new CandidateProfile(1L)));

        assertEquals(false, service.byToken("token").publicVisible());
        verifyNoInteractions(scores, catalog, internships);
    }

    @Test
    void rejectsNullBlankOrOversizedTokensWithoutQueryingDatabase() {
        for (String badToken : new String[] {null, "", "   ", "a".repeat(65)}) {
            assertThrows(ResourceNotFoundException.class, () -> service.byToken(badToken));
        }
        verifyNoInteractions(cvs, profiles, scores, catalog, internships);
    }

    @Test
    void sanitizesMentorDisplayToNeverLeakEmailInPublicProfile() {
        OffsetDateTime now = OffsetDateTime.now();
        CandidateProfile profile = new CandidateProfile(1L);
        profile.submitForReview(now);
        profile.approve(now);
        when(cvs.findUserIdByPublicToken("token")).thenReturn(Optional.of(1L));
        when(profiles.findById(1L)).thenReturn(Optional.of(profile));
        when(scores.findByUserId(1L)).thenReturn(List.of());
        when(catalog.findByIds(List.of())).thenReturn(Map.of());
        when(internships.findInternships(1L))
                .thenReturn(
                        List.of(
                                new CandidateInternshipView(
                                        2L,
                                        "IOC-JB-2026-09",
                                        "IOC Java Backend 09/2026",
                                        "Nhóm 2",
                                        "Hệ thống đặt lịch phòng họp",
                                        LocalDate.of(2026, 9, 7),
                                        LocalDate.of(2026, 12, 30),
                                        null,
                                        "mentor-ioc@rikkei.edu.vn",
                                        new BigDecimal("8.50"),
                                        1,
                                        true,
                                        List.of(
                                                new WeeklyAcceptedTaskView(
                                                        "2026-10-12", "12/10", 1)),
                                        List.of(
                                                new AcceptedTaskView(
                                                        1L, "Task 1", new BigDecimal("8.50"), now)),
                                        List.of(
                                                new MentorCommentView(
                                                        99L,
                                                        6L,
                                                        "bad@email.test",
                                                        "IOC-JB-2026-09",
                                                        "Nhận xét",
                                                        now)))));

        var result = service.byToken("token");
        assertEquals(1, result.internships().size());
        var item = result.internships().get(0);
        assertEquals("Mentor IOC", item.mentorDisplay());
        assertEquals("Mentor IOC", item.mentorComments().get(0).mentorName());
        assertEquals(true, item.inProgress());
        assertEquals(1, item.acceptedTaskCount());
        assertEquals(1, item.weeklyAcceptedTasks().size());
    }
}
