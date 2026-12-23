package com.rikkei.jobs.candidate.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Replaces the whole section selection of a CV (order, inclusion and item selection). */
public record UpdateCvSectionsRequest(
        @NotEmpty(message = "Cần chọn ít nhất một mục cho CV")
                @Size(max = 6, message = "CV chỉ có 6 mục")
                @Valid
                List<CvSectionSelectionRequest> sections) {}
