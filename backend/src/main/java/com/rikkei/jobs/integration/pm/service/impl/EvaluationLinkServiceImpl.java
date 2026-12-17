package com.rikkei.jobs.integration.pm.service.impl;

import com.rikkei.jobs.assessment.dto.response.EvaluationResponse;
import com.rikkei.jobs.assessment.dto.response.EvaluationTemplateResponse;
import com.rikkei.jobs.assessment.model.EvaluationContext;
import com.rikkei.jobs.assessment.model.EvaluationStatus;
import com.rikkei.jobs.assessment.service.EvaluationService;
import com.rikkei.jobs.assessment.service.EvaluationTemplateService;
import com.rikkei.jobs.common.exception.EvaluationLinkExpiredException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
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
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Service issuing and resolving signed-in mentor evaluation links from lms-pm (TT-04). */
@Service
public class EvaluationLinkServiceImpl implements EvaluationLinkService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final int TOKEN_BYTES = 32;
    private static final long LINK_TTL_DAYS = 7L;
    private static final int MAX_MENTOR_EMAIL_LENGTH = 100;
    private static final int MAX_LMS_USER_ID_LENGTH = 50;
    private static final int MAX_BATCH_ID_LENGTH = 255;
    private static final String TEMPLATE_POSITION = "Java Backend";
    private static final Pattern ASCII_EMAIL_PATTERN =
            Pattern.compile(
                    "^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$");
    private static final Pattern URL_SAFE_TOKEN_PATTERN = Pattern.compile("^[A-Za-z0-9_-]+$");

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
        if (request == null) {
            throw new ValidationException("Thông tin tạo link đánh giá không được để trống");
        }
        String rawMentorEmail = request.mentorEmail();
        String rawLmsUserId = request.lmsUserId();
        String rawBatchId = request.batchId();

        if (rawMentorEmail == null || containsForbiddenCharacters(rawMentorEmail)) {
            throw new ValidationException(
                    "Email mentor không được chứa ký tự điều khiển, khoảng trắng đặc biệt hoặc ký tự ẩn");
        }
        if (rawLmsUserId == null || containsForbiddenCharacters(rawLmsUserId)) {
            throw new ValidationException(
                    "lmsUserId không được chứa ký tự điều khiển, khoảng trắng đặc biệt hoặc ký tự ẩn");
        }
        if (rawBatchId == null || containsForbiddenCharacters(rawBatchId)) {
            throw new ValidationException(
                    "batchId không được chứa ký tự điều khiển, khoảng trắng đặc biệt hoặc ký tự ẩn");
        }

        String trimmedEmail = rawMentorEmail.trim();
        if (trimmedEmail.isEmpty()
                || trimmedEmail.length() > MAX_MENTOR_EMAIL_LENGTH
                || !isValidAsciiEmail(trimmedEmail)) {
            throw new ValidationException("Email mentor không hợp lệ");
        }

        String lmsUserId = rawLmsUserId.trim();
        if (lmsUserId.isEmpty() || lmsUserId.length() > MAX_LMS_USER_ID_LENGTH) {
            throw new ValidationException("lmsUserId không hợp lệ");
        }

        String batchId = rawBatchId.trim();
        if (batchId.isEmpty() || batchId.length() > MAX_BATCH_ID_LENGTH) {
            throw new ValidationException("batchId không hợp lệ");
        }

        String mentorEmail = trimmedEmail.toLowerCase(Locale.ROOT);

        Long userId =
                identityPublicService
                        .findCandidateIdByLmsUserId(lmsUserId)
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

        OffsetDateTime now = OffsetDateTime.now(clock);
        EvaluationLink link = new EvaluationLink();
        link.setTokenHash(hashToken(token));
        link.setMentorEmail(mentorEmail);
        link.setUserId(userId);
        link.setBatchId(batchId);
        link.setCreatedAt(now);
        link.setExpiresAt(now.plusDays(LINK_TTL_DAYS));

        linkRepository.save(link);

        return new CreateEvaluationLinkResponse(frontendUrl + "/evaluate/" + token);
    }

    @Override
    @Transactional
    public ResolveEvaluationLinkResponse resolveLink(String token) {
        if (token == null
                || token.isBlank()
                || containsForbiddenCharacters(token)
                || !URL_SAFE_TOKEN_PATTERN.matcher(token).matches()) {
            throw new ValidationException("Token đánh giá không hợp lệ");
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

        Set<String> allCandidateBatchIds =
                internshipPublicService.getCandidateBatchIds(link.getUserId());

        EvaluationResponse evaluation =
                evaluationService.findOrCreateInternshipEvaluation(
                        this::resolveDefaultInternshipTemplateId,
                        mentor.userId(),
                        link.getUserId(),
                        link.getBatchId(),
                        allCandidateBatchIds);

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
                mentor.accessToken(),
                user,
                evaluation.id(),
                evaluation.batchId(),
                evaluation.status(),
                evaluation.status() == EvaluationStatus.SUBMITTED);
    }

    private Long resolveDefaultInternshipTemplateId() {
        return evaluationTemplateService
                .getTemplates(TEMPLATE_POSITION, EvaluationContext.INTERNSHIP)
                .stream()
                .filter(item -> TEMPLATE_POSITION.equalsIgnoreCase(item.position()))
                .min(
                        Comparator.comparing(
                                EvaluationTemplateResponse::id,
                                Comparator.nullsLast(Comparator.naturalOrder())))
                .or(
                        () ->
                                evaluationTemplateService
                                        .getTemplates(null, EvaluationContext.INTERNSHIP)
                                        .stream()
                                        .min(
                                                Comparator.comparing(
                                                        EvaluationTemplateResponse::id,
                                                        Comparator.nullsLast(
                                                                Comparator.naturalOrder()))))
                .map(EvaluationTemplateResponse::id)
                .orElseThrow(
                        () ->
                                new ResourceNotFoundException(
                                        "Không tìm thấy mẫu phiếu đánh giá thực tập đang hoạt động"));
    }

    private static boolean containsForbiddenCharacters(String value) {
        for (int i = 0; i < value.length(); i++) {
            char ch = value.charAt(i);
            if (Character.isISOControl(ch)) {
                return true;
            }
            if (Character.isWhitespace(ch) && ch != ' ') {
                return true;
            }
            int type = Character.getType(ch);
            if ((type == Character.SPACE_SEPARATOR && ch != ' ')
                    || type == Character.LINE_SEPARATOR
                    || type == Character.PARAGRAPH_SEPARATOR
                    || type == Character.FORMAT) {
                return true;
            }
        }
        return false;
    }

    private static boolean isValidAsciiEmail(String email) {
        if (!ASCII_EMAIL_PATTERN.matcher(email).matches()) {
            return false;
        }
        try {
            new InternetAddress(email, true).validate();
            return true;
        } catch (AddressException ex) {
            return false;
        }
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
