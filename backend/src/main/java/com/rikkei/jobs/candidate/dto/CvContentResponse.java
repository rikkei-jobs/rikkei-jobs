package com.rikkei.jobs.candidate.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Fully assembled CV content, resolved from the live profile tables at read time (HS-04). This is
 * what both the builder preview and the PDF renderer consume; nothing here is persisted.
 */
public record CvContentResponse(
        Long cvId,
        String name,
        String targetPosition,
        String template,
        String publicPath,
        String fullName,
        String email,
        String phone,
        String address,
        String headline,
        String summary,
        List<Section> sections) {

    public CvContentResponse {
        sections = sections == null ? List.of() : List.copyOf(sections);
    }

    /** One rendered section: type, label and already-selected items in display order. */
    public record Section(String type, String label, List<Item> items) {
        public Section {
            items = items == null ? List.of() : List.copyOf(items);
        }
    }

    /** One item of a section. Field usage depends on the section type. */
    public record Item(
            Long id,
            String title,
            String subtitle,
            String period,
            String description,
            String techStack,
            String level,
            BigDecimal score,
            boolean verified,
            List<String> details) {

        public Item {
            details = details == null ? List.of() : List.copyOf(details);
        }
    }
}
