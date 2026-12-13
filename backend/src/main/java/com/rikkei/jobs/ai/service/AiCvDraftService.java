package com.rikkei.jobs.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.ai.dto.AiDraftResponse;
import com.rikkei.jobs.ai.dto.AiDraftWarning;
import com.rikkei.jobs.ai.dto.AiJobSkill;
import com.rikkei.jobs.ai.dto.CreateAiDraftRequest;
import com.rikkei.jobs.ai.dto.CvAiPromptContext;
import com.rikkei.jobs.ai.model.AiDraft;
import com.rikkei.jobs.ai.model.AiDraftSection;
import com.rikkei.jobs.ai.model.AiDraftStatus;
import com.rikkei.jobs.ai.model.AiFeature;
import com.rikkei.jobs.ai.repository.AiDraftRepository;
import com.rikkei.jobs.candidate.dto.CvAiSnapshot;
import com.rikkei.jobs.candidate.service.CandidateCvAiService;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.common.exception.ConflictException;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.common.exception.ValidationException;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.service.JobQueryService;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * AI-02 orchestration: builds the prompt from the candidate snapshot, calls the governed AI
 * gateway, post-validates the answer for fabricated facts, and stores the proposal. No DB
 * transaction spans the provider call; the CV write only happens on an explicit accept.
 */
@Service
public class AiCvDraftService {

    static final int SUMMARY_MAX_LENGTH = 2000;
    static final int PROJECT_DESCRIPTION_MAX_LENGTH = 5000;
    private static final int MIN_PAGE = 1;
    private static final int MAX_PAGE_SIZE = 100;
    private static final String DRAFT_NOT_FOUND = "Không tìm thấy bản nháp AI";
    private static final String SECTION_SUMMARY = "SUMMARY";
    private static final String SECTION_PROJECT = "PROJECT";

    private final AiDraftRepository draftRepository;
    private final CandidateCvAiService candidateCvAiService;
    private final JobQueryService jobQueryService;
    private final AiService aiService;
    private final AiCvPromptBuilder promptBuilder;
    private final AiFabricationValidator validator;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public AiCvDraftService(
            AiDraftRepository draftRepository,
            CandidateCvAiService candidateCvAiService,
            JobQueryService jobQueryService,
            AiService aiService,
            AiCvPromptBuilder promptBuilder,
            AiFabricationValidator validator,
            ObjectMapper objectMapper,
            Clock clock) {
        this.draftRepository = draftRepository;
        this.candidateCvAiService = candidateCvAiService;
        this.jobQueryService = jobQueryService;
        this.aiService = aiService;
        this.promptBuilder = promptBuilder;
        this.validator = validator;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    public AiDraftResponse write(Long userId, Long cvId, CreateAiDraftRequest request) {
        AiDraftSection section = parseSection(request.section());
        CvAiSnapshot snapshot =
                candidateCvAiService.buildSnapshot(
                        userId, cvId, section.name(), request.projectId());
        List<AiJobSkill> jobSkills = jobSkills(request.jobId());
        CvAiPromptContext context = new CvAiPromptContext(snapshot, jobSkills);

        String prompt = promptBuilder.build(context);
        AiService.AiExplanation explanation =
                aiService.generate(userId, AiFeature.CV, prompt, promptBuilder.fallback(context));
        if (!explanation.aiGenerated() && AiService.DISABLED_MESSAGE.equals(explanation.text())) {
            throw new ConflictException(
                    "AI_DISABLED",
                    "AI đang tạm tắt nên chưa thể viết bản nháp. Vui lòng thử lại sau.");
        }
        String output = explanation.text() == null ? "" : explanation.text().trim();
        if (output.isEmpty()) {
            throw new ConflictException(
                    "AI_EMPTY_DRAFT", "AI không trả về nội dung. Vui lòng thử lại.");
        }
        int maxLength =
                section == AiDraftSection.SUMMARY
                        ? SUMMARY_MAX_LENGTH
                        : PROJECT_DESCRIPTION_MAX_LENGTH;
        if (output.length() > maxLength) {
            throw new ValidationException(
                    "Nội dung AI đề xuất vượt quá " + maxLength + " ký tự của mục này");
        }
        List<AiDraftWarning> warnings = validator.validate(output, context);
        AiDraft draft =
                new AiDraft(
                        userId,
                        snapshot.cvId(),
                        section,
                        snapshot.projectId(),
                        request.jobId(),
                        toJson(context),
                        output,
                        toJson(warnings),
                        OffsetDateTime.now(clock));
        return toResponse(draftRepository.save(draft));
    }

    @Transactional(readOnly = true)
    public PageResponse<AiDraftResponse> history(Long userId, Long cvId, int page, int size) {
        if (page < MIN_PAGE || size < 1 || size > MAX_PAGE_SIZE) {
            throw new ValidationException(
                    "Tham số phân trang không hợp lệ (page >= 1, 1 <= size <= 100)");
        }
        candidateCvAiService.assertCvOwned(userId, cvId);
        Page<AiDraft> drafts =
                draftRepository.findByCvIdAndUserIdOrderByCreatedAtDescIdDesc(
                        cvId, userId, PageRequest.of(page - 1, size));
        List<AiDraftResponse> items = drafts.getContent().stream().map(this::toResponse).toList();
        return new PageResponse<>(
                items, page, size, drafts.getTotalElements(), drafts.getTotalPages());
    }

    @Transactional(rollbackFor = Exception.class)
    public AiDraftResponse accept(Long userId, Long draftId) {
        AiDraft draft = requireDraft(userId, draftId);
        candidateCvAiService.applyText(
                userId,
                draft.getCvId(),
                draft.getSection().name(),
                draft.getProjectId(),
                draft.getOutput());
        draft.accept();
        return toResponse(draftRepository.save(draft));
    }

    @Transactional(rollbackFor = Exception.class)
    public AiDraftResponse discard(Long userId, Long draftId) {
        AiDraft draft = requireDraft(userId, draftId);
        draft.discard();
        return toResponse(draftRepository.save(draft));
    }

    private AiDraft requireDraft(Long userId, Long draftId) {
        if (draftId == null) {
            throw new ResourceNotFoundException(DRAFT_NOT_FOUND);
        }
        AiDraft draft =
                draftRepository
                        .findByIdAndUserIdForUpdate(draftId, userId)
                        .orElseThrow(() -> new ResourceNotFoundException(DRAFT_NOT_FOUND));
        if (draft.getStatus() != AiDraftStatus.DRAFT) {
            throw new ConflictException(
                    "AI_DRAFT_ALREADY_RESOLVED", "Bản nháp này đã được dùng hoặc đã bỏ");
        }
        return draft;
    }

    private List<AiJobSkill> jobSkills(Long jobId) {
        if (jobId == null) {
            return List.of();
        }
        JobDetailDto job = jobQueryService.getOpenJob(jobId);
        return job.requiredSkills().stream()
                .map(
                        skill ->
                                new AiJobSkill(
                                        skill.skillCode(),
                                        skill.skillName(),
                                        skill.requiredLevel(),
                                        skill.mandatory()))
                .toList();
    }

    private static AiDraftSection parseSection(String section) {
        if (section == null) {
            throw new ValidationException("Mục CV không được để trống");
        }
        String normalized = section.trim().toUpperCase(Locale.ROOT);
        if (!SECTION_SUMMARY.equals(normalized) && !SECTION_PROJECT.equals(normalized)) {
            throw new ValidationException("AI chỉ viết được mục Giới thiệu hoặc mô tả dự án");
        }
        return AiDraftSection.valueOf(normalized);
    }

    private AiDraftResponse toResponse(AiDraft draft) {
        return new AiDraftResponse(
                draft.getId(),
                draft.getCvId(),
                draft.getSection().name(),
                draft.getProjectId(),
                draft.getTargetJobId(),
                draft.getOutput(),
                parseWarnings(draft.getWarnings()),
                draft.getStatus().name(),
                draft.getCreatedAt(),
                parseCurrentText(draft.getInputSnapshot()));
    }

    private List<AiDraftWarning> parseWarnings(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<AiDraftWarning>>() {});
        } catch (JsonProcessingException exception) {
            return List.of();
        }
    }

    private String parseCurrentText(String snapshotJson) {
        if (snapshotJson == null || snapshotJson.isBlank()) {
            return null;
        }
        try {
            String text =
                    objectMapper
                            .readTree(snapshotJson)
                            .path("snapshot")
                            .path("currentText")
                            .asText();
            return text == null || text.isBlank() ? null : text;
        } catch (JsonProcessingException exception) {
            return null;
        }
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Không thể lưu dữ liệu bản nháp AI");
        }
    }
}
