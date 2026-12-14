package com.rikkei.jobs.ai.service;

import com.rikkei.jobs.ai.config.AiProperties;
import com.rikkei.jobs.ai.dto.AiConfigDto;
import com.rikkei.jobs.ai.dto.AiGenerationResult;
import org.springframework.stereotype.Component;

@Component
public class MockAiClient implements AiClient {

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
        // AI-02 acceptance path: under AI_PROVIDER=mock the CV draft carries one fabricated skill
        // (Kubernetes) and one unsourced number (30%) so the anti-fabrication validator and the
        // yellow warnings in the compare dialog are demonstrable without a real provider.
        if (prompt != null && prompt.contains(AiCvPromptBuilder.TASK_MARKER)) {
            return new AiGenerationResult(aiProperties.getMock().getCvDraft(), 0, 0);
        }
        return new AiGenerationResult(aiProperties.getMock().getExplanation(), 0, 0);
    }
}
