package com.rikkei.jobs.recruitment.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.company.dto.JobSkillRequirementDto;
import com.rikkei.jobs.company.service.JobQueryService;
import com.rikkei.jobs.recruitment.dto.JobMatchResponse;
import com.rikkei.jobs.recruitment.dto.JobMatchSkillItemDto;
import com.rikkei.jobs.recruitment.model.MatchScore;
import com.rikkei.jobs.recruitment.repository.MatchScoreRepository;
import com.rikkei.jobs.recruitment.service.MatchScoreFormula;
import com.rikkei.jobs.recruitment.service.MatchScoreLockHelper;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional cache reader and lock-serialized writer for {@code match_scores}. Separates
 * read-only cache hits (zero write locks) from advisory-locked recompute/upsert paths.
 */
@Service
public class JobMatchTxService {

    private final MatchScoreRepository matchScoreRepository;
    private final MatchScoreLockHelper matchScoreLockHelper;
    private final JobQueryService jobQueryService;
    private final CandidatePublicService candidatePublicService;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public JobMatchTxService(
            MatchScoreRepository matchScoreRepository,
            MatchScoreLockHelper matchScoreLockHelper,
            JobQueryService jobQueryService,
            CandidatePublicService candidatePublicService,
            ObjectMapper objectMapper,
            Clock clock) {
        this.matchScoreRepository = matchScoreRepository;
        this.matchScoreLockHelper = matchScoreLockHelper;
        this.jobQueryService = jobQueryService;
        this.candidatePublicService = candidatePublicService;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Optional<JobMatchResponse> findFresh(Long jobId, Long userId) {
        return matchScoreRepository
                .findByJobIdAndUserId(jobId, userId)
                .filter(entry -> !entry.isStale())
                .map(this::toResponse);
    }

    @Transactional(rollbackFor = Exception.class)
    public JobMatchResponse computeAndCache(Long jobId, Long userId) {
        matchScoreLockHelper.lockJobAndUser(jobId, userId);

        Optional<MatchScore> existing = matchScoreRepository.findByJobIdAndUserId(jobId, userId);
        if (existing.isPresent() && !existing.get().isStale()) {
            return toResponse(existing.get());
        }

        List<JobSkillRequirementDto> requirements = jobQueryService.getJobRequiredSkills(jobId);
        List<CandidateSkillScoreDto> verifiedScores =
                candidatePublicService.getVerifiedSkillScores(userId);
        MatchScoreFormula.ComputedMatch computed =
                MatchScoreFormula.compute(requirements, verifiedScores);

        OffsetDateTime computedAt = OffsetDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
        String detailJson =
                serializeDetail(
                        new MatchScoreDetail(
                                computed.belowMinimum(), computed.met(), computed.missing()));
        matchScoreRepository.upsertMatchScore(
                jobId, userId, computed.score(), detailJson, computedAt);

        return new JobMatchResponse(
                jobId,
                userId,
                computed.score(),
                computed.belowMinimum(),
                computed.met(),
                computed.missing(),
                computedAt);
    }

    private JobMatchResponse toResponse(MatchScore entry) {
        MatchScoreDetail detail = deserializeDetail(entry.getDetail());
        return new JobMatchResponse(
                entry.getJobId(),
                entry.getUserId(),
                entry.getScore(),
                detail.belowMinimum(),
                detail.met(),
                detail.missing(),
                entry.getComputedAt());
    }

    private String serializeDetail(MatchScoreDetail detail) {
        try {
            return objectMapper.writeValueAsString(detail);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Không thể tuần tự hóa chi tiết điểm khớp JD", ex);
        }
    }

    private MatchScoreDetail deserializeDetail(String detailJson) {
        if (detailJson == null || detailJson.isBlank()) {
            return new MatchScoreDetail(false, List.of(), List.of());
        }
        try {
            return objectMapper.readValue(detailJson, MatchScoreDetail.class);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Không thể đọc chi tiết điểm khớp JD", ex);
        }
    }

    public record MatchScoreDetail(
            boolean belowMinimum,
            List<JobMatchSkillItemDto> met,
            List<JobMatchSkillItemDto> missing) {

        public MatchScoreDetail {
            met = met == null ? List.of() : List.copyOf(met);
            missing = missing == null ? List.of() : List.copyOf(missing);
        }
    }
}
