package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.SkillProfileItemDto;
import com.rikkei.jobs.candidate.dto.SkillSourceContributionDto;
import com.rikkei.jobs.candidate.dto.StaffProfilePreviewResponse;
import com.rikkei.jobs.candidate.dto.StaffSelfDeclaredEditRequest;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.EvidenceSource;
import com.rikkei.jobs.candidate.model.ProfileEdit;
import com.rikkei.jobs.candidate.model.ProfileEditField;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.model.SkillScoreId;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.ProfileEditRepository;
import com.rikkei.jobs.candidate.repository.ProfileReviewRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.candidate.service.CandidateSkillLockService;
import com.rikkei.jobs.candidate.service.CertificateService;
import com.rikkei.jobs.candidate.service.EducationService;
import com.rikkei.jobs.candidate.service.SkillProfileService;
import com.rikkei.jobs.candidate.service.SkillRecomputeService;
import com.rikkei.jobs.candidate.service.StaffProfileReviewService;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.dto.UserSummaryDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

/**
 * Unit tests for HS-06 staff review service: Clock determinism, optimistic locking, advisory lock
 * ordering, scale(2, HALF_UP), and null-safe name fallback.
 */
@ExtendWith(MockitoExtension.class)
class StaffProfileReviewServiceTest {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-12-01T08:30:00Z"), ZoneOffset.UTC);

    @Mock private CandidateProfileRepository profileRepository;
    @Mock private ProfileReviewRepository reviewRepository;
    @Mock private ProfileEditRepository editRepository;
    @Mock private SkillScoreRepository skillScoreRepository;
    @Mock private SkillEvidenceRepository skillEvidenceRepository;
    @Mock private SkillCatalogService skillCatalogService;
    @Mock private EducationService educationService;
    @Mock private CertificateService certificateService;
    @Mock private SkillRecomputeService skillRecomputeService;
    @Mock private CandidateSkillLockService candidateSkillLockService;
    @Mock private SkillProfileService skillProfileService;
    @Mock private IdentityPublicService identityPublicService;

    private StaffProfileReviewService service() {
        return new StaffProfileReviewService(
                profileRepository,
                reviewRepository,
                editRepository,
                skillScoreRepository,
                skillEvidenceRepository,
                skillCatalogService,
                educationService,
                certificateService,
                skillRecomputeService,
                candidateSkillLockService,
                skillProfileService,
                identityPublicService,
                FIXED_CLOCK);
    }

    @Test
    void previewNamesTheStaffMemberBehindEachEdit() {
        CandidateProfile profile = new CandidateProfile(42L, OffsetDateTime.now(FIXED_CLOCK));
        ProfileEdit edit = mock(ProfileEdit.class);
        when(edit.getField()).thenReturn(ProfileEditField.HEADLINE);
        when(edit.getStaffId()).thenReturn(7L);
        when(profileRepository.findById(42L)).thenReturn(Optional.of(profile));
        when(reviewRepository.countByUserIdsAndAction(any(), any())).thenReturn(List.of());
        when(editRepository.findByUserIdOrderByCreatedAtDescIdDesc(42L)).thenReturn(List.of(edit));
        when(identityPublicService.getUsersByIds(Set.of(7L)))
                .thenReturn(Map.of(7L, new UserSummaryDto(7L, "Hoàng Thu Hà", "s@x.test")));

        assertEquals("Hoàng Thu Hà", service().preview(42L).edits().get(0).staffName());
    }

    @Test
    void previewFallsBackToUserIdWhenFullNameIsNullOrBlankAndDelegatesSkills() {
        CandidateProfile profile = new CandidateProfile(42L, OffsetDateTime.now(FIXED_CLOCK));
        SkillProfileItemDto item =
                new SkillProfileItemDto(
                        new SkillDto(1, "JAVA", "Java", "PROGRAMMING"),
                        new BigDecimal("88.00"),
                        null,
                        "EXPERT",
                        List.of(),
                        List.of(
                                new SkillSourceContributionDto(
                                        "LMS",
                                        new BigDecimal("88.00"),
                                        new BigDecimal("30"),
                                        new BigDecimal("88.00"))),
                        true);
        when(profileRepository.findById(42L)).thenReturn(Optional.of(profile));
        when(skillProfileService.loadSkillItemsForUser(42L)).thenReturn(List.of(item));
        when(reviewRepository.countByUserIdsAndAction(any(), any())).thenReturn(List.of());
        when(editRepository.findByUserIdOrderByCreatedAtDescIdDesc(42L)).thenReturn(List.of());
        when(educationService.list(42L)).thenReturn(List.of());
        when(certificateService.list(42L)).thenReturn(List.of());

        StaffProfilePreviewResponse preview = service().preview(42L);
        assertEquals("Ứng viên #42", preview.fullName());
        assertEquals(List.of(item), preview.skills());
    }

    @Test
    void headlineEditFlushesOptimisticLockBeforeAuditAndPropagatesConflict() {
        CandidateProfile profile = new CandidateProfile(1L, OffsetDateTime.now(FIXED_CLOCK));
        when(profileRepository.findById(1L)).thenReturn(Optional.of(profile));
        when(profileRepository.saveAndFlush(profile))
                .thenThrow(new ObjectOptimisticLockingFailureException(CandidateProfile.class, 1L));

        assertThrows(
                ObjectOptimisticLockingFailureException.class,
                () ->
                        service()
                                .editSelfDeclared(
                                        7L,
                                        1L,
                                        new StaffSelfDeclaredEditRequest(
                                                "HEADLINE", "Backend", "Chuẩn hoá", null)));

        verify(editRepository, never()).save(any());
    }

    @Test
    void headlineOver200CharsIsRejectedWithoutDatabaseWrite() {
        assertThrows(
                ValidationException.class,
                () ->
                        service()
                                .editSelfDeclared(
                                        7L,
                                        1L,
                                        new StaffSelfDeclaredEditRequest(
                                                "HEADLINE", "a".repeat(201), "Quá dài", null)));
        verify(profileRepository, never()).saveAndFlush(any());
        verify(editRepository, never()).save(any());
    }

    @Test
    void selfSkillAcquiresLockNormalizesScaleAndDoesNotTouchProfileRow() {
        CandidateProfile profile = new CandidateProfile(1L, OffsetDateTime.now(FIXED_CLOCK));
        when(profileRepository.findById(1L)).thenReturn(Optional.of(profile));
        when(skillCatalogService.findByIds(List.of(1)))
                .thenReturn(Map.of(1, new SkillDto(1, "JAVA", "Java", "BACKEND")));
        when(skillScoreRepository.findById(new SkillScoreId(1L, 1)))
                .thenReturn(Optional.of(new SkillScore(1L, 1)));
        when(skillProfileService.loadSkillItemsForUser(1L)).thenReturn(List.of());
        when(reviewRepository.countByUserIdsAndAction(any(), any())).thenReturn(List.of());
        when(editRepository.findByUserIdOrderByCreatedAtDescIdDesc(1L)).thenReturn(List.of());
        when(educationService.list(1L)).thenReturn(List.of());
        when(certificateService.list(1L)).thenReturn(List.of());

        service()
                .editSelfDeclared(
                        7L,
                        1L,
                        new StaffSelfDeclaredEditRequest(
                                "SELF_SKILL", "75.255", "Cập nhật điểm tự khai", 1));

        InOrder order =
                inOrder(
                        candidateSkillLockService,
                        skillEvidenceRepository,
                        skillRecomputeService,
                        editRepository);
        order.verify(candidateSkillLockService).acquireUserLock(1L);
        order.verify(skillEvidenceRepository)
                .deleteByUserIdAndSourceAndSkillIdIn(1L, EvidenceSource.SELF, List.of(1));
        order.verify(skillEvidenceRepository).save(any());
        order.verify(skillRecomputeService).recomputeSkills(1L);

        ArgumentCaptor<ProfileEdit> editCaptor = ArgumentCaptor.forClass(ProfileEdit.class);
        order.verify(editRepository).save(editCaptor.capture());
        assertEquals(ProfileEditField.SELF_SKILL, editCaptor.getValue().getField());
        assertEquals(new BigDecimal("75.26").toPlainString(), editCaptor.getValue().getNewValue());
        assertEquals(OffsetDateTime.now(FIXED_CLOCK), editCaptor.getValue().getCreatedAt());

        verify(profileRepository, never()).save(any());
        verify(profileRepository, never()).saveAndFlush(any());
        verify(skillEvidenceRepository, never()).deleteByUserIdAndSource(eq(1L), any());
    }
}
