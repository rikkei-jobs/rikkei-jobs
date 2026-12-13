package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.SelfSkillRequest;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.candidate.service.CandidateProfileService;
import com.rikkei.jobs.candidate.service.SelfSkillService;
import com.rikkei.jobs.candidate.service.SkillRecomputeService;
import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/** HS-02 unit coverage: LMS bootstrap locking and self-declared skill replacement rules. */
@ExtendWith(MockitoExtension.class)
class CandidateProfileHs02Test {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-11-28T00:00:00Z"), ZoneOffset.UTC);

    @Mock private CandidateProfileRepository profileRepository;
    @Mock private IdentityPublicService identityPublicService;
    @Mock private ExternalApiClient externalApiClient;
    @Mock private SkillEvidenceRepository skillEvidenceRepository;
    @Mock private SkillRecomputeService skillRecomputeService;
    @Mock private SkillCatalogService skillCatalogService;

    @Test
    @DisplayName("First read bootstraps LMS-owned fields and keeps the profile private")
    void firstReadBootstrapsFromLms() throws Exception {
        ObjectMapper objectMapper = new ObjectMapper();
        CandidateProfileService service =
                new CandidateProfileService(
                        profileRepository,
                        identityPublicService,
                        externalApiClient,
                        objectMapper,
                        FIXED_CLOCK);

        when(profileRepository.findById(1L)).thenReturn(Optional.empty());
        when(identityPublicService.findLmsUserIdByUserId(1L)).thenReturn(Optional.of("lms-sv-001"));
        when(externalApiClient.getStudentProfile("lms-sv-001"))
                .thenReturn(
                        "{\"fullName\":\"Nguyễn Văn An\",\"email\":\"candidate1@rikkeijobs.test\","
                                + "\"program\":\"Kỹ sư phần mềm\",\"classCode\":\"KS25-CNTT1\","
                                + "\"courseName\":\"K25\"}");
        when(profileRepository.save(any(CandidateProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.getOrBootstrap(1L);

        assertEquals("Nguyễn Văn An", response.fullName());
        assertEquals("Kỹ sư phần mềm", response.program());
        assertEquals("KS25-CNTT1", response.classCode());
        assertEquals("K25", response.courseName());
        assertTrue(!response.publicProfile(), "A new profile defaults to PRIVATE");
    }

    @Test
    @DisplayName("Bootstrap still creates a local profile when the LMS is unreachable")
    void bootstrapFallsBackWhenLmsUnavailable() {
        ObjectMapper objectMapper = new ObjectMapper();
        CandidateProfileService service =
                new CandidateProfileService(
                        profileRepository,
                        identityPublicService,
                        externalApiClient,
                        objectMapper,
                        FIXED_CLOCK);

        when(profileRepository.findById(2L)).thenReturn(Optional.empty());
        when(identityPublicService.findLmsUserIdByUserId(2L)).thenReturn(Optional.of("lms-sv-002"));
        when(externalApiClient.getStudentProfile("lms-sv-002"))
                .thenThrow(
                        new com.rikkei.jobs.common.exception.ExternalUnavailableException("down"));
        when(profileRepository.save(any(CandidateProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.getOrBootstrap(2L);

        assertEquals(2L, response.userId());
        assertEquals(null, response.program());
        assertTrue(!response.publicProfile());
    }

    @Test
    @DisplayName("Bootstrap still creates a local profile when the LMS has no student record")
    void bootstrapFallsBackWhenLmsStudentMissing() {
        ObjectMapper objectMapper = new ObjectMapper();
        CandidateProfileService service =
                new CandidateProfileService(
                        profileRepository,
                        identityPublicService,
                        externalApiClient,
                        objectMapper,
                        FIXED_CLOCK);

        when(profileRepository.findById(4L)).thenReturn(Optional.empty());
        when(identityPublicService.findLmsUserIdByUserId(4L)).thenReturn(Optional.of("lms-sv-404"));
        when(externalApiClient.getStudentProfile("lms-sv-404"))
                .thenThrow(
                        new com.rikkei.jobs.common.exception.ExternalResourceNotFoundException(
                                "not found"));
        when(profileRepository.save(any(CandidateProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.getOrBootstrap(4L);

        assertEquals(4L, response.userId());
        assertEquals(null, response.fullName());
        assertTrue(!response.publicProfile());
    }

    @Test
    @DisplayName("An existing row without LMS data is back-filled on read")
    void existingRowWithoutLmsDataIsBackFilled() {
        CandidateProfileService service =
                new CandidateProfileService(
                        profileRepository,
                        identityPublicService,
                        externalApiClient,
                        new ObjectMapper(),
                        FIXED_CLOCK);
        CandidateProfile empty = new CandidateProfile(1L);
        CandidateProfile filled = new CandidateProfile(1L);
        filled.applyLmsData(
                "Nguyễn Văn An",
                "candidate1@rikkeijobs.test",
                "Kỹ sư phần mềm",
                "KS25-CNTT1",
                "K25");

        when(profileRepository.findById(1L))
                .thenReturn(Optional.of(empty))
                .thenReturn(Optional.of(filled));
        when(identityPublicService.findLmsUserIdByUserId(1L)).thenReturn(Optional.of("lms-sv-001"));
        when(externalApiClient.getStudentProfile("lms-sv-001"))
                .thenReturn(
                        "{\"fullName\":\"Nguyễn Văn An\",\"email\":\"candidate1@rikkeijobs.test\","
                                + "\"program\":\"Kỹ sư phần mềm\",\"classCode\":\"KS25-CNTT1\","
                                + "\"courseName\":\"K25\"}");

        var response = service.getOrBootstrap(1L);

        verify(profileRepository)
                .fillMissingLmsData(
                        1L,
                        "Nguyễn Văn An",
                        "candidate1@rikkeijobs.test",
                        "Kỹ sư phần mềm",
                        "KS25-CNTT1",
                        "K25");
        verify(profileRepository, never()).save(any(CandidateProfile.class));
        assertEquals("KS25-CNTT1", response.classCode());
    }

    @Test
    @DisplayName("A complete existing row is returned without calling the LMS")
    void completeRowSkipsLms() {
        CandidateProfileService service =
                new CandidateProfileService(
                        profileRepository,
                        identityPublicService,
                        externalApiClient,
                        new ObjectMapper(),
                        FIXED_CLOCK);
        CandidateProfile complete = new CandidateProfile(1L);
        complete.applyLmsData("A", "a@rikkeijobs.test", "P", "C", "K");
        when(profileRepository.findById(1L)).thenReturn(Optional.of(complete));

        assertEquals("P", service.getOrBootstrap(1L).program());

        verify(identityPublicService, never()).findLmsUserIdByUserId(any());
        verify(externalApiClient, never()).getStudentProfile(anyString());
    }

    @Test
    @DisplayName("Update never calls the LMS and never writes LMS-owned fields")
    void updateDoesNotTouchLmsFields() {
        ObjectMapper objectMapper = new ObjectMapper();
        CandidateProfileService service =
                new CandidateProfileService(
                        profileRepository,
                        identityPublicService,
                        externalApiClient,
                        objectMapper,
                        FIXED_CLOCK);

        CandidateProfile existing = new CandidateProfile(1L);
        existing.applyLmsData(
                "Nguyễn Văn An",
                "candidate1@rikkeijobs.test",
                "Kỹ sư phần mềm",
                "KS25-CNTT1",
                "K25");
        when(profileRepository.findById(1L)).thenReturn(Optional.of(existing));
        when(profileRepository.save(any(CandidateProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response =
                service.update(
                        1L,
                        new com.rikkei.jobs.candidate.dto.UpdateProfileRequest(
                                "Nguyễn Văn An",
                                null,
                                null,
                                "0901234567",
                                "candidate1@rikkeijobs.test",
                                null,
                                null,
                                null,
                                null,
                                false));

        verify(externalApiClient, never()).getStudentProfile(anyString());
        assertEquals("KS25-CNTT1", response.classCode(), "class_code is LMS-owned and unchanged");
        assertEquals("Kỹ sư phần mềm", response.program());
        assertEquals("K25", response.courseName());
        assertTrue(!response.publicProfile(), "Profile edits cannot grant publication consent");
    }

    @Test
    void editingPendingProfilePreservesPublicationConsent() {
        CandidateProfile existing = new CandidateProfile(1L);
        existing.submitForReview(java.time.OffsetDateTime.now(FIXED_CLOCK));
        existing.updateEditableFields(
                "Updated name",
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                java.time.OffsetDateTime.now(FIXED_CLOCK));

        assertTrue(existing.isPublicProfile(), "A stale HS-02 form must not revoke HS-05 consent");
        assertEquals(
                com.rikkei.jobs.candidate.model.ProfileVisibility.PENDING,
                existing.getVisibility());
    }

    @Test
    @DisplayName("Self-skill replace rejects duplicate, unknown and out-of-range entries")
    void selfSkillValidation() {
        SelfSkillService service =
                new SelfSkillService(
                        skillEvidenceRepository,
                        skillRecomputeService,
                        skillCatalogService,
                        FIXED_CLOCK);

        assertThrows(
                ValidationException.class,
                () ->
                        service.replaceSelfSkills(
                                1L,
                                List.of(
                                        new SelfSkillRequest(1, new BigDecimal("50")),
                                        new SelfSkillRequest(1, new BigDecimal("60")))));

        when(skillCatalogService.findByIds(List.of(99))).thenReturn(Map.of());
        assertThrows(
                ValidationException.class,
                () ->
                        service.replaceSelfSkills(
                                1L, List.of(new SelfSkillRequest(99, new BigDecimal("50")))));

        assertThrows(
                ValidationException.class,
                () ->
                        service.replaceSelfSkills(
                                1L, List.of(new SelfSkillRequest(1, new BigDecimal("150")))));
    }

    @Test
    @DisplayName("Self-skill replace writes SELF evidence and recomputes scores")
    void selfSkillReplaceWritesEvidence() {
        SelfSkillService service =
                new SelfSkillService(
                        skillEvidenceRepository,
                        skillRecomputeService,
                        skillCatalogService,
                        FIXED_CLOCK);

        when(skillCatalogService.findByIds(List.of(1)))
                .thenReturn(Map.of(1, new SkillDto(1, "JAVA", "Java", "PROGRAMMING")));

        service.replaceSelfSkills(1L, List.of(new SelfSkillRequest(1, new BigDecimal("75"))));

        verify(skillEvidenceRepository)
                .deleteByUserIdAndSource(1L, com.rikkei.jobs.candidate.model.EvidenceSource.SELF);
        verify(skillEvidenceRepository)
                .save(any(com.rikkei.jobs.candidate.model.SkillEvidence.class));
        verify(skillRecomputeService).recomputeSkills(1L);
    }

    @Test
    @DisplayName("Empty self-skill payload clears the candidate's self-declared skills")
    void emptySelfSkillsClears() {
        SelfSkillService service =
                new SelfSkillService(
                        skillEvidenceRepository,
                        skillRecomputeService,
                        skillCatalogService,
                        FIXED_CLOCK);

        service.replaceSelfSkills(1L, List.of());

        verify(skillEvidenceRepository)
                .deleteByUserIdAndSource(1L, com.rikkei.jobs.candidate.model.EvidenceSource.SELF);
        verify(skillEvidenceRepository, never())
                .save(any(com.rikkei.jobs.candidate.model.SkillEvidence.class));
        verify(skillRecomputeService).recomputeSkills(1L);
    }

    @Test
    @DisplayName("Profile update trims blank optional values to null")
    void updateTrimsBlanks() {
        ObjectMapper objectMapper = new ObjectMapper();
        CandidateProfileService service =
                new CandidateProfileService(
                        profileRepository,
                        identityPublicService,
                        externalApiClient,
                        objectMapper,
                        FIXED_CLOCK);

        CandidateProfile existing = new CandidateProfile(3L);
        when(profileRepository.findById(3L)).thenReturn(Optional.of(existing));
        when(profileRepository.save(any(CandidateProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response =
                service.update(
                        3L,
                        new com.rikkei.jobs.candidate.dto.UpdateProfileRequest(
                                "  Lê Minh Châu  ",
                                null,
                                null,
                                "   ",
                                null,
                                "   ",
                                null,
                                "   ",
                                null,
                                false));

        assertEquals("Lê Minh Châu", response.fullName());
        assertEquals(null, response.phone());
        assertEquals(null, response.address());
        assertEquals(null, response.headline());
        assertNotNull(response.updatedAt());
    }

    @Test
    @DisplayName("Update rejects a legacy publicProfile=true instead of silently dropping it")
    void updateRejectsLegacyPublicFlag() {
        CandidateProfileService service =
                new CandidateProfileService(
                        profileRepository,
                        identityPublicService,
                        externalApiClient,
                        new ObjectMapper(),
                        FIXED_CLOCK);

        assertThrows(
                ValidationException.class,
                () ->
                        service.update(
                                1L,
                                new com.rikkei.jobs.candidate.dto.UpdateProfileRequest(
                                        "Nguyễn Văn An",
                                        null,
                                        null,
                                        "0901234567",
                                        null,
                                        null,
                                        null,
                                        null,
                                        null,
                                        true)));
        verify(profileRepository, never()).save(any(CandidateProfile.class));
    }

    @Test
    @DisplayName("Update accepts null legacy publicProfile field without modifying consent")
    void updateAcceptsNullLegacyPublicFlag() {
        CandidateProfileService service =
                new CandidateProfileService(
                        profileRepository,
                        identityPublicService,
                        externalApiClient,
                        new ObjectMapper(),
                        FIXED_CLOCK);

        CandidateProfile existing = new CandidateProfile(1L);
        when(profileRepository.findById(1L)).thenReturn(Optional.of(existing));
        when(profileRepository.save(any(CandidateProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response =
                service.update(
                        1L,
                        new com.rikkei.jobs.candidate.dto.UpdateProfileRequest(
                                "Nguyễn Văn An",
                                null,
                                null,
                                "0901234567",
                                null,
                                null,
                                null,
                                "Kỹ sư Java",
                                null,
                                null));

        assertEquals("Kỹ sư Java", response.headline());
        assertTrue(!response.publicProfile());
    }
}
