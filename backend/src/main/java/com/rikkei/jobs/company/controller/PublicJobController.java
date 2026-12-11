package com.rikkei.jobs.company.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.company.dto.PublicJobDetailDto;
import com.rikkei.jobs.company.dto.PublicJobFacetsDto;
import com.rikkei.jobs.company.dto.PublicJobSummaryDto;
import com.rikkei.jobs.company.service.PublicJobService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Unauthenticated read-only REST endpoints for public job discovery, facets, and job details. */
@RestController
@RequestMapping("/api/v1/public/jobs")
@Tag(
        name = "Public Jobs",
        description =
                "API công khai tìm kiếm, thống kê danh mục và xem chi tiết việc làm đang tuyển dụng (không yêu cầu đăng nhập)")
public class PublicJobController {

    private final PublicJobService publicJobService;

    public PublicJobController(PublicJobService publicJobService) {
        this.publicJobService = publicJobService;
    }

    @GetMapping
    @Operation(
            summary = "Tìm kiếm và phân trang việc làm công khai đang tuyển dụng",
            description =
                    "Hỗ trợ tìm kiếm tiếng Việt không dấu theo tiêu đề và tên doanh nghiệp (`q`), lọc theo địa điểm (`location`) và kỹ năng (`skillCode` AND), sắp xếp `newest` hoặc `deadline_asc`, phân trang 1-based tối đa 50 bản ghi/trang. Ẩn hoàn toàn JD nháp, hết hạn hoặc thuộc doanh nghiệp LOCKED.")
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Danh sách việc làm công khai phân trang"),
        @ApiResponse(
                responseCode = "400",
                description = "Tham số tìm kiếm hoặc phân trang không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "429",
                description = "Vượt quá giới hạn tần suất truy cập: RATE_LIMITED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public PageResponse<PublicJobSummaryDto> searchJobs(
            @Parameter(
                            description =
                                    "Từ khóa tìm kiếm theo tiêu đề hoặc tên doanh nghiệp (tối đa 120 ký tự)")
                    @RequestParam(required = false)
                    String q,
            @Parameter(description = "Lọc chính xác theo địa điểm (không phân biệt hoa thường)")
                    @RequestParam(required = false)
                    String location,
            @Parameter(
                            description =
                                    "Lọc theo mã kỹ năng (hỗ trợ lặp param hoặc phân tách dấu phẩy, tối đa 10 mã, logic AND)")
                    @RequestParam(required = false)
                    List<String> skillCode,
            @Parameter(description = "Sắp xếp: newest (mặc định) hoặc deadline_asc")
                    @RequestParam(defaultValue = "newest")
                    String sort,
            @Parameter(description = "Số trang 1-based (>= 1)") @RequestParam(defaultValue = "1")
                    int page,
            @Parameter(description = "Số phần tử mỗi trang (1..50)")
                    @RequestParam(defaultValue = "20")
                    int size) {
        return publicJobService.searchJobs(q, location, skillCode, sort, page, size);
    }

    @GetMapping("/facets")
    @Operation(
            summary = "Thống kê tổng số việc làm mở, sắp hết hạn và bộ lọc địa điểm/kỹ năng",
            description =
                    "Trả về số lượng thực tế các việc làm APPROVED còn hạn và không thuộc doanh nghiệp LOCKED theo địa điểm và mã kỹ năng.")
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Tổng hợp số liệu và bộ lọc việc làm công khai",
                content = @Content(schema = @Schema(implementation = PublicJobFacetsDto.class))),
        @ApiResponse(
                responseCode = "429",
                description = "Vượt quá giới hạn tần suất truy cập: RATE_LIMITED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public PublicJobFacetsDto getFacets() {
        return publicJobService.getFacets();
    }

    @GetMapping("/{jobId}")
    @Operation(
            summary = "Chi tiết một việc làm công khai và tối đa 4 việc làm liên quan",
            description =
                    "Trả về 404 NOT_FOUND đồng nhất nếu JD không tồn tại, đang DRAFT, đã hết hạn, thuộc doanh nghiệp LOCKED hoặc jobId <= 0. Chỉ trả về thông tin doanh nghiệp và logoUrl khi công ty ACTIVE và tên khớp với tên doanh nghiệp trên JD.")
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Chi tiết việc làm công khai",
                content = @Content(schema = @Schema(implementation = PublicJobDetailDto.class))),
        @ApiResponse(
                responseCode = "400",
                description = "Mã JD không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description =
                        "Không tìm thấy JD đang tuyển dụng (bao gồm DRAFT, hết hạn, LOCKED): NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "429",
                description = "Vượt quá giới hạn tần suất truy cập: RATE_LIMITED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public PublicJobDetailDto getJobDetail(@PathVariable Long jobId) {
        return publicJobService.getJobDetail(jobId);
    }
}
