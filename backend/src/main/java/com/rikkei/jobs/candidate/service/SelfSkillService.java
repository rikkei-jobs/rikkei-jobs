package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.candidate.dto.SelfSkillRequest;
import com.rikkei.jobs.candidate.model.EvidenceSource;
import com.rikkei.jobs.candidate.model.SkillEvidence;
import com.rikkei.jobs.candidate.repository.SkillEvidenceRepository;
import com.rikkei.jobs.common.exception.ValidationException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Replaces the candidate's self-declared skills (source=SELF, verified=false) and recomputes scores
 * so the Skill Profile labels them as "Tự khai". Verified evidence is never touched here.
 */
@Service
public class SelfSkillService {

    private static final BigDecimal MIN_SCORE = BigDecimal.ZERO;
    private static final BigDecimal MAX_SCORE = new BigDecimal("100.00");
    private static final String SELF_TITLE = "Tự khai";

    private final SkillEvidenceRepository skillEvidenceRepository;
    private final SkillRecomputeService skillRecomputeService;
    private final SkillCatalogService skillCatalogService;
    private final Clock clock;

    public SelfSkillService(
            SkillEvidenceRepository skillEvidenceRepository,
            SkillRecomputeService skillRecomputeService,
            SkillCatalogService skillCatalogService,
            Clock clock) {
        this.skillEvidenceRepository = skillEvidenceRepository;
        this.skillRecomputeService = skillRecomputeService;
        this.skillCatalogService = skillCatalogService;
        this.clock = clock;
    }

    /**
     * Declarative replace: the payload becomes the full set of self-declared skills. Unknown skill
     * ids and duplicate entries are rejected instead of being silently dropped.
     */
    @Transactional(rollbackFor = Exception.class)
    public void replaceSelfSkills(Long userId, List<SelfSkillRequest> requests) {
        List<SelfSkillRequest> items = requests == null ? List.of() : requests;
        validate(items);

        OffsetDateTime now = OffsetDateTime.now(clock);
        skillEvidenceRepository.deleteByUserIdAndSource(userId, EvidenceSource.SELF);
        for (SelfSkillRequest item : items) {
            skillEvidenceRepository.save(
                    new SkillEvidence(
                            userId,
                            item.skillId(),
                            EvidenceSource.SELF,
                            null,
                            SELF_TITLE,
                            item.selfScore().setScale(2, RoundingMode.HALF_UP),
                            BigDecimal.ONE,
                            now,
                            false));
        }

        skillRecomputeService.recomputeSkills(userId);
    }

    private void validate(List<SelfSkillRequest> items) {
        Set<Integer> seen = new HashSet<>();
        for (SelfSkillRequest item : items) {
            if (item == null || item.skillId() == null || item.selfScore() == null) {
                throw new ValidationException("Dữ liệu kỹ năng tự khai không hợp lệ");
            }
            if (!seen.add(item.skillId())) {
                throw new ValidationException("Kỹ năng tự khai bị trùng: " + item.skillId());
            }
            if (item.selfScore().compareTo(MIN_SCORE) < 0
                    || item.selfScore().compareTo(MAX_SCORE) > 0) {
                throw new ValidationException("Điểm tự đánh giá phải nằm trong khoảng 0 đến 100");
            }
        }
        if (items.isEmpty()) {
            return;
        }
        Map<Integer, SkillDto> catalogue = skillCatalogService.findByIds(seen.stream().toList());
        for (Integer skillId : seen) {
            if (!catalogue.containsKey(skillId)) {
                throw new ValidationException("Kỹ năng không tồn tại: " + skillId);
            }
        }
    }
}
