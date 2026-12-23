package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.candidate.model.CandidateFile;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import com.rikkei.jobs.candidate.repository.CandidateFileRepository;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.PortfolioProjectRepository;
import com.rikkei.jobs.candidate.service.CandidateFileService;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.security.OwnershipGuard;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

/**
 * HS-02 file access: owner-only by default; HR cross-read only for files attached to a visible
 * portfolio project of a public profile.
 */
@ExtendWith(MockitoExtension.class)
class CandidateFileServiceTest {

    private static final Long OWNER_ID = 1L;
    private static final Long OTHER_CANDIDATE_ID = 2L;
    private static final Long HR_ID = 30L;
    private static final Long FILE_ID = 7L;

    @Mock private CandidateFileRepository fileRepository;
    @Mock private CandidateProfileRepository profileRepository;
    @Mock private PortfolioProjectRepository projectRepository;

    private CandidateFileService service;
    private CandidateFile ownerFile;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-01T00:00:00Z"), ZoneOffset.UTC);
        service =
                new CandidateFileService(
                        fileRepository, profileRepository, projectRepository, clock);
        ownerFile =
                new CandidateFile(
                        OWNER_ID,
                        "certificate.pdf",
                        "application/pdf",
                        "PDF",
                        "%PDF-1.7".getBytes(StandardCharsets.US_ASCII),
                        OffsetDateTime.now(clock));
        ReflectionTestUtils.setField(ownerFile, "id", FILE_ID);
    }

    @Test
    @DisplayName("Owner downloads an owned file without any profile visibility lookup")
    void ownerDownloadsOwnFile() {
        when(fileRepository.findById(FILE_ID)).thenReturn(Optional.of(ownerFile));

        var file = service.load(OWNER_ID, OwnershipGuard.ROLE_CANDIDATE, FILE_ID);

        assertEquals("certificate.pdf", file.filename());
        assertEquals("application/pdf", file.contentType());
        assertArrayEquals("%PDF-1.7".getBytes(StandardCharsets.US_ASCII), file.data());
        verify(profileRepository, never())
                .existsByUserIdAndPublicProfileTrueAndVisibility(anyLong(), any());
    }

    @Test
    @DisplayName("HR downloads a file attached to a visible project of a public profile")
    void hrDownloadsFileOfVisibleProjectOfPublicProfile() {
        when(fileRepository.findById(FILE_ID)).thenReturn(Optional.of(ownerFile));
        when(profileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                        OWNER_ID, ProfileVisibility.PUBLIC))
                .thenReturn(true);
        when(projectRepository.existsVisibleMediaUrl(OWNER_ID, "/api/v1/files/" + FILE_ID))
                .thenReturn(true);

        var file = service.load(HR_ID, OwnershipGuard.ROLE_HR, FILE_ID);

        assertEquals("certificate.pdf", file.filename());
    }

    @Test
    @DisplayName(
            "HR gets 404 for a file of a public profile that no visible project references"
                    + " (hidden project, certificate or orphaned upload)")
    void hrGetsNotFoundForFileOutsideVisibleProjects() {
        when(fileRepository.findById(FILE_ID)).thenReturn(Optional.of(ownerFile));
        when(profileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                        OWNER_ID, ProfileVisibility.PUBLIC))
                .thenReturn(true);
        when(projectRepository.existsVisibleMediaUrl(OWNER_ID, "/api/v1/files/" + FILE_ID))
                .thenReturn(false);

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.load(HR_ID, OwnershipGuard.ROLE_HR, FILE_ID));
    }

    @Test
    @DisplayName("HR gets 404 for a file of a private candidate profile")
    void hrGetsNotFoundForPrivateProfile() {
        when(fileRepository.findById(FILE_ID)).thenReturn(Optional.of(ownerFile));
        when(profileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                        OWNER_ID, ProfileVisibility.PUBLIC))
                .thenReturn(false);

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.load(HR_ID, OwnershipGuard.ROLE_HR, FILE_ID));
        verify(projectRepository, never()).existsVisibleMediaUrl(anyLong(), any());
    }

    @Test
    @DisplayName("Another candidate gets 404 even when the owner profile is public")
    void otherCandidateGetsNotFound() {
        when(fileRepository.findById(FILE_ID)).thenReturn(Optional.of(ownerFile));

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.load(OTHER_CANDIDATE_ID, OwnershipGuard.ROLE_CANDIDATE, FILE_ID));
        verify(profileRepository, never())
                .existsByUserIdAndPublicProfileTrueAndVisibility(anyLong(), any());
    }

    @Test
    @DisplayName("Missing file id resolves to 404")
    void missingFileResolvesToNotFound() {
        when(fileRepository.findById(FILE_ID)).thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.load(OWNER_ID, OwnershipGuard.ROLE_CANDIDATE, FILE_ID));
    }

    @Test
    @DisplayName("deleteOwned delegates to the scoped repository delete")
    void deleteOwnedIsScoped() {
        service.deleteOwned(OWNER_ID, List.of(FILE_ID));

        verify(fileRepository).deleteAllByUserIdAndIdIn(OWNER_ID, List.of(FILE_ID));
    }

    @Test
    @DisplayName("deleteOwned is a no-op for an empty id list")
    void deleteOwnedToleratesEmptyInput() {
        service.deleteOwned(OWNER_ID, List.of());

        verify(fileRepository, never()).deleteAllByUserIdAndIdIn(any(), any());
    }
}
