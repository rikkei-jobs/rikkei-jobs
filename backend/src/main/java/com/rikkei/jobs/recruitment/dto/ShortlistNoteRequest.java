package com.rikkei.jobs.recruitment.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.rikkei.jobs.common.validation.NoControlCharacters;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = true)
@Schema(description = "Ghi chú tùy chọn khi HR lưu ứng viên vào danh sách quan tâm")
public record ShortlistNoteRequest(
        @Size(max = 500, message = "Ghi chú không được vượt quá 500 ký tự")
                @NoControlCharacters(
                        allowNewlines = true,
                        message = "Ghi chú không được chứa ký tự điều khiển")
                @Schema(
                        description = "Ghi chú đánh giá nhanh của HR (tối đa 500 ký tự)",
                        nullable = true)
                String note) {}
