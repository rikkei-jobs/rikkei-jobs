package com.rikkei.jobs.candidate.service.impl;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView;
import com.rikkei.jobs.candidate.dto.CvAiSnapshot;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.Certificate;
import com.rikkei.jobs.candidate.model.Cv;
import com.rikkei.jobs.candidate.model.Education;
import com.rikkei.jobs.candidate.model.PortfolioProject;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.CertificateRepository;
import com.rikkei.jobs.candidate.repository.CvRepository;
import com.rikkei.jobs.candidate.repository.EducationRepository;
import com.rikkei.jobs.candidate.repository.PortfolioProjectRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import com.rikkei.jobs.candidate.service.CandidateCvAiService;
import com.rikkei.jobs.candidate.service.CandidateInternshipProvider;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * AI-02 seam implementation. Snapshot reads and accepted-text writes stay inside the candidate
 * module so the ai module never touches candidate-owned tables (Rule 14).
 */
@Service
public class CandidateCvAiServiceImpl implements CandidateCvAiService {

    static final int SUMMARY_MAX_LENGTH = 2000;
    static final int PROJECT_DESCRIPTION_MAX_LENGTH = 5000;
    private static final String CV_NOT_FOUND = "Không tìm thấy CV";
    private static final String PROJECT_NOT_FOUND = "Không tìm thấy dự án";
    private static final String PROFILE_NOT_FOUND = "Không tìm thấy hồ sơ ứng viên";
    private static final String SECTION_SUMMARY = "SUMMARY";
    private static final String SECTION_PROJECT = "PROJECT";

    private final CvRepository cvRepository;
    private final CandidateProfileRepository profileRepository;
    private final SkillScoreRepository skillScoreRepository;
    private final SkillCatalogService skillCatalogService;
    private final PortfolioProjectRepository portfolioProjectRepository;
    private final EducationRepository educationRepository;
    private final CertificateRepository certificateRepository;
    private final CandidateInternshipProvider internshipProvider;
    private final Clock clock;

    public CandidateCvAiServiceImpl(
            CvRepository cvRepository,
            CandidateProfileRepository profileRepository,
            SkillScoreRepository skillScoreRepository,
            SkillCatalogService skillCatalogService,
            PortfolioProjectRepository portfolioProjectRepository,
            EducationRepository educationRepository,
            CertificateRepository certificateRepository,
            CandidateInternshipProvider internshipProvider,
            Clock clock) {
        this.cvRepository = cvRepository;
        this.profileRepository = profileRepository;
        this.skillScoreRepository = skillScoreRepository;
        this.skillCatalogService = skillCatalogService;
        this.portfolioProjectRepository = portfolioProjectRepository;
        this.educationRepository = educationRepository;
        this.certificateRepository = certificateRepository;
        this.internshipProvider = internshipProvider;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public CvAiSnapshot buildSnapshot(Long userId, Long cvId, String section, Long projectId) {
        Cv cv = requireOwnedCv(userId, cvId);
        String normalized = normalizeSection(section);
        CandidateProfile profile = profileRepository.findById(userId).orElse(null);
        PortfolioProject project = null;
        if (SECTION_PROJECT.equals(normalized)) {
            if (projectId == null) {
                throw new ValidationException("Cần chọn dự án để AI viết mô tả");
            }
            project = requireProject(userId, projectId);
        } else if (projectId != null) {
            throw new ValidationException("Mục Giới thiệu không gắn với dự án");
        }
        String currentText =
                SECTION_PROJECT.equals(normalized)
                        ? project.getDescription()
                        : profile == null ? null : summaryOrHeadline(profile);

        return new CvAiSnapshot(
                cv.getId(),
                normalized,
                project == null ? null : project.getId(),
                currentText,
                profile == null ? null : profile.getHeadline(),
                cv.getTargetPosition(),
                skillFacts(userId),
                educationFacts(userId),
                certificateFacts(userId),
                internshipFacts(userId),
                project == null ? null : toProjectFact(project));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void applyText(Long userId, Long cvId, String section, Long projectId, String text) {
        requireOwnedCv(userId, cvId);
        String normalized = normalizeSection(section);
        String trimmed = text == null ? "" : text.trim();
        if (trimmed.isEmpty()) {
            throw new ValidationException("Nội dung AI đề xuất không được để trống");
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        if (SECTION_SUMMARY.equals(normalized)) {
            if (projectId != null) {
                throw new ValidationException("Mục Giới thiệu không gắn với dự án");
            }
            if (trimmed.length() > SUMMARY_MAX_LENGTH) {
                throw new ValidationException("Giới thiệu tối đa " + SUMMARY_MAX_LENGTH + " ký tự");
            }
            CandidateProfile profile =
                    profileRepository
                            .findById(userId)
                            .orElseThrow(() -> new ResourceNotFoundException(PROFILE_NOT_FOUND));
            profile.updateEditableFields(
                    profile.getFullName(),
                    profile.getDob(),
                    profile.getGender(),
                    profile.getPhone(),
                    profile.getEmail(),
                    profile.getAddress(),
                    profile.getAvatarUrl(),
                    profile.getHeadline(),
                    trimmed,
                    now);
            profileRepository.save(profile);
            return;
        }
        if (projectId == null) {
            throw new ValidationException("Cần chọn dự án để AI viết mô tả");
        }
        if (trimmed.length() > PROJECT_DESCRIPTION_MAX_LENGTH) {
            throw new ValidationException(
                    "Mô tả dự án tối đa " + PROJECT_DESCRIPTION_MAX_LENGTH + " ký tự");
        }
        PortfolioProject project = requireProject(userId, projectId);
        // IOC projects accept description edits only; every other column is kept as-is.
        project.updateDetails(
                project.getName(),
                project.getRole(),
                trimmed,
                project.getTechStack(),
                project.getRepoUrl(),
                project.getDemoUrl(),
                project.getStartDate(),
                project.getEndDate(),
                project.isVisible(),
                now);
        portfolioProjectRepository.save(project);
    }

    @Override
    @Transactional(readOnly = true)
    public void assertCvOwned(Long userId, Long cvId) {
        requireOwnedCv(userId, cvId);
    }

    private Cv requireOwnedCv(Long userId, Long cvId) {
        if (cvId == null) {
            throw new ResourceNotFoundException(CV_NOT_FOUND);
        }
        return cvRepository
                .findById(cvId)
                .filter(cv -> cv.getUserId().equals(userId))
                .orElseThrow(() -> new ResourceNotFoundException(CV_NOT_FOUND));
    }

    private PortfolioProject requireProject(Long userId, Long projectId) {
        if (projectId == null) {
            throw new ResourceNotFoundException(PROJECT_NOT_FOUND);
        }
        return portfolioProjectRepository
                .findByIdAndUserId(projectId, userId)
                .orElseThrow(() -> new ResourceNotFoundException(PROJECT_NOT_FOUND));
    }

    private static String normalizeSection(String section) {
        if (section == null) {
            throw new ValidationException("Mục CV không được để trống");
        }
        String normalized = section.trim().toUpperCase(Locale.ROOT);
        if (!SECTION_SUMMARY.equals(normalized) && !SECTION_PROJECT.equals(normalized)) {
            throw new ValidationException("AI chỉ viết được mục Giới thiệu hoặc mô tả dự án");
        }
        return normalized;
    }

    private static String summaryOrHeadline(CandidateProfile profile) {
        String summary = profile.getSummary();
        return summary == null || summary.isBlank() ? profile.getHeadline() : summary;
    }

    private List<CvAiSnapshot.Skill> skillFacts(Long userId) {
        List<SkillScore> scores = skillScoreRepository.findByUserId(userId);
        if (scores.isEmpty()) {
            return List.of();
        }
        Map<Integer, SkillDto> catalogue =
                skillCatalogService.findByIds(scores.stream().map(SkillScore::getSkillId).toList());
        List<CvAiSnapshot.Skill> facts = new ArrayList<>();
        for (SkillScore score : scores) {
            SkillDto skill = catalogue.get(score.getSkillId());
            if (skill == null) {
                continue;
            }
            BigDecimal verified = score.getVerifiedScore();
            BigDecimal display = verified != null ? verified : score.getSelfScore();
            Integer value = display == null ? null : display.intValue();
            facts.add(
                    new CvAiSnapshot.Skill(
                            skill.code(),
                            skill.name(),
                            value,
                            score.getLevel() == null ? null : score.getLevel().name(),
                            verified != null));
        }
        return facts;
    }

    private List<String> educationFacts(Long userId) {
        return educationRepository.findByUserIdOrderByFromDateDescIdDesc(userId).stream()
                .map(CandidateCvAiServiceImpl::educationFact)
                .filter(fact -> !fact.isBlank())
                .toList();
    }

    private static String educationFact(Education education) {
        if (education.getMajor() == null || education.getMajor().isBlank()) {
            return education.getSchool() == null ? "" : education.getSchool();
        }
        return education.getSchool() == null
                ? education.getMajor()
                : education.getSchool() + " - " + education.getMajor();
    }

    private List<String> certificateFacts(Long userId) {
        return certificateRepository.findByUserIdOrderByIssuedAtDescIdDesc(userId).stream()
                .map(CandidateCvAiServiceImpl::certificateFact)
                .filter(fact -> !fact.isBlank())
                .toList();
    }

    private static String certificateFact(Certificate certificate) {
        if (certificate.getIssuer() == null || certificate.getIssuer().isBlank()) {
            return certificate.getName() == null ? "" : certificate.getName();
        }
        return certificate.getName() == null
                ? certificate.getIssuer()
                : certificate.getName() + " - " + certificate.getIssuer();
    }

    private List<String> internshipFacts(Long userId) {
        return internshipProvider.findInternships(userId).stream()
                .map(CandidateCvAiServiceImpl::internshipFact)
                .filter(fact -> !fact.isBlank())
                .toList();
    }

    private static String internshipFact(CandidateInternshipView internship) {
        String batchName =
                internship.batchName() == null ? internship.batchId() : internship.batchName();
        if (internship.topicName() == null || internship.topicName().isBlank()) {
            return batchName == null ? "" : batchName;
        }
        return batchName == null
                ? internship.topicName()
                : batchName + " - " + internship.topicName();
    }

    private static CvAiSnapshot.Project toProjectFact(PortfolioProject project) {
        return new CvAiSnapshot.Project(
                project.getId(),
                project.getName(),
                project.getRole(),
                project.getTechStack(),
                project.getDescription(),
                project.getRepoUrl(),
                project.getDemoUrl(),
                project.isIoc());
    }
}
