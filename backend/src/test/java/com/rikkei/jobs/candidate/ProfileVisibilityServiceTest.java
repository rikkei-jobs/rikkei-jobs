package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.ProfileReview;
import com.rikkei.jobs.candidate.model.ProfileReviewAction;
import com.rikkei.jobs.candidate.model.ProfileVisibility;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.ProfileReviewRepository;
import com.rikkei.jobs.candidate.service.ProfileVisibilityService;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/** HS-05 state machine, consent gate, rejection reason and recruiter-visibility rule. */
@ExtendWith(MockitoExtension.class)
class ProfileVisibilityServiceTest {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-11-28T00:00:00Z"), ZoneOffset.UTC);

    @Mock private CandidateProfileRepository profileRepository;
    @Mock private ProfileReviewRepository reviewRepository;

    private ProfileVisibilityService service() {
        return new ProfileVisibilityService(profileRepository, reviewRepository, FIXED_CLOCK);
    }

    @ParameterizedTest
    @CsvSource({
        "PRIVATE,approve",
        "PRIVATE,reject",
        "PRIVATE,withdraw",
        "PENDING,submit",
        "PUBLIC,submit",
        "PUBLIC,approve",
        "PUBLIC,reject",
        "REJECTED,approve",
        "REJECTED,reject",
        "REJECTED,withdraw"
    })
    void everyInvalidTransitionConflictsWithoutAudit(ProfileVisibility state, String action) {
        when(profileRepository.findById(1L)).thenReturn(Optional.of(profile(state, false)));
        assertThrows(
                ConflictException.class,
                () -> {
                    switch (action) {
                        case "submit" -> service().submit(1L, true);
                        case "approve" -> service().approve(7L, 1L);
                        case "reject" -> service().reject(7L, 1L, "Update details");
                        case "withdraw" -> service().withdraw(1L);
                        default -> throw new IllegalArgumentException(action);
                    }
                });
        verify(reviewRepository, never()).save(any(ProfileReview.class));
    }

    @Test
    void rejectsUnboundedOrUnsupportedHistoryQueries() {
        assertThrows(
                ValidationException.class, () -> service().history(1L, 0, 20, "createdAt,desc"));
        assertThrows(
                ValidationException.class, () -> service().history(1L, 1, 101, "createdAt,desc"));
        assertThrows(ValidationException.class, () -> service().history(1L, 1, 20, "reason,asc"));
        assertThrows(
                ValidationException.class,
                () -> service().history(1L, 1, 20, "createdAt,desc,extra"));
    }

    /** A profile in the given state, with the candidate's own intent flag set consistently. */
    private static CandidateProfile profile(ProfileVisibility visibility, boolean publicIntent) {
        CandidateProfile profile = new CandidateProfile(1L);
        profile.updateEditableFields(
                "Nguyễn Văn An",
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                publicIntent,
                java.time.OffsetDateTime.now(FIXED_CLOCK));
        switch (visibility) {
            case PENDING -> profile.submitForReview(java.time.OffsetDateTime.now(FIXED_CLOCK));
            case PUBLIC -> {
                profile.submitForReview(java.time.OffsetDateTime.now(FIXED_CLOCK));
                profile.approve(java.time.OffsetDateTime.now(FIXED_CLOCK));
            }
            case REJECTED -> {
                profile.submitForReview(java.time.OffsetDateTime.now(FIXED_CLOCK));
                profile.reject(java.time.OffsetDateTime.now(FIXED_CLOCK));
            }
            default -> {}
        }
        return profile;
    }

    @Test
    @DisplayName("Submitting without consent is rejected before any state change")
    void submitRequiresConsent() {
        assertThrows(ValidationException.class, () -> service().submit(1L, false));
        verify(profileRepository, never()).findById(1L);
        verify(reviewRepository, never()).save(any(ProfileReview.class));
    }

    @Test
    @DisplayName("PRIVATE becomes PENDING and records a SUBMIT row with the candidate as actor")
    void privateBecomesPending() {
        CandidateProfile profile = profile(ProfileVisibility.PRIVATE, false);
        when(profileRepository.findById(1L)).thenReturn(Optional.of(profile));
        when(profileRepository.save(any(CandidateProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(reviewRepository.findFirstByUserIdAndActionOrderByCreatedAtDescIdDesc(
                        1L, ProfileReviewAction.REJECT))
                .thenReturn(Optional.empty());

        var response = service().submit(1L, true);

        assertEquals("PENDING", response.visibility());
        assertNotNull(profile.getConsentAt());
        ArgumentCaptor<ProfileReview> captor = ArgumentCaptor.forClass(ProfileReview.class);
        verify(reviewRepository).save(captor.capture());
        assertEquals(ProfileReviewAction.SUBMIT, captor.getValue().getAction());
        assertEquals(1L, captor.getValue().getActorId());
    }

    @Test
    @DisplayName("REJECTED can be resubmitted, matching the 'fix and resend' rule")
    void rejectedCanResubmit() {
        CandidateProfile profile = profile(ProfileVisibility.REJECTED, true);
        when(profileRepository.findById(1L)).thenReturn(Optional.of(profile));
        when(profileRepository.save(any(CandidateProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(reviewRepository.findFirstByUserIdAndActionOrderByCreatedAtDescIdDesc(
                        1L, ProfileReviewAction.REJECT))
                .thenReturn(Optional.empty());

        assertEquals("PENDING", service().submit(1L, true).visibility());
    }

    @Test
    @DisplayName("Submitting an already PENDING or PUBLIC profile returns 409")
    void submitRejectsAlreadySubmitted() {
        when(profileRepository.findById(1L))
                .thenReturn(Optional.of(profile(ProfileVisibility.PENDING, true)));

        assertThrows(ConflictException.class, () -> service().submit(1L, true));
    }

    @Test
    @DisplayName("Withdrawing a PUBLIC profile takes effect immediately")
    void withdrawPublicBecomesPrivate() {
        CandidateProfile profile = profile(ProfileVisibility.PUBLIC, true);
        when(profileRepository.findById(1L)).thenReturn(Optional.of(profile));
        when(profileRepository.save(any(CandidateProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(reviewRepository.findFirstByUserIdAndActionOrderByCreatedAtDescIdDesc(
                        1L, ProfileReviewAction.REJECT))
                .thenReturn(Optional.empty());

        var response = service().withdraw(1L);

        assertEquals("PRIVATE", response.visibility());
        assertFalse(response.visibleToRecruiters());
        assertNotNull(profile.getConsentWithdrawnAt());
    }

    @Test
    @DisplayName("Withdrawing a PRIVATE profile returns 409")
    void withdrawPrivateConflicts() {
        when(profileRepository.findById(1L))
                .thenReturn(Optional.of(profile(ProfileVisibility.PRIVATE, false)));

        assertThrows(ConflictException.class, () -> service().withdraw(1L));
    }

    @Test
    @DisplayName("Approving a PRIVATE profile returns 409 and writes no audit row")
    void approvePrivateConflicts() {
        when(profileRepository.findById(1L))
                .thenReturn(Optional.of(profile(ProfileVisibility.PRIVATE, false)));

        assertThrows(ConflictException.class, () -> service().approve(9L, 1L));
        verify(reviewRepository, never()).save(any(ProfileReview.class));
    }

    @Test
    @DisplayName("Approving a PENDING profile makes it visible to recruiters")
    void approvePendingBecomesPublic() {
        CandidateProfile profile = profile(ProfileVisibility.PENDING, true);
        when(profileRepository.findById(1L)).thenReturn(Optional.of(profile));
        when(profileRepository.save(any(CandidateProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(reviewRepository.findFirstByUserIdAndActionOrderByCreatedAtDescIdDesc(
                        1L, ProfileReviewAction.REJECT))
                .thenReturn(Optional.empty());

        var response = service().approve(9L, 1L);

        assertEquals("PUBLIC", response.visibility());
        assertTrue(response.visibleToRecruiters());

        ArgumentCaptor<ProfileReview> captor = ArgumentCaptor.forClass(ProfileReview.class);
        verify(reviewRepository).save(captor.capture());
        assertEquals(ProfileReviewAction.APPROVE, captor.getValue().getAction());
        assertEquals(9L, captor.getValue().getActorId(), "staff actor is recorded");
    }

    @Test
    @DisplayName("A rejection without a reason is refused before any state change")
    void rejectRequiresReason() {
        assertThrows(ValidationException.class, () -> service().reject(9L, 1L, "  "));
        verify(reviewRepository, never()).save(any(ProfileReview.class));
    }

    @Test
    @DisplayName("A rejection stores the trimmed reason and the candidate sees it")
    void rejectStoresReason() {
        CandidateProfile profile = profile(ProfileVisibility.PENDING, true);
        when(profileRepository.findById(1L)).thenReturn(Optional.of(profile));
        when(profileRepository.save(any(CandidateProfile.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(reviewRepository.findFirstByUserIdAndActionOrderByCreatedAtDescIdDesc(
                        1L, ProfileReviewAction.REJECT))
                .thenAnswer(
                        invocation -> {
                            ProfileReview saved =
                                    new ProfileReview(
                                            1L,
                                            ProfileReviewAction.REJECT,
                                            "Bổ sung vai trò dự án",
                                            9L,
                                            java.time.OffsetDateTime.now(FIXED_CLOCK));
                            return Optional.of(saved);
                        });

        var response = service().reject(9L, 1L, "  Bổ sung vai trò dự án  ");

        assertEquals("REJECTED", response.visibility());
        assertEquals("Bổ sung vai trò dự án", response.lastRejectionReason());

        ArgumentCaptor<ProfileReview> captor = ArgumentCaptor.forClass(ProfileReview.class);
        verify(reviewRepository).save(captor.capture());
        assertEquals("Bổ sung vai trò dự án", captor.getValue().getReason());
    }

    @Test
    @DisplayName("Recruiters only see a profile that is both opted in and approved")
    void recruiterVisibilityNeedsBothFlags() {
        ProfileVisibilityService svc = service();

        when(profileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                        1L, ProfileVisibility.PUBLIC))
                .thenReturn(true);
        assertTrue(svc.isVisibleToRecruiters(1L));

        when(profileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                        2L, ProfileVisibility.PUBLIC))
                .thenReturn(false);
        assertFalse(svc.isVisibleToRecruiters(2L));
    }

    @Test
    @DisplayName("A PUBLIC row with the intent flag off stays hidden from recruiters")
    void publicWithoutIntentStaysHidden() {
        CandidateProfile profile = new CandidateProfile(1L);
        profile.approve(java.time.OffsetDateTime.now(FIXED_CLOCK));

        assertFalse(
                profile.isVisibleToRecruiters(),
                "is_public is the candidate's intent and must still gate visibility");
    }

    @Test
    @DisplayName("Submitting switches the intent flag on so approval is actually visible")
    void submitEnablesRecruiterVisibility() {
        CandidateProfile profile = new CandidateProfile(1L);
        profile.submitForReview(java.time.OffsetDateTime.now(FIXED_CLOCK));

        assertTrue(profile.isPublicProfile(), "submitting is an explicit opt-in");
        profile.approve(java.time.OffsetDateTime.now(FIXED_CLOCK));
        assertTrue(profile.isVisibleToRecruiters());
    }

    @Test
    @DisplayName("Withdrawing clears the intent flag so a later approval cannot silently re-expose")
    void withdrawClearsIntent() {
        CandidateProfile profile = new CandidateProfile(1L);
        profile.submitForReview(java.time.OffsetDateTime.now(FIXED_CLOCK));
        profile.approve(java.time.OffsetDateTime.now(FIXED_CLOCK));
        profile.withdrawFromReview(java.time.OffsetDateTime.now(FIXED_CLOCK));

        assertFalse(profile.isPublicProfile());
        assertFalse(profile.isVisibleToRecruiters());
    }
}
