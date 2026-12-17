package com.rikkei.jobs.company.mapper;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.company.dto.CompanyJobItemDto;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.dto.JobSkillDetailDto;
import com.rikkei.jobs.company.dto.JobSkillRequirementDto;
import com.rikkei.jobs.company.model.Job;
import com.rikkei.jobs.company.model.JobSkill;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Hand-written mapper for Job / JobSkill entities and DN-02 DTOs. */
@Component
public class JobMapper {

    private static final String APPROVED = "APPROVED";
    private static final String EXPIRED = "EXPIRED";

    public JobDetailDto toJobDetailDto(
            Job job,
            List<JobSkill> jobSkills,
            Map<String, SkillDto> catalogue,
            OffsetDateTime now,
            boolean includeInternalFields) {
        EffectiveStatusView statusView = resolveEffectiveStatus(job, now);
        List<JobSkill> sortedSkills = sortSkills(jobSkills);
        return new JobDetailDto(
                job.getId(),
                job.getTitle(),
                job.getCompanyName(),
                job.getLocation(),
                job.getSalaryRange(),
                job.getDeadline(),
                job.getDescription(),
                toSkillRequirements(sortedSkills, catalogue),
                job.getCompanyId(),
                job.getPosition(),
                job.getLevel(),
                job.getType(),
                job.getPreferredBatch(),
                job.getDurationWeeks(),
                job.getQuantity() != null ? job.getQuantity() : 1,
                job.getCity(),
                job.getAddress(),
                job.getWorkMode(),
                job.getSalaryMin(),
                job.getSalaryMax(),
                job.getRequirements(),
                job.getBenefits(),
                job.getStatus(),
                statusView.effectiveStatus(),
                statusView.expired(),
                includeInternalFields ? job.getCreatedBy() : null,
                includeInternalFields ? job.getRejectionReason() : null,
                job.getCreatedAt(),
                job.getUpdatedAt(),
                toSkillDetails(sortedSkills, catalogue));
    }

    public CompanyJobItemDto toCompanyJobItemDto(
            Job job,
            List<JobSkill> jobSkills,
            Map<String, SkillDto> catalogue,
            OffsetDateTime now) {
        EffectiveStatusView statusView = resolveEffectiveStatus(job, now);
        List<JobSkill> sortedSkills = sortSkills(jobSkills);
        return new CompanyJobItemDto(
                job.getId(),
                job.getTitle(),
                job.getCompanyId(),
                job.getCompanyName(),
                job.getPosition(),
                job.getLevel(),
                job.getType(),
                job.getPreferredBatch(),
                job.getDurationWeeks(),
                job.getQuantity() != null ? job.getQuantity() : 1,
                job.getCity(),
                job.getAddress(),
                job.getLocation(),
                job.getWorkMode(),
                job.getSalaryMin(),
                job.getSalaryMax(),
                job.getSalaryRange(),
                job.getDeadline(),
                job.getStatus(),
                statusView.effectiveStatus(),
                statusView.expired(),
                job.getRejectionReason(),
                job.getCreatedAt(),
                job.getUpdatedAt(),
                toSkillDetails(sortedSkills, catalogue));
    }

    public List<JobSkillRequirementDto> toSkillRequirements(
            List<JobSkill> jobSkills, Map<String, SkillDto> catalogue) {
        if (jobSkills == null || jobSkills.isEmpty()) {
            return List.of();
        }
        return jobSkills.stream()
                .map(
                        jobSkill -> {
                            SkillDto skill = catalogue.get(jobSkill.getSkillCode());
                            String skillName =
                                    skill != null ? skill.name() : jobSkill.getSkillCode();
                            return new JobSkillRequirementDto(
                                    jobSkill.getSkillCode(),
                                    skillName,
                                    jobSkill.getRequiredLevel(),
                                    Boolean.TRUE.equals(jobSkill.getMandatory()));
                        })
                .toList();
    }

    public List<JobSkillDetailDto> toSkillDetails(
            List<JobSkill> jobSkills, Map<String, SkillDto> catalogue) {
        if (jobSkills == null || jobSkills.isEmpty()) {
            return List.of();
        }
        return jobSkills.stream()
                .map(
                        jobSkill -> {
                            SkillDto skill = catalogue.get(jobSkill.getSkillCode());
                            Integer resolvedSkillId =
                                    jobSkill.getSkillId() != null
                                            ? jobSkill.getSkillId()
                                            : (skill != null ? skill.id() : null);
                            String skillName =
                                    skill != null ? skill.name() : jobSkill.getSkillCode();
                            boolean required = Boolean.TRUE.equals(jobSkill.getMandatory());
                            return new JobSkillDetailDto(
                                    jobSkill.getId(),
                                    resolvedSkillId,
                                    jobSkill.getSkillCode(),
                                    skillName,
                                    required,
                                    required,
                                    jobSkill.getRequiredLevel(),
                                    jobSkill.getRequiredLevel());
                        })
                .toList();
    }

    private static List<JobSkill> sortSkills(List<JobSkill> jobSkills) {
        if (jobSkills == null || jobSkills.isEmpty()) {
            return List.of();
        }
        return jobSkills.stream()
                .sorted(
                        Comparator.comparing(
                                        JobSkill::getId,
                                        Comparator.nullsLast(Comparator.naturalOrder()))
                                .thenComparing(
                                        JobSkill::getSkillCode,
                                        Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    private static EffectiveStatusView resolveEffectiveStatus(Job job, OffsetDateTime now) {
        String rawStatus = job.getStatus();
        boolean deadlinePassed = job.getDeadline() != null && !job.getDeadline().isAfter(now);
        boolean expired =
                EXPIRED.equalsIgnoreCase(rawStatus)
                        || (APPROVED.equalsIgnoreCase(rawStatus) && deadlinePassed);
        String effectiveStatus = expired ? EXPIRED : rawStatus;
        return new EffectiveStatusView(effectiveStatus, expired);
    }

    private record EffectiveStatusView(String effectiveStatus, boolean expired) {}
}
