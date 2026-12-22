package com.rikkei.jobs.assessment.service;

/**
 * NT-12: implemented by every module that stores a skill id, so ADMIN cannot hard-delete a skill
 * that is still referenced (those references are plain scalars without foreign keys).
 */
public interface SkillUsageProbe {

    boolean isSkillInUse(Integer skillId);
}
