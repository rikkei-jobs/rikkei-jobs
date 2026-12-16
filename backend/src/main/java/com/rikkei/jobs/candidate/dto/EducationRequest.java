package com.rikkei.jobs.candidate.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;

/** Create/update payload for one education entry (HS-02). */
public record EducationRequest(
        @NotBlank(message = "Tên trường không được để trống")
                @Size(max = 200, message = "Tên trường tối đa 200 ký tự")
                String school,
        @Size(max = 200, message = "Chuyên ngành tối đa 200 ký tự") String major,
        LocalDate fromDate,
        LocalDate toDate,
        @DecimalMin(value = "0.0", message = "Điểm trung bình không được nhỏ hơn 0")
                @DecimalMax(value = "10.0", message = "Điểm trung bình không được lớn hơn 10")
                BigDecimal gpa,
        @Size(max = 500, message = "Ghi chú tối đa 500 ký tự") String note) {}
