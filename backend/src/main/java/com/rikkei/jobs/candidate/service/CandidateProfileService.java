package com.rikkei.jobs.candidate.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.candidate.dto.CandidateProfileResponse;
import com.rikkei.jobs.candidate.dto.UpdateProfileRequest;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.exception.ExternalResourceNotFoundException;
import com.rikkei.jobs.common.exception.ExternalUnavailableException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Owns the HS-02 candidate profile: first READ bootstraps the LMS-owned fields from the mock LMS,
 * and updates can never change those read-only fields.
 *
 * <p>The LMS call runs outside the write transaction so a slow upstream never holds a database
 * connection.
 */
@Service
public class CandidateProfileService {

    private static final Logger log = LoggerFactory.getLogger(CandidateProfileService.class);

    private final CandidateProfileRepository profileRepository;
    private final IdentityPublicService identityPublicService;
    private final ExternalApiClient externalApiClient;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public CandidateProfileService(
            CandidateProfileRepository profileRepository,
            IdentityPublicService identityPublicService,
            ExternalApiClient externalApiClient,
            ObjectMapper objectMapper,
            Clock clock) {
        this.profileRepository = profileRepository;
        this.identityPublicService = identityPublicService;
        this.externalApiClient = externalApiClient;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    /**
     * Returns the profile of {@code userId}, creating it from the LMS record on first access.
     *
     * <p>When the LMS is unreachable a minimal local profile is still created so the candidate can
     * keep using the screen; the LMS-owned fields stay empty and are fetched again on a later read
     * while program, class or course is still missing.
     *
     * <p>Intentionally NOT transactional: the external LMS lookup happens before any database
     * write, so no connection is held while waiting on the upstream service.
     */
    public CandidateProfileResponse getOrBootstrap(Long userId) {
        Optional<CandidateProfile> existing = profileRepository.findById(userId);
        if (existing.isPresent()) {
            CandidateProfile profile = existing.get();
            if (!isMissingLmsData(profile)) {
                return toResponse(profile);
            }
            // The row exists but was created without LMS data (PUT before the first GET, an
            // unreachable LMS at bootstrap, or an older seed): try the LMS again.
            Optional<LmsStudent> student = fetchLmsStudent(userId);
            if (student.isEmpty()) {
                return toResponse(profile);
            }
            profileRepository.fillMissingLmsData(
                    userId,
                    student.get().fullName(),
                    student.get().email(),
                    student.get().program(),
                    student.get().classCode(),
                    student.get().courseName());
            return toResponse(profileRepository.findById(userId).orElse(profile));
        }

        LmsStudent student = fetchLmsStudent(userId).orElse(null);
        CandidateProfile profile = new CandidateProfile(userId);
        if (student != null) {
            profile.applyLmsData(
                    student.fullName(),
                    student.email(),
                    student.program(),
                    student.classCode(),
                    student.courseName());
        }
        profileRepository.save(profile);
        return toResponse(profile);
    }

    /** Applies editable fields only; LMS-owned program/class/course are never touched. */
    @Transactional(rollbackFor = Exception.class)
    public CandidateProfileResponse update(Long userId, UpdateProfileRequest request) {
        if (request.publicProfile()) {
            // Publication consent is owned by HS-05; failing loudly beats silently dropping the
            // flag and leaving the caller to believe the profile became public.
            throw new ValidationException(
                    "Trạng thái công khai hồ sơ chỉ thay đổi qua thao tác công khai/ngừng công khai"
                            + " (HS-05)");
        }
        CandidateProfile profile =
                profileRepository
                        .findById(userId)
                        .orElseGet(() -> profileRepository.save(new CandidateProfile(userId)));

        profile.updateEditableFields(
                request.fullName() == null ? null : request.fullName().trim(),
                request.dob(),
                request.gender(),
                trimToNull(request.phone()),
                trimToNull(request.email()),
                trimToNull(request.address()),
                trimToNull(request.avatarUrl()),
                trimToNull(request.headline()),
                trimToNull(request.summary()),
                OffsetDateTime.now(clock));
        profileRepository.save(profile);
        return toResponse(profile);
    }

    /**
     * Recruiter visibility (HS-05): the candidate opted in AND a reviewer approved the profile.
     * Shares the rule with {@link CandidatePublicService#isProfilePublic(Long)}.
     */
    @Transactional(readOnly = true)
    public boolean isProfilePublic(Long userId) {
        return profileRepository.existsByUserIdAndPublicProfileTrueAndVisibility(
                userId, com.rikkei.jobs.candidate.model.ProfileVisibility.PUBLIC);
    }

    private static boolean isMissingLmsData(CandidateProfile profile) {
        return profile.getProgram() == null
                || profile.getClassCode() == null
                || profile.getCourseName() == null;
    }

    private Optional<LmsStudent> fetchLmsStudent(Long userId) {
        Optional<String> lmsUserId = identityPublicService.findLmsUserIdByUserId(userId);
        if (lmsUserId.isEmpty()) {
            return Optional.empty();
        }
        try {
            String body = externalApiClient.getStudentProfile(lmsUserId.get());
            if (body == null || body.isBlank()) {
                return Optional.empty();
            }
            JsonNode root = objectMapper.readTree(body);
            return Optional.of(
                    new LmsStudent(
                            text(root, "fullName"),
                            text(root, "email"),
                            text(root, "program"),
                            text(root, "classCode"),
                            text(root, "courseName")));
        } catch (ExternalUnavailableException ex) {
            log.warn(
                    "LMS student lookup unavailable during profile bootstrap for userId={}",
                    userId);
            return Optional.empty();
        } catch (ExternalResourceNotFoundException ex) {
            log.warn("LMS has no student record for userId={}", userId);
            return Optional.empty();
        } catch (JsonProcessingException ex) {
            log.warn("LMS student response was not valid JSON for userId={}", userId);
            return Optional.empty();
        }
    }

    private static String text(JsonNode root, String field) {
        JsonNode node = root.get(field);
        return node == null || node.isNull() || !node.isTextual()
                ? null
                : trimToNull(node.asText());
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static CandidateProfileResponse toResponse(CandidateProfile profile) {
        return new CandidateProfileResponse(
                profile.getUserId(),
                profile.getFullName(),
                profile.getDob(),
                profile.getGender(),
                profile.getPhone(),
                profile.getEmail(),
                profile.getAddress(),
                profile.getAvatarUrl(),
                profile.getHeadline(),
                profile.getSummary(),
                profile.getProgram(),
                profile.getClassCode(),
                profile.getCourseName(),
                profile.isPublicProfile(),
                profile.getUpdatedAt());
    }

    /** Fields owned by the LMS; returned to the UI so it can render them as locked. */
    private record LmsStudent(
            String fullName, String email, String program, String classCode, String courseName) {}
}
