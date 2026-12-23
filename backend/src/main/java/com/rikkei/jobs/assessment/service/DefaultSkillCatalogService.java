package com.rikkei.jobs.assessment.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.model.Skill;
import com.rikkei.jobs.assessment.repository.SkillRepository;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DefaultSkillCatalogService implements SkillCatalogService {

    private final SkillRepository skillRepository;

    public DefaultSkillCatalogService(SkillRepository skillRepository) {
        this.skillRepository = skillRepository;
    }

    /**
     * NT-12: the public catalogue lists only active skills (JD forms and profile pickers share this
     * list). {@link #findByIds} / {@link #findByCodes} intentionally still resolve inactive skills
     * so historical evidences and scores keep rendering.
     */
    @Override
    @Transactional(readOnly = true)
    public List<SkillDto> findAll() {
        return skillRepository.findAllByOrderByIdAsc().stream()
                .filter(Skill::isActive)
                .map(DefaultSkillCatalogService::toDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Integer, SkillDto> findByIds(Collection<Integer> ids) {
        if (ids == null || ids.isEmpty()) {
            return Map.of();
        }
        return skillRepository.findAllById(ids).stream()
                .map(DefaultSkillCatalogService::toDto)
                .collect(Collectors.toMap(skill -> skill.id(), Function.identity()));
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, SkillDto> findByCodes(Collection<String> codes) {
        if (codes.isEmpty()) {
            return Map.of();
        }
        return skillRepository.findByCodeIn(codes).stream()
                .map(DefaultSkillCatalogService::toDto)
                .collect(Collectors.toMap(skill -> skill.code(), Function.identity()));
    }

    private static SkillDto toDto(Skill skill) {
        return new SkillDto(
                skill.getId(),
                skill.getCode(),
                skill.getNameVi(),
                skill.getSkillGroup(),
                skill.isActive());
    }
}
