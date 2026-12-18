package com.rikkei.jobs.candidate.dto;

/**
 * Sensitive candidate contact data shared only with authorized contact-access services after {@code
 * canSeeContact(companyId, userId)} succeeds (Rule 14 & UT-03).
 */
public record CandidateContactInfoDto(Long userId, String email, String phone) {}
