package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@Schema(description = "Yêu cầu chuyển trạng thái đơn ứng tuyển (UT-02)")
public record TransitionApplicationRequest(
        @Schema(description = "Trạng thái đích muốn chuyển sang", example = "INTERVIEW")
                @NotNull(message = "Trạng thái đích không được để trống")
                ApplicationStatus toStatus,
        @Schema(description = "Ghi chú / lý do chuyển bước")
                @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự")
                String note) {}
