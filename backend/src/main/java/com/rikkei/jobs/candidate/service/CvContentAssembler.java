package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.CandidateInternshipView;
import com.rikkei.jobs.candidate.dto.CvContentResponse;
import com.rikkei.jobs.candidate.model.CandidateProfile;
import com.rikkei.jobs.candidate.model.Certificate;
import com.rikkei.jobs.candidate.model.Cv;
import com.rikkei.jobs.candidate.model.CvSection;
import com.rikkei.jobs.candidate.model.CvSectionType;
import com.rikkei.jobs.candidate.model.Education;
import com.rikkei.jobs.candidate.model.PortfolioProject;
import com.rikkei.jobs.candidate.model.SkillScore;
import com.rikkei.jobs.candidate.repository.CandidateProfileRepository;
import com.rikkei.jobs.candidate.repository.CertificateRepository;
import com.rikkei.jobs.candidate.repository.EducationRepository;
import com.rikkei.jobs.candidate.repository.PortfolioProjectRepository;
import com.rikkei.jobs.candidate.repository.SkillScoreRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Resolves the content of a CV from the live profile tables (HS-04). The CV row only stores the
 * selection, so every preview/export re-reads the profile: editing the profile is reflected on the
 * next PDF download without any duplicated data.
 */
@Component
public class CvContentAssembler {

    private static final DateTimeFormatter MONTH_YEAR = DateTimeFormatter.ofPattern("MM/yyyy");
    private static final DateTimeFormatter DAY_MONTH_YEAR =
            DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final CandidateProfileRepository profileRepository;
    private final SkillScoreRepository skillScoreRepository;
    private final SkillCatalogService skillCatalogService;
    private final EducationRepository educationRepository;
    private final CertificateRepository certificateRepository;
    private final PortfolioProjectRepository portfolioProjectRepository;
    private final CandidateInternshipProvider internshipProvider;

    public CvContentAssembler(
            CandidateProfileRepository profileRepository,
            SkillScoreRepository skillScoreRepository,
            SkillCatalogService skillCatalogService,
            EducationRepository educationRepository,
            CertificateRepository certificateRepository,
            PortfolioProjectRepository portfolioProjectRepository,
            CandidateInternshipProvider internshipProvider) {
        this.profileRepository = profileRepository;
        this.skillScoreRepository = skillScoreRepository;
        this.skillCatalogService = skillCatalogService;
        this.educationRepository = educationRepository;
        this.certificateRepository = certificateRepository;
        this.portfolioProjectRepository = portfolioProjectRepository;
        this.internshipProvider = internshipProvider;
    }

    @Transactional(readOnly = true)
    public CvContentResponse assemble(Cv cv, String publicPath) {
        Long userId = cv.getUserId();
        CandidateProfile profile = profileRepository.findById(userId).orElse(null);

        List<CvSection> ordered =
                cv.getSections().stream()
                        .sorted(
                                Comparator.comparingInt(CvSection::getSortOrder)
                                        .thenComparing(section -> section.getSection().ordinal()))
                        .toList();

        List<CvContentResponse.Section> sections =
                ordered.stream()
                        .filter(CvSection::isIncluded)
                        .map(section -> toSection(userId, profile, section))
                        .filter(section -> !section.items().isEmpty())
                        .toList();

        return new CvContentResponse(
                cv.getId(),
                cv.getName(),
                cv.getTargetPosition(),
                cv.getTemplate(),
                publicPath,
                profile == null ? null : profile.getFullName(),
                profile == null ? null : profile.getEmail(),
                profile == null ? null : profile.getPhone(),
                profile == null ? null : profile.getAddress(),
                profile == null ? null : profile.getHeadline(),
                profile == null ? null : profile.getSummary(),
                sections);
    }

    /**
     * Full item catalogue of the candidate profile, ignoring the CV selection. The builder uses it
     * for the pick-list on the left so items can be re-added after being deselected.
     */
    @Transactional(readOnly = true)
    public CvContentResponse assembleCatalog(Cv cv) {
        Long userId = cv.getUserId();
        CandidateProfile profile = profileRepository.findById(userId).orElse(null);
        List<CvContentResponse.Section> sections =
                Arrays.stream(CvSectionType.values())
                        .map(type -> buildSection(userId, profile, type, null))
                        .filter(section -> !section.items().isEmpty())
                        .toList();
        return new CvContentResponse(
                cv.getId(),
                cv.getName(),
                cv.getTargetPosition(),
                cv.getTemplate(),
                "/p/" + cv.getPublicToken(),
                profile == null ? null : profile.getFullName(),
                profile == null ? null : profile.getEmail(),
                profile == null ? null : profile.getPhone(),
                profile == null ? null : profile.getAddress(),
                profile == null ? null : profile.getHeadline(),
                profile == null ? null : profile.getSummary(),
                sections);
    }

    private CvContentResponse.Section toSection(
            Long userId, CandidateProfile profile, CvSection section) {
        CvSectionType type = section.getSection();
        Set<Long> selected =
                section.getItemIds() == null || section.getItemIds().isEmpty()
                        ? null
                        : new HashSet<>(section.getItemIds());
        return buildSection(userId, profile, type, selected);
    }

    private CvContentResponse.Section buildSection(
            Long userId, CandidateProfile profile, CvSectionType type, Set<Long> selected) {
        return switch (type) {
            case SUMMARY -> summarySection(profile, type);
            case SKILLS -> skillsSection(userId, type, selected);
            case EDUCATION -> educationSection(userId, type, selected);
            case PROJECTS -> projectsSection(userId, type, selected);
            case CERTIFICATES -> certificatesSection(userId, type, selected);
            case INTERNSHIP -> internshipSection(userId, type);
        };
    }

    private CvContentResponse.Section summarySection(CandidateProfile profile, CvSectionType type) {
        if (profile == null) {
            return new CvContentResponse.Section(type.name(), type.getLabel(), List.of());
        }
        String description =
                profile.getSummary() == null || profile.getSummary().isBlank()
                        ? profile.getHeadline()
                        : profile.getSummary();
        if (description == null || description.isBlank()) {
            return new CvContentResponse.Section(type.name(), type.getLabel(), List.of());
        }
        CvContentResponse.Item item =
                new CvContentResponse.Item(
                        null,
                        profile.getFullName(),
                        profile.getHeadline(),
                        null,
                        description,
                        null,
                        null,
                        null,
                        true,
                        List.of());
        return new CvContentResponse.Section(type.name(), type.getLabel(), List.of(item));
    }

    private CvContentResponse.Section skillsSection(
            Long userId, CvSectionType type, Set<Long> selected) {
        List<SkillScore> scores = skillScoreRepository.findByUserId(userId);
        Map<Integer, SkillDto> skills =
                skillCatalogService.findByIds(scores.stream().map(SkillScore::getSkillId).toList());
        List<CvContentResponse.Item> items =
                scores.stream()
                        .filter(score -> skills.containsKey(score.getSkillId()))
                        .filter(
                                score ->
                                        selected == null
                                                || selected.contains((long) score.getSkillId()))
                        .sorted(
                                Comparator.comparing(
                                                (SkillScore score) ->
                                                        skills.get(score.getSkillId()).group())
                                        .thenComparing(
                                                SkillScore::getVerifiedScore,
                                                Comparator.nullsLast(Comparator.reverseOrder()))
                                        .thenComparing(
                                                score -> skills.get(score.getSkillId()).code()))
                        .map(score -> toSkillItem(score, skills.get(score.getSkillId())))
                        .toList();
        return new CvContentResponse.Section(type.name(), type.getLabel(), items);
    }

    private static CvContentResponse.Item toSkillItem(SkillScore score, SkillDto skill) {
        BigDecimal verified = score.getVerifiedScore();
        BigDecimal self = score.getSelfScore();
        // Verified skills show the verified score; skills that only carry a self declaration are
        // explicitly labelled "Tự khai" so a CV never passes them off as verified.
        boolean isVerified = verified != null;
        BigDecimal displayScore = isVerified ? verified : self;
        List<String> details = new ArrayList<>();
        if (isVerified) {
            details.add("Đã xác thực từ LMS, bài thi và kết quả thực tập");
        } else if (self != null) {
            details.add("Tự khai");
        }
        return new CvContentResponse.Item(
                (long) score.getSkillId(),
                skill.name(),
                skill.code(),
                null,
                null,
                null,
                score.getLevel() == null ? null : score.getLevel().name(),
                displayScore,
                isVerified,
                details);
    }

    private CvContentResponse.Section educationSection(
            Long userId, CvSectionType type, Set<Long> selected) {
        List<CvContentResponse.Item> items =
                educationRepository.findByUserIdOrderByFromDateDescIdDesc(userId).stream()
                        .filter(
                                education ->
                                        selected == null || selected.contains(education.getId()))
                        .map(CvContentAssembler::toEducationItem)
                        .toList();
        return new CvContentResponse.Section(type.name(), type.getLabel(), items);
    }

    private static CvContentResponse.Item toEducationItem(Education education) {
        List<String> details = new ArrayList<>();
        if (education.getGpa() != null) {
            details.add("GPA " + education.getGpa().stripTrailingZeros().toPlainString());
        }
        if (education.getNote() != null && !education.getNote().isBlank()) {
            details.add(education.getNote());
        }
        return new CvContentResponse.Item(
                education.getId(),
                education.getSchool(),
                education.getMajor(),
                period(education.getFromDate(), education.getToDate(), MONTH_YEAR),
                null,
                null,
                null,
                null,
                true,
                details);
    }

    private CvContentResponse.Section projectsSection(
            Long userId, CvSectionType type, Set<Long> selected) {
        List<CvContentResponse.Item> items =
                portfolioProjectRepository
                        .findByUserIdAndVisibleTrueOrderBySortOrderAscIdAsc(userId)
                        .stream()
                        .filter(project -> selected == null || selected.contains(project.getId()))
                        .map(CvContentAssembler::toProjectItem)
                        .toList();
        return new CvContentResponse.Section(type.name(), type.getLabel(), items);
    }

    private static CvContentResponse.Item toProjectItem(PortfolioProject project) {
        boolean verified = project.isIoc();
        List<String> details = new ArrayList<>();
        if (project.getRepoUrl() != null && !project.getRepoUrl().isBlank()) {
            details.add("Repository: " + project.getRepoUrl());
        }
        if (project.getDemoUrl() != null && !project.getDemoUrl().isBlank()) {
            details.add("Demo: " + project.getDemoUrl());
        }
        if (verified) {
            details.add("Dự án thực tập IOC – đã xác thực");
        }
        return new CvContentResponse.Item(
                project.getId(),
                project.getName(),
                project.getRole(),
                period(project.getStartDate(), project.getEndDate(), MONTH_YEAR),
                project.getDescription(),
                project.getTechStack(),
                null,
                null,
                verified,
                details);
    }

    private CvContentResponse.Section certificatesSection(
            Long userId, CvSectionType type, Set<Long> selected) {
        List<CvContentResponse.Item> items =
                certificateRepository.findByUserIdOrderByIssuedAtDescIdDesc(userId).stream()
                        .filter(
                                certificate ->
                                        selected == null || selected.contains(certificate.getId()))
                        .map(CvContentAssembler::toCertificateItem)
                        .toList();
        return new CvContentResponse.Section(type.name(), type.getLabel(), items);
    }

    private static CvContentResponse.Item toCertificateItem(Certificate certificate) {
        List<String> details = new ArrayList<>();
        if (certificate.getIssuedAt() != null) {
            details.add("Cấp ngày " + DAY_MONTH_YEAR.format(certificate.getIssuedAt()));
        }
        if (certificate.getExpiresAt() != null) {
            details.add("Hết hạn " + DAY_MONTH_YEAR.format(certificate.getExpiresAt()));
        }
        return new CvContentResponse.Item(
                certificate.getId(),
                certificate.getName(),
                certificate.getIssuer(),
                certificate.getIssuedAt() == null
                        ? null
                        : MONTH_YEAR.format(certificate.getIssuedAt()),
                null,
                null,
                null,
                null,
                true,
                details);
    }

    private CvContentResponse.Section internshipSection(Long userId, CvSectionType type) {
        List<CvContentResponse.Item> items =
                internshipProvider.findInternships(userId).stream()
                        .map(CvContentAssembler::toInternshipItem)
                        .toList();
        return new CvContentResponse.Section(type.name(), type.getLabel(), items);
    }

    private static CvContentResponse.Item toInternshipItem(CandidateInternshipView internship) {
        List<String> details = new ArrayList<>();
        if (internship.groupName() != null && !internship.groupName().isBlank()) {
            details.add(internship.groupName());
        }
        if (internship.batchId() != null && !internship.batchId().isBlank()) {
            details.add("Mã đợt " + internship.batchId());
        }
        return new CvContentResponse.Item(
                null,
                internship.batchName() == null ? internship.batchId() : internship.batchName(),
                internship.topicName(),
                period(internship.startDate(), internship.endDate(), MONTH_YEAR),
                null,
                null,
                null,
                null,
                true,
                details);
    }

    private static String period(LocalDate from, LocalDate to, DateTimeFormatter formatter) {
        if (from == null && to == null) {
            return null;
        }
        String left = from == null ? "?" : formatter.format(from);
        String right = to == null ? "Hiện tại" : formatter.format(to);
        return Objects.equals(from, to) ? left : left + " – " + right;
    }
}
