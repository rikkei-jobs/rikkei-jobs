package com.rikkei.jobs.candidate.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * One section selection. {@code itemIds} may be empty to include every item of the section; {@code
 * sortOrder} controls the display order of the section in the CV.
 */
public record CvSectionSelectionRequest(
        @NotBlank(message = "Mục CV không được để trống")
                @Size(max = 20, message = "Mục CV không hợp lệ")
                String section,
        List<Long> itemIds,
        Integer sortOrder,
        Boolean included) {}
