package com.rikkei.jobs.recruitment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

@Schema(description = "Danh sách 1 đến 5 khung giờ phỏng vấn HR đề xuất (UT-06)")
public record ProposeInterviewSlotsRequest(
        @Schema(description = "Danh sách khung giờ (tối thiểu 1, tối đa 5, mỗi khung >= 30 phút)")
                @NotNull(message = "Danh sách khung giờ không được để trống")
                @Size(min = 1, max = 5, message = "Phải đề xuất từ 1 đến 5 khung giờ")
                @Valid
                List<InterviewSlotInput> slots) {

    public ProposeInterviewSlotsRequest {
        slots = slots == null ? List.of() : List.copyOf(slots);
    }
}
