package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView;
import com.rikkei.jobs.candidate.dto.PublicProfileResponse;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.SkillLevel;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.CvRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Public page behind the QR code printed on a CV (HS-04). The token is unguessable, but the page
 * only exposes verified data (verified skill scores and synced IOC internships) and only while the
 * candidate profile is public; otherwise it returns the "not public" state.
 */
@Service
public class PublicProfileService {

    private static final DateTimeFormatter MONTH_YEAR = DateTimeFormatter.ofPattern("MM/yyyy");
    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy hồ sơ công khai";

    private final CvRepository cvRepository;
    private final CandidateProfileRepository profileRepository;
    private final SkillScoreRepository skillScoreRepository;
    private final SkillCatalogService skillCatalogService;
    private final CandidateInternshipProvider internshipProvider;

    public PublicProfileService(
            CvRepository cvRepository,
            CandidateProfileRepository profileRepository,
            SkillScoreRepository skillScoreRepository,
            SkillCatalogService skillCatalogService,
            CandidateInternshipProvider internshipProvider) {
        this.cvRepository = cvRepository;
        this.profileRepository = profileRepository;
        this.skillScoreRepository = skillScoreRepository;
        this.skillCatalogService = skillCatalogService;
        this.internshipProvider = internshipProvider;
    }

    @Transactional(readOnly = true)
    public PublicProfileResponse byToken(String publicToken) {
        if (publicToken == null || publicToken.isBlank() || publicToken.length() > 64) {
            throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
        }
        Long userId =
                cvRepository
                        .findUserIdByPublicToken(publicToken)
                        .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND_MESSAGE));

        CandidateProfile profile = profileRepository.findById(userId).orElse(null);
        if (profile == null || !profile.isVisibleToRecruiters()) {
            return new PublicProfileResponse(false, null, null, null, List.of(), List.of());
        }

        List<SkillScore> scores =
                skillScoreRepository.findByUserId(userId).stream()
                        .filter(score -> score.getVerifiedScore() != null)
                        .toList();
        Map<Integer, SkillDto> catalog =
                skillCatalogService.findByIds(scores.stream().map(SkillScore::getSkillId).toList());
        List<PublicProfileResponse.VerifiedSkillItem> skills =
                scores.stream()
                        .filter(score -> catalog.containsKey(score.getSkillId()))
                        .sorted(
                                Comparator.comparing(
                                                (SkillScore score) ->
                                                        catalog.get(score.getSkillId()).group())
                                        .thenComparing(
                                                SkillScore::getVerifiedScore,
                                                Comparator.reverseOrder())
                                        .thenComparing(
                                                score -> catalog.get(score.getSkillId()).code()))
                        .map(score -> toSkill(score, catalog.get(score.getSkillId())))
                        .toList();

        List<CandidateInternshipView> internships = internshipProvider.findInternships(userId);
        List<PublicProfileResponse.InternshipItem> internshipItems =
                internships.stream().map(PublicProfileService::toInternshipItem).toList();

        return new PublicProfileResponse(
                true,
                profile.getFullName(),
                profile.getHeadline(),
                profile.getSummary(),
                skills,
                internshipItems);
    }

    private static PublicProfileResponse.InternshipItem toInternshipItem(
            CandidateInternshipView internship) {
        List<PublicProfileResponse.WeeklyAcceptedTaskView> weekly =
                internship.weeklyAcceptedTasks().stream()
                        .map(
                                item ->
                                        new PublicProfileResponse.WeeklyAcceptedTaskView(
                                                item.weekStart(),
                                                item.weekLabel(),
                                                item.acceptedCount()))
                        .toList();
        List<PublicProfileResponse.AcceptedTaskView> tasks =
                internship.tasks().stream()
                        .map(
                                task ->
                                        new PublicProfileResponse.AcceptedTaskView(
                                                task.id(),
                                                task.title(),
                                                task.acceptedScore(),
                                                task.acceptedAt()))
                        .toList();
        List<PublicProfileResponse.MentorCommentView> comments =
                internship.mentorComments().stream()
                        .map(
                                comment ->
                                        new PublicProfileResponse.MentorCommentView(
                                                comment.evaluationId(),
                                                comment.mentorId(),
                                                sanitizeDisplayName(
                                                        comment.mentorName(), "Mentor IOC"),
                                                comment.batchId(),
                                                comment.overallComment(),
                                                comment.submittedAt()))
                        .toList();
        return new PublicProfileResponse.InternshipItem(
                internship.id(),
                internship.batchId(),
                internship.batchName() == null ? internship.batchId() : internship.batchName(),
                internship.topicName(),
                internship.groupName(),
                period(internship.startDate(), internship.endDate()),
                sanitizeDisplayName(internship.mentorDisplay(), "Mentor IOC"),
                internship.finalScore(),
                internship.averageAcceptedScore(),
                internship.acceptedTaskCount(),
                internship.inProgress(),
                weekly,
                tasks,
                comments);
    }

    private static String sanitizeDisplayName(String candidate, String fallback) {
        if (candidate == null || candidate.isBlank() || candidate.contains("@")) {
            return fallback;
        }
        return candidate.trim();
    }

    private static PublicProfileResponse.VerifiedSkillItem toSkill(
            SkillScore score, SkillDto skill) {
        BigDecimal verified = score.getVerifiedScore();
        SkillLevel level =
                score.getLevel() == null ? SkillLevel.fromScore(verified) : score.getLevel();
        return new PublicProfileResponse.VerifiedSkillItem(
                skill.code(), skill.name(), verified.intValue(), level.name());
    }

    private static String period(LocalDate from, LocalDate to) {
        if (from == null && to == null) {
            return null;
        }
        String left = from == null ? "" : MONTH_YEAR.format(from);
        String right = to == null ? "Hiện tại" : MONTH_YEAR.format(to);
        return left.isBlank() ? right : left + " – " + right;
    }
}
