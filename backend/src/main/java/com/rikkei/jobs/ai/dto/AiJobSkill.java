package com.rikkei.jobs.ai.dto;

/** Skill requirement of the optional target JD, snapshot for the prompt and the validator. */
public record AiJobSkill(String code, String name, Integer requiredLevel, Boolean mandatory) {}
