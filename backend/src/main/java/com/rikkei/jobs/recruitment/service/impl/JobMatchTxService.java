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
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;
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
    private final JdbcTemplate jdbcTemplate;
    private final ObjectProvider<JobMatchTxService> self;
    private final Clock clock;

    public JobMatchTxService(
            MatchScoreRepository matchScoreRepository,
            MatchScoreLockHelper matchScoreLockHelper,
            JobQueryService jobQueryService,
            CandidatePublicService candidatePublicService,
            ObjectMapper objectMapper,
            JdbcTemplate jdbcTemplate,
            ObjectProvider<JobMatchTxService> self,
            Clock clock) {
        this.matchScoreRepository = matchScoreRepository;
        this.matchScoreLockHelper = matchScoreLockHelper;
        this.jobQueryService = jobQueryService;
        this.candidatePublicService = candidatePublicService;
        this.objectMapper = objectMapper;
        this.jdbcTemplate = jdbcTemplate;
        this.self = self;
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

    /** Cheap read first: the write transaction and its locks are taken only when rows are due. */
    public void refreshStaleIfNeeded(Long jobId, Set<Long> userIds) {
        if (!matchScoreRepository.findFreshUserIds(jobId).containsAll(userIds)) {
            self.getObject().refreshStale(jobId, userIds);
        }
    }

    /** Scores, in one transaction, only the candidates whose cached row is missing or stale. */
    @Transactional(rollbackFor = Exception.class)
    public void refreshStale(Long jobId, Set<Long> userIds) {
        matchScoreLockHelper.lockBulkScoring();
        matchScoreLockHelper.lockJob(jobId);

        Set<Long> missing = new HashSet<>(userIds);
        missing.removeAll(matchScoreRepository.findFreshUserIds(jobId));
        if (missing.isEmpty()) {
            return;
        }

        List<JobSkillRequirementDto> requirements = jobQueryService.getJobRequiredSkills(jobId);
        Map<Long, List<CandidateSkillScoreDto>> scores =
                candidatePublicService.getVerifiedSkillScoresByUserIds(missing);
        OffsetDateTime computedAt = OffsetDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
        List<Object[]> rows = new ArrayList<>(missing.size());
        for (Long userId : missing) {
            MatchScoreFormula.ComputedMatch computed =
                    MatchScoreFormula.compute(requirements, scores.getOrDefault(userId, List.of()));
            rows.add(
                    new Object[] {
                        jobId,
                        userId,
                        computed.score(),
                        serializeDetail(
                                new MatchScoreDetail(
                                        computed.belowMinimum(),
                                        computed.met(),
                                        computed.missing())),
                        computedAt
                    });
        }
        jdbcTemplate.batchUpdate(MatchScoreRepository.UPSERT_SQL_JDBC, rows);
    }

    /** One page of cached matches, best score first. */
    @Transactional(readOnly = true)
    public Page<JobMatchResponse> findRanked(
            Long jobId, Set<Long> userIds, int minScore, Pageable pageable) {
        return matchScoreRepository
                .findByJobIdAndUserIdInAndScoreGreaterThanEqual(jobId, userIds, minScore, pageable)
                .map(this::toResponse);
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
