package com.rikkei.jobs.internship.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@Schema(description = "Thông tin thực tập sinh và tiến độ IOC thuộc doanh nghiệp của HR")
public record CompanyInternResponse(
        @Schema(description = "ID lượt ghép thực tập", example = "1") Long placementId,
        @Schema(description = "ID ứng viên", example = "3") Long userId,
        @Schema(description = "Họ và tên thực tập sinh", example = "Lê Minh Châu") String fullName,
        @Schema(description = "Email thực tập sinh", example = "candidate3@rikkeijobs.test")
                String email,
        @Schema(description = "ID JD thực tập", example = "14") Long jobId,
        @Schema(
                        description = "Tên vị trí thực tập",
                        example = "Thực tập sinh Backend IOC (Đợt 09/2026)")
                String jobTitle,
        @Schema(description = "Mã đợt IOC", example = "IOC-JB-2026-09") String batchId,
        @Schema(
                        description = "Tên đợt IOC (sau khi đồng bộ PM)",
                        example = "IOC Java Backend 09/2026")
                String batchName,
        @Schema(description = "Email mentor phụ trách", example = "mentor1@rikkeijobs.test")
                String mentorEmail,
        @Schema(description = "Tên nhóm IOC", example = "Nhóm 2") String groupName,
        @Schema(description = "Tên đề tài thực tập", example = "Hệ thống đặt lịch phòng họp")
                String topicName,
        @Schema(description = "Ngày bắt đầu thực tập") LocalDate startDate,
        @Schema(description = "Ngày kết thúc thực tập") LocalDate endDate,
        @Schema(description = "Số task đã nghiệm thu", example = "3") long acceptedTaskCount,
        @Schema(description = "Điểm tạm tính (trung bình các task đã nghiệm thu)", example = "8.50")
                BigDecimal progressScore,
        @Schema(description = "Điểm tổng kết cuối kỳ", example = "8.50") BigDecimal finalScore,
        @Schema(description = "Thời điểm ghép vào đợt") OffsetDateTime placedAt) {}
