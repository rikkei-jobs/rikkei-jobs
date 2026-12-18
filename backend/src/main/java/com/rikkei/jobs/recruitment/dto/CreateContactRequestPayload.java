package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.common.validation.NoControlCharacters;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/** Request payload for HR to request contact unlock of a candidate for a company JD (UT-03). */
@Schema(description = "Yêu cầu xin mở liên hệ ứng viên từ HR (UT-03)")
public record CreateContactRequestPayload(
        @Schema(description = "ID tin tuyển dụng (JD) thuộc doanh nghiệp của HR", example = "1")
                @NotNull(message = "Vui lòng chọn tin tuyển dụng liên quan")
                @Positive(message = "ID tin tuyển dụng không hợp lệ")
                Long jobId,
        @Schema(
                        description = "Lý do xin mở thông tin liên hệ",
                        example =
                                "Ứng viên phù hợp vị trí Backend Java Developer, cần liên hệ mời phỏng vấn.")
                @NotBlank(message = "Vui lòng nhập lý do xin mở liên hệ")
                @NoControlCharacters(
                        allowNewlines = true,
                        message =
                                "Lý do xin mở liên hệ không được chứa ký tự điều khiển không hợp lệ")
                @Size(max = 500, message = "Lý do xin mở liên hệ tối đa 500 ký tự")
                String reason) {}
