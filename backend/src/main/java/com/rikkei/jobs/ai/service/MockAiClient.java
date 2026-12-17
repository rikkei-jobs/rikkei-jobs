package com.rikkei.jobs.ai.service;

import com.rikkei.jobs.ai.config.AiProperties;
import com.rikkei.jobs.ai.dto.AiConfigDto;
import com.rikkei.jobs.ai.dto.AiGenerationResult;
import org.springframework.stereotype.Component;

@Component
public class MockAiClient implements AiClient {

    private static final String MOCK_INTERVIEW_QUESTIONS =
            """
            {"questions":[
            {"question":"Bạn hãy trình bày cách thiết kế một REST API an toàn và dễ bảo trì cho hệ thống tuyển dụng.","type":"TECH"},
            {"question":"Bạn xử lý hiệu năng truy vấn và tránh lỗi N+1 trong ứng dụng web như thế nào?","type":"TECH"},
            {"question":"Bạn sẽ kiểm thử và đảm bảo chất lượng cho một thay đổi trước khi phát hành ra sao?","type":"TECH"},
            {"question":"Hãy kể về một lần bạn xử lý bất đồng ý kiến trong nhóm phát triển.","type":"BEHAVIOR"},
            {"question":"Hãy kể về một lần bạn phải học công nghệ mới trong thời gian ngắn để hoàn thành công việc.","type":"BEHAVIOR"}
            ]}
            """;

    private static final String MOCK_INTERVIEW_ANSWER =
            """
            {"correctness":7.5,"completeness":7.0,"clarity":8.0,"feedback":"Câu trả lời nêu được ý chính và có ví dụ minh hoạ, tuy nhiên cần giải thích rõ hơn về các bước xử lý và đánh đổi kỹ thuật.","suggestion":"Bạn nên trình bày theo cấu trúc: bối cảnh, cách tiếp cận, các bước thực hiện, kết quả và bài học rút ra; nêu rõ lý do chọn giải pháp và rủi ro cần lưu ý."}
            """;

    private final AiProperties aiProperties;

    public MockAiClient(AiProperties aiProperties) {
        this.aiProperties = aiProperties;
    }

    @Override
    public AiProvider getProvider() {
        return AiProvider.MOCK;
    }

    @Override
    public AiGenerationResult generate(String prompt, AiConfigDto config) {
        // Match task markers only at prompt prefix so candidate answers quoting markers cannot
        // hijack mock task routing.
        if (prompt != null
                && prompt.startsWith(InterviewPracticePromptBuilder.QUESTION_TASK_MARKER)) {
            return new AiGenerationResult(MOCK_INTERVIEW_QUESTIONS, 0, 0);
        }
        if (prompt != null
                && prompt.startsWith(InterviewPracticePromptBuilder.ANSWER_TASK_MARKER)) {
            return new AiGenerationResult(MOCK_INTERVIEW_ANSWER, 0, 0);
        }
        // AI-02 acceptance path: under AI_PROVIDER=mock the CV draft carries one fabricated skill
        // (Kubernetes) and one unsourced number (30%) so the anti-fabrication validator and the
        // yellow warnings in the compare dialog are demonstrable without a real provider.
        if (prompt != null && prompt.contains(AiCvPromptBuilder.TASK_MARKER)) {
            return new AiGenerationResult(aiProperties.getMock().getCvDraft(), 0, 0);
        }
        return new AiGenerationResult(aiProperties.getMock().getExplanation(), 0, 0);
    }
}
