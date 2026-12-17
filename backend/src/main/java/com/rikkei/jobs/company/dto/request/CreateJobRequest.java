package com.rikkei.jobs.company.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.rikkei.jobs.company.validation.NoControlCharacters;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

@JsonIgnoreProperties(ignoreUnknown = true)
@Schema(description = "Yêu cầu tạo mới JD ở trạng thái DRAFT")
public record CreateJobRequest(
        @NotBlank(message = "Tiêu đề JD không được để trống")
                @Size(max = 255, message = "Tiêu đề JD không được vượt quá 255 ký tự")
                @NoControlCharacters(
                        message = "Tiêu đề JD không được chứa ký tự điều khiển hoặc xuống dòng")
                @Schema(description = "Tiêu đề tin tuyển dụng", example = "Java Backend Developer")
                String title,
        @Size(max = 150, message = "Vị trí tuyển dụng không được vượt quá 150 ký tự")
                @NoControlCharacters(
                        message =
                                "Vị trí tuyển dụng không được chứa ký tự điều khiển hoặc xuống dòng")
                @Schema(description = "Vị trí công việc", example = "Backend Developer")
                String position,
        @Size(max = 30, message = "Cấp bậc không hợp lệ")
                @NoControlCharacters(
                        message = "Cấp bậc không được chứa ký tự điều khiển hoặc xuống dòng")
                @Schema(
                        description = "Cấp bậc",
                        allowableValues = {"INTERN", "FRESHER", "JUNIOR", "MIDDLE", "SENIOR"},
                        example = "JUNIOR")
                String level,
        @NotBlank(message = "Loại hình công việc không được để trống")
                @Size(max = 30, message = "Loại hình công việc không hợp lệ")
                @NoControlCharacters(
                        message =
                                "Loại hình công việc không được chứa ký tự điều khiển hoặc xuống dòng")
                @Schema(
                        description = "Loại hình công việc",
                        allowableValues = {"FULLTIME", "PARTTIME", "INTERNSHIP"},
                        example = "FULLTIME")
                String type,
        @Size(max = 255, message = "Đợt thực tập ưu tiên không được vượt quá 255 ký tự")
                @NoControlCharacters(
                        message =
                                "Đợt thực tập ưu tiên không được chứa ký tự điều khiển hoặc xuống dòng")
                @Schema(description = "Đợt thực tập ưu tiên (bắt buộc khi INTERNSHIP)")
                String preferredBatch,
        @Min(value = 1, message = "Thời lượng thực tập phải lớn hơn 0")
                @Schema(description = "Thời lượng thực tập theo tuần (bắt buộc khi INTERNSHIP)")
                Integer durationWeeks,
        @Min(value = 1, message = "Số lượng tuyển phải lớn hơn hoặc bằng 1")
                @Schema(description = "Số lượng cần tuyển (>= 1)", example = "2")
                Integer quantity,
        @Size(max = 100, message = "Thành phố không được vượt quá 100 ký tự")
                @NoControlCharacters(
                        message = "Thành phố không được chứa ký tự điều khiển hoặc xuống dòng")
                @Schema(description = "Tỉnh/Thành phố", example = "Hà Nội")
                String city,
        @Size(max = 500, message = "Địa chỉ làm việc không được vượt quá 500 ký tự")
                @NoControlCharacters(
                        message =
                                "Địa chỉ làm việc không được chứa ký tự điều khiển hoặc xuống dòng")
                @Schema(description = "Địa chỉ chi tiết", example = "Tầng 21, Tòa nhà Handico")
                String address,
        @Size(max = 30, message = "Hình thức làm việc không hợp lệ")
                @NoControlCharacters(
                        message =
                                "Hình thức làm việc không được chứa ký tự điều khiển hoặc xuống dòng")
                @Schema(
                        description = "Hình thức làm việc",
                        allowableValues = {"ONSITE", "HYBRID", "REMOTE"},
                        example = "HYBRID")
                String workMode,
        @DecimalMin(value = "0", message = "Mức lương tối thiểu không được âm")
                @Schema(description = "Mức lương tối thiểu (VNĐ)", example = "15000000")
                BigDecimal salaryMin,
        @DecimalMin(value = "0", message = "Mức lương tối đa không được âm")
                @Schema(description = "Mức lương tối đa (VNĐ)", example = "25000000")
                BigDecimal salaryMax,
        @Size(max = 100, message = "Khoảng lương hiển thị không được vượt quá 100 ký tự")
                @NoControlCharacters(
                        message =
                                "Khoảng lương hiển thị không được chứa ký tự điều khiển hoặc xuống dòng")
                @Schema(description = "Khoảng lương hiển thị", example = "15 - 25 triệu")
                String salaryRange,
        @NotNull(message = "Hạn nộp hồ sơ không được để trống")
                @Schema(description = "Hạn nộp hồ sơ (ISO-8601 OffsetDateTime)")
                OffsetDateTime deadline,
        @Size(max = 10000, message = "Mô tả công việc không được vượt quá 10000 ký tự")
                @NoControlCharacters(
                        allowNewlines = true,
                        message = "Mô tả công việc không được chứa ký tự điều khiển không hợp lệ")
                @Schema(description = "Mô tả chi tiết công việc")
                String description,
        @Size(max = 10000, message = "Yêu cầu công việc không được vượt quá 10000 ký tự")
                @NoControlCharacters(
                        allowNewlines = true,
                        message = "Yêu cầu công việc không được chứa ký tự điều khiển không hợp lệ")
                @Schema(description = "Yêu cầu ứng viên")
                String requirements,
        @Size(max = 10000, message = "Quyền lợi không được vượt quá 10000 ký tự")
                @NoControlCharacters(
                        allowNewlines = true,
                        message = "Quyền lợi không được chứa ký tự điều khiển không hợp lệ")
                @Schema(description = "Quyền lợi & phúc lợi")
                String benefits) {}
