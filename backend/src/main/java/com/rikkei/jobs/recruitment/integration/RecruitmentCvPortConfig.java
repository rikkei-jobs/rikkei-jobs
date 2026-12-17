package com.rikkei.jobs.recruitment.integration;

import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Wires the production/dev {@link CvPort} adapter against HS-04 ({@link CandidatePublicService})
 * without {@code @Primary}, keeping existing {@code @Primary} integration test doubles intact.
 */
@Configuration
public class RecruitmentCvPortConfig {

    private static final String CV_NOT_FOUND_MESSAGE =
            "Không tìm thấy CV thuộc quyền sở hữu của ứng viên.";

    @Bean
    @ConditionalOnMissingBean(CvPort.class)
    public CvPort hs04CvPort(CandidatePublicService candidatePublicService) {
        return (cvId, candidateUserId) -> {
            if (cvId == null || cvId <= 0 || candidateUserId == null || candidateUserId <= 0) {
                throw new ResourceNotFoundException(CV_NOT_FOUND_MESSAGE);
            }
            return candidatePublicService
                    .getOwnedCvSnapshot(cvId, candidateUserId)
                    .map(
                            dto ->
                                    new CvSnapshotPayload(
                                            cvId,
                                            candidateUserId,
                                            dto.filename(),
                                            dto.contentType(),
                                            dto.content()))
                    .orElseThrow(() -> new ResourceNotFoundException(CV_NOT_FOUND_MESSAGE));
        };
    }
}
