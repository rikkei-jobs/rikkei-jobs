package com.rikkei.jobs.integration.pm.service.impl;

import com.rikkei.jobs.assessment.dto.request.CreateEvaluationRequest;
import com.rikkei.jobs.assessment.dto.response.EvaluationResponse;
import com.rikkei.jobs.assessment.model.EvaluationContext;
import com.rikkei.jobs.assessment.service.EvaluationService;
import com.rikkei.jobs.assessment.service.EvaluationTemplateService;
import com.rikkei.jobs.common.exception.EvaluationLinkExpiredException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.identity.dto.MentorLinkSessionDto;
import com.rikkei.jobs.identity.service.IdentityPublicService;
import com.rikkei.jobs.integration.pm.dto.CreateEvaluationLinkRequest;
import com.rikkei.jobs.integration.pm.dto.CreateEvaluationLinkResponse;
import com.rikkei.jobs.integration.pm.dto.EvaluationLinkUserResponse;
import com.rikkei.jobs.integration.pm.dto.ResolveEvaluationLinkResponse;
import com.rikkei.jobs.integration.pm.model.EvaluationLink;
import com.rikkei.jobs.integration.pm.repository.EvaluationLinkRepository;
import com.rikkei.jobs.integration.pm.service.EvaluationLinkService;
import com.rikkei.jobs.internship.service.InternshipPublicService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EvaluationLinkServiceImpl implements EvaluationLinkService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final int TOKEN_BYTES = 32;
    private static final String TEMPLATE_POSITION = "Java Backend";

    private final EvaluationLinkRepository linkRepository;
    private final IdentityPublicService identityPublicService;
    private final InternshipPublicService internshipPublicService;
    private final EvaluationTemplateService evaluationTemplateService;
    private final EvaluationService evaluationService;
    private final Clock clock;
    private final String frontendUrl;

    public EvaluationLinkServiceImpl(
            EvaluationLinkRepository linkRepository,
            IdentityPublicService identityPublicService,
            InternshipPublicService internshipPublicService,
            EvaluationTemplateService evaluationTemplateService,
            EvaluationService evaluationService,
            Clock clock,
            @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl) {

        this.linkRepository = linkRepository;
        this.identityPublicService = identityPublicService;
        this.internshipPublicService = internshipPublicService;
        this.evaluationTemplateService = evaluationTemplateService;
        this.evaluationService = evaluationService;
        this.clock = clock;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
    }

    @Override
    @Transactional
    public CreateEvaluationLinkResponse createLink(CreateEvaluationLinkRequest request) {

        String mentorEmail = request.mentorEmail().trim().toLowerCase(java.util.Locale.ROOT);

        String batchId = request.batchId().trim();

        Long userId =
                identityPublicService
                        .findCandidateIdByLmsUserId(request.lmsUserId().trim())
                        .orElseThrow(
                                () ->
                                        new ResourceNotFoundException(
                                                "Không tìm thấy ứng viên tương ứng với lmsUserId"));

        if (!internshipPublicService.isMentorAssignedToBatch(userId, batchId, mentorEmail)) {

            throw new ResourceNotFoundException(
                    "Mentor không được phân công cho thực tập sinh trong đợt này");
        }

        byte[] tokenBytes = new byte[TOKEN_BYTES];
        SECURE_RANDOM.nextBytes(tokenBytes);

        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);

        EvaluationLink link = new EvaluationLink();
        link.setTokenHash(hashToken(token));
        link.setMentorEmail(mentorEmail);
        link.setUserId(userId);
        link.setBatchId(batchId);
        link.setExpiresAt(OffsetDateTime.now(clock).plusDays(7));

        linkRepository.save(link);

        return new CreateEvaluationLinkResponse(frontendUrl + "/evaluate/" + token);
    }

    @Override
    @Transactional
    public ResolveEvaluationLinkResponse resolveLink(String token) {

        if (token == null || token.isBlank()) {
            throw new ResourceNotFoundException("Link đánh giá không hợp lệ");
        }

        EvaluationLink link =
                linkRepository
                        .findByTokenHash(hashToken(token))
                        .orElseThrow(
                                () ->
                                        new ResourceNotFoundException(
                                                "Link đánh giá không tồn tại hoặc không hợp lệ"));

        OffsetDateTime now = OffsetDateTime.now(clock);

        if (!now.isBefore(link.getExpiresAt())) {
            throw new EvaluationLinkExpiredException();
        }

        MentorLinkSessionDto mentor =
                identityPublicService.createOrFindMentorSession(link.getMentorEmail());

        if (!internshipPublicService.isMentorAssignedToBatch(
                link.getUserId(), link.getBatchId(), link.getMentorEmail())) {

            throw new ResourceNotFoundException("Phân công mentor không còn hiệu lực");
        }

        EvaluationResponse evaluation =
                evaluationService
                        .findExistingInternshipEvaluation(
                                mentor.userId(), link.getUserId(), link.getBatchId())
                        .orElse(null);

        if (evaluation == null) {

            var template =
                    evaluationTemplateService
                            .getTemplates(TEMPLATE_POSITION, EvaluationContext.INTERNSHIP)
                            .stream()
                            .filter(item -> TEMPLATE_POSITION.equalsIgnoreCase(item.position()))
                            .findFirst()
                            .orElseThrow(
                                    () ->
                                            new ResourceNotFoundException(
                                                    "Không tìm thấy mẫu phiếu đánh giá thực tập đang hoạt động"));

            evaluation =
                    evaluationService.createEvaluation(
                            new CreateEvaluationRequest(
                                    template.id(),
                                    link.getUserId(),
                                    EvaluationContext.INTERNSHIP,
                                    link.getBatchId(),
                                    null,
                                    null,
                                    List.of()),
                            mentor.userId());
        }

        link.setEvaluationId(evaluation.id());

        if (link.getUsedAt() == null) {
            link.setUsedAt(now);
        }

        linkRepository.save(link);

        EvaluationLinkUserResponse user =
                new EvaluationLinkUserResponse(
                        mentor.userId(),
                        mentor.email(),
                        mentor.fullName(),
                        mentor.role(),
                        mentor.companyId(),
                        mentor.status(),
                        mentor.mustChangePassword());

        return new ResolveEvaluationLinkResponse(
                mentor.accessToken(), user, evaluation.id(), evaluation.status());
    }

    private static String hashToken(String token) {

        try {
            byte[] digest =
                    MessageDigest.getInstance("SHA-256")
                            .digest(token.getBytes(StandardCharsets.UTF_8));

            return HexFormat.of().formatHex(digest);

        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException("SHA-256 is unavailable", impossible);
        }
    }
}
