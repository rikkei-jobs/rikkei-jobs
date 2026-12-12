package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.candidate.dto.PortfolioProjectRequest;
import com.rikkei.jobs.candidate.model.PortfolioMedia;
import com.rikkei.jobs.candidate.model.PortfolioMediaType;
import com.rikkei.jobs.candidate.model.PortfolioProject;
import com.rikkei.jobs.candidate.model.PortfolioSource;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.PortfolioProjectRepository;
import com.rikkei.jobs.candidate.service.CandidateFileService;
import com.rikkei.jobs.candidate.service.CandidateFileValidator.ValidatedFile;
import com.rikkei.jobs.candidate.service.PortfolioService;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/** HS-03 unit coverage: IOC protection, visibility rules and the six-image cap. */
@ExtendWith(MockitoExtension.class)
class PortfolioServiceTest {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-11-28T00:00:00Z"), ZoneOffset.UTC);

    @Mock private PortfolioProjectRepository projectRepository;
    @Mock private CandidateProfileRepository profileRepository;
    @Mock private CandidateFileService fileService;

    private PortfolioService service() {
        return new PortfolioService(projectRepository, profileRepository, fileService, FIXED_CLOCK);
    }

    private static PortfolioProject iocProject() {
        PortfolioProject project =
                new PortfolioProject(1L, PortfolioSource.IOC, 7L, OffsetDateTime.now(FIXED_CLOCK));
        project.updateDetails(
                "IOC Java Backend",
                "Backend Developer",
                "Mô tả gốc",
                "Java, Spring Boot",
                "https://github.com/demo/ioc",
                null,
                null,
                null,
                true,
                OffsetDateTime.now(FIXED_CLOCK));
        return project;
    }

    private static PortfolioProject personalProject() {
        PortfolioProject project =
                new PortfolioProject(
                        1L, PortfolioSource.PERSONAL, null, OffsetDateTime.now(FIXED_CLOCK));
        project.updateDetails(
                "Dự án cá nhân",
                "Fullstack",
                "Mô tả",
                "React",
                "https://github.com/demo/personal",
                null,
                null,
                null,
                true,
                OffsetDateTime.now(FIXED_CLOCK));
        return project;
    }

    @Test
    @DisplayName("Deleting an IOC project is blocked")
    void deleteIocIsBlocked() {
        when(projectRepository.findWithMediaByIdAndUserId(5L, 1L))
                .thenReturn(Optional.of(iocProject()));

        ValidationException ex =
                assertThrows(ValidationException.class, () -> service().delete(1L, 5L));

        assertTrue(ex.getMessage().contains("không thể xoá"));
        verify(projectRepository, never()).delete(any(PortfolioProject.class));
    }

    @Test
    @DisplayName("Deleting a personal project succeeds and removes its uploaded files")
    void deletePersonalSucceeds() {
        PortfolioProject project = personalProject();
        when(projectRepository.findWithMediaByIdAndUserId(6L, 1L)).thenReturn(Optional.of(project));

        service().delete(1L, 6L);

        verify(projectRepository).delete(project);
        verify(fileService).deleteOwned(1L, List.of());
    }

    @Test
    @DisplayName("Deleting a personal project deletes only its own uploaded file ids")
    void deletePersonalRemovesUploadedMediaFiles() {
        PortfolioProject project = personalProject();
        project.getMedia()
                .add(
                        new PortfolioMedia(
                                project,
                                PortfolioMediaType.IMAGE,
                                "/api/v1/files/41",
                                null,
                                0,
                                OffsetDateTime.now(FIXED_CLOCK)));
        project.getMedia()
                .add(
                        new PortfolioMedia(
                                project,
                                PortfolioMediaType.IMAGE,
                                "https://cdn.example.com/external.png",
                                null,
                                1,
                                OffsetDateTime.now(FIXED_CLOCK)));
        when(projectRepository.findWithMediaByIdAndUserId(6L, 1L)).thenReturn(Optional.of(project));

        service().delete(1L, 6L);

        verify(fileService).deleteOwned(1L, List.of(41L));
    }

    @Test
    @DisplayName("A new project takes MAX(sort_order) + 1 so deletes never create duplicates")
    void createUsesMaxSortOrderPlusOne() {
        when(projectRepository.findMaxSortOrderByUserId(1L)).thenReturn(4);
        when(projectRepository.save(any(PortfolioProject.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response =
                service()
                        .create(
                                1L,
                                new PortfolioProjectRequest(
                                        "Dự án mới",
                                        null,
                                        null,
                                        null,
                                        null,
                                        null,
                                        null,
                                        null,
                                        true));

        assertEquals(5, response.sortOrder());
        verify(projectRepository, never()).countByUserId(anyLong());
    }

    @Test
    @DisplayName("An IOC update ignores invalid dates because IOC dates are verified and locked")
    void updateIocIgnoresInvalidDates() {
        PortfolioProject project = iocProject();
        when(projectRepository.findWithMediaByIdAndUserId(5L, 1L)).thenReturn(Optional.of(project));
        when(projectRepository.save(any(PortfolioProject.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response =
                service()
                        .update(
                                1L,
                                5L,
                                new PortfolioProjectRequest(
                                        "IOC Java Backend",
                                        "Backend Developer",
                                        "Mô tả",
                                        null,
                                        null,
                                        null,
                                        java.time.LocalDate.parse("2026-12-31"),
                                        java.time.LocalDate.parse("2026-01-01"),
                                        true));

        assertEquals("IOC Java Backend", response.name());
    }

    @Test
    @DisplayName("A personal update still rejects an end date before the start date")
    void updatePersonalRejectsInvalidDates() {
        PortfolioProject project = personalProject();
        when(projectRepository.findWithMediaByIdAndUserId(6L, 1L)).thenReturn(Optional.of(project));

        assertThrows(
                ValidationException.class,
                () ->
                        service()
                                .update(
                                        1L,
                                        6L,
                                        new PortfolioProjectRequest(
                                                "Dự án cá nhân",
                                                null,
                                                null,
                                                null,
                                                null,
                                                null,
                                                java.time.LocalDate.parse("2026-12-31"),
                                                java.time.LocalDate.parse("2026-01-01"),
                                                true)));
    }

    @Test
    @DisplayName("Updating an IOC project keeps its verified identity fields")
    void updateIocKeepsVerifiedFields() {
        PortfolioProject project = iocProject();
        when(projectRepository.findWithMediaByIdAndUserId(5L, 1L)).thenReturn(Optional.of(project));
        when(projectRepository.save(any(PortfolioProject.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response =
                service()
                        .update(
                                1L,
                                5L,
                                new PortfolioProjectRequest(
                                        "Tên bị đổi",
                                        "Tech Lead",
                                        "Mô tả mới",
                                        "Kubernetes",
                                        "https://evil.example.com",
                                        null,
                                        null,
                                        null,
                                        false));

        assertEquals("IOC Java Backend", response.name(), "IOC name stays verified");
        assertEquals("Java, Spring Boot", response.techStack());
        assertEquals("https://github.com/demo/ioc", response.repoUrl());
        assertEquals("Tech Lead", response.role(), "role is editable");
        assertEquals("Mô tả mới", response.description(), "description is editable");
        assertFalse(response.visible(), "visibility is editable");
        assertFalse(response.deletable());
        assertTrue(response.verified());
    }

    @Test
    @DisplayName("Reordering rejects a list that is not exactly the candidate's projects")
    void reorderRejectsPartialList() {
        PortfolioProject first = personalProject();
        when(projectRepository.findByUserIdOrderBySortOrderAscIdAsc(1L)).thenReturn(List.of(first));

        assertThrows(ValidationException.class, () -> service().reorder(1L, List.of()));
    }

    @Test
    @DisplayName("The seventh image is rejected")
    void seventhImageIsRejected() {
        PortfolioProject project = personalProject();
        ValidatedFile image = new ValidatedFile(new byte[] {1, 2, 3}, "image/png", "PNG", "png");
        for (int index = 0; index < PortfolioService.MAX_IMAGES_PER_PROJECT; index++) {
            when(fileService.store(anyLong(), any(), any()))
                    .thenReturn(
                            new CandidateFileService.StoredFile(
                                    (long) index + 1, "/api/v1/files/1", "PNG"));
        }
        when(projectRepository.findWithMediaByIdAndUserId(6L, 1L)).thenReturn(Optional.of(project));
        when(projectRepository.save(any(PortfolioProject.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        for (int index = 0; index < PortfolioService.MAX_IMAGES_PER_PROJECT; index++) {
            service().addImage(1L, 6L, "image.png", image, null);
        }

        ValidationException ex =
                assertThrows(
                        ValidationException.class,
                        () -> service().addImage(1L, 6L, "image.png", image, null));
        assertTrue(ex.getMessage().contains("tối đa 6 ảnh"));
    }

    @Test
    @DisplayName("A non-image upload is rejected for portfolio media")
    void nonImageIsRejected() {
        ValidatedFile pdf = new ValidatedFile(new byte[] {1}, "application/pdf", "PDF", "pdf");

        assertThrows(
                ValidationException.class, () -> service().addImage(1L, 6L, "doc.pdf", pdf, null));
    }

    @Test
    @DisplayName("HR sees only visible projects of a public profile")
    void hrSeesOnlyVisibleProjectsOfPublicProfile() {
        when(profileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                        2L, ProfileVisibility.PUBLIC))
                .thenReturn(true);
        when(projectRepository.findByUserIdAndVisibleTrueOrderBySortOrderAscIdAsc(2L))
                .thenReturn(List.of(personalProject()));

        var result = service().listOf(9L, "HR", 2L);

        assertEquals(1, result.size());
        verify(projectRepository).findByUserIdAndVisibleTrueOrderBySortOrderAscIdAsc(2L);
    }

    @Test
    @DisplayName("A private profile hides the portfolio from HR")
    void privateProfileReturnsNotFound() {
        when(profileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                        3L, ProfileVisibility.PUBLIC))
                .thenReturn(false);

        assertThrows(ResourceNotFoundException.class, () -> service().listOf(9L, "HR", 3L));
        verify(projectRepository, never()).findByUserIdAndVisibleTrueOrderBySortOrderAscIdAsc(3L);
    }
}
