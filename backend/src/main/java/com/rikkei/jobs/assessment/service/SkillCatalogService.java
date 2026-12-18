package com.rikkei.jobs.assessment.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import java.util.Collection;
import java.util.List;
import java.util.Map;

/** Public contract of the assessment module for reading the 20-skill catalogue. */
public interface SkillCatalogService {

    /** Returns all skills ordered by id ASC. */
    List<SkillDto> findAll();

    /** Returns the requested skills keyed by id. Unknown ids are omitted. */
    Map<Integer, SkillDto> findByIds(Collection<Integer> ids);

    /** Returns the requested skills keyed by code. Unknown codes are omitted. */
    Map<String, SkillDto> findByCodes(Collection<String> codes);
}
