package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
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
}
