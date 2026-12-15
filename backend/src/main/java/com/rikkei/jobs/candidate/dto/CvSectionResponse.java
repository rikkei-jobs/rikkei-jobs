package com.rikkei.jobs.candidate.dto;

import java.util.List;

/** One section selection of a CV, with the human label used by the builder UI. */
public record CvSectionResponse(
        String section, String label, List<Long> itemIds, int sortOrder, boolean included) {

    public CvSectionResponse {
        itemIds = itemIds == null ? List.of() : List.copyOf(itemIds);
    }
}
