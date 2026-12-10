package com.rikkei.jobs.candidate.dto;

/** Command object carrying a candidate's self-assessed score (0-100) for one skill. */
public record SelfSkillScoreCommand(Integer skillId, int score) {}
