package com.rikkei.jobs.company.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.company.dto.CompanyJobItemDto;
import com.rikkei.jobs.company.dto.JobDetailDto;
import com.rikkei.jobs.company.dto.request.CreateJobRequest;
import com.rikkei.jobs.company.dto.request.JobSkillRequest;
import com.rikkei.jobs.company.dto.request.UpdateJobRequest;
import com.rikkei.jobs.company.service.HrJobManagementService;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** REST Controller for HR authoring, skill matrix configuration, listing, and lifecycle of JDs. */
@RestController
@RequestMapping("/api/v1")
@Validated
@PreAuthorize("hasRole('HR')")
@SecurityRequirement(name = "bearerAuth")
@Tag(
        name = "HR Job Management",
        description =
                "API quản lý, tạo, cập nhật kỹ năng, gửi duyệt và đóng tin tuyển dụng (DN-02)")
public class HrJobManagementController {

    private final HrJobManagementService hrJobManagementService;

    public HrJobManagementController(HrJobManagementService hrJobManagementService) {
        this.hrJobManagementService = hrJobManagementService;
    }

    @PostMapping("/jobs")
    @Operation(
            summary = "Tạo mới tin tuyển dụng ở trạng thái DRAFT",
            description =
                    "HR tạo tin tuyển dụng nháp thuộc doanh nghiệp của mình (companyId và createdBy"
                            + " lấy hoàn toàn từ phiên đăng nhập).",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "201",
                description = "Tạo JD nháp thành công",
                content = @Content(schema = @Schema(implementation = JobDetailDto.class))),
        @ApiResponse(
                responseCode = "400",
                description = "Dữ liệu JD không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực danh tính: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "Tài khoản HR chưa được gán doanh nghiệp: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public ResponseEntity<JobDetailDto> createDraft(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody @Valid CreateJobRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(hrJobManagementService.createDraft(principal, request));
    }

    @PutMapping("/jobs/{jobId}")
    @Operation(
            summary = "Cập nhật nội dung tin tuyển dụng",
            description =
                    "Chỉ áp dụng cho JD thuộc doanh nghiệp của HR ở trạng thái DRAFT, REJECTED hoặc"
                            + " APPROVED (chỉnh sửa APPROVED sẽ chuyển về PENDING và kiểm tra đủ"
                            + " điều kiện gửi duyệt).",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Cập nhật JD thành công",
                content = @Content(schema = @Schema(implementation = JobDetailDto.class))),
        @ApiResponse(
                responseCode = "400",
                description = "Dữ liệu hoặc jobId không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực danh tính: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "JD không tồn tại hoặc không thuộc doanh nghiệp của HR: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "409",
                description = "Trạng thái JD hiện tại không cho phép chỉnh sửa: CONFLICT",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public ResponseEntity<JobDetailDto> updateJob(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long jobId,
            @RequestBody @Valid UpdateJobRequest request) {
        return ResponseEntity.ok(hrJobManagementService.updateJob(principal, jobId, request));
    }

    @PutMapping("/jobs/{jobId}/skills")
    @Operation(
            summary = "Cập nhật toàn bộ ma trận kỹ năng yêu cầu của JD",
            description =
                    "Thay thế toàn bộ kỹ năng yêu cầu cho JD ở trạng thái DRAFT, REJECTED hoặc"
                            + " APPROVED. Chỉnh sửa JD APPROVED sẽ chuyển trạng thái về PENDING.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Cập nhật danh sách kỹ năng JD thành công",
                content = @Content(schema = @Schema(implementation = JobDetailDto.class))),
        @ApiResponse(
                responseCode = "400",
                description = "Danh sách kỹ năng hoặc jobId không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực danh tính: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "JD không tồn tại hoặc không thuộc doanh nghiệp của HR: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "409",
                description = "Trạng thái JD hiện tại không cho phép chỉnh sửa: CONFLICT",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public ResponseEntity<JobDetailDto> replaceJobSkills(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long jobId,
            @RequestBody @Valid List<@Valid JobSkillRequest> requests) {
        return ResponseEntity.ok(
                hrJobManagementService.replaceJobSkills(principal, jobId, requests));
    }

    @GetMapping("/companies/me/jobs")
    @Operation(
            summary = "Danh sách JD đầy đủ thuộc doanh nghiệp của HR",
            description =
                    "Trả về danh sách phân trang 1-based các JD của doanh nghiệp gắn với HR đang"
                            + " đăng nhập, hỗ trợ lọc theo trạng thái (DRAFT, PENDING, APPROVED,"
                            + " REJECTED, CLOSED, EXPIRED).",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Lấy danh sách JD thành công"),
        @ApiResponse(
                responseCode = "400",
                description = "Tham số lọc hoặc phân trang không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực danh tính: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "Tài khoản HR chưa được gán doanh nghiệp: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public ResponseEntity<PageResponse<CompanyJobItemDto>> listCompanyJobs(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(
                hrJobManagementService.listCompanyJobs(principal, status, page, size));
    }

    @PostMapping("/jobs/{jobId}/submit")
    @Operation(
            summary = "Gửi duyệt tin tuyển dụng",
            description =
                    "Chuyển JD từ trạng thái DRAFT hoặc REJECTED sang PENDING sau khi kiểm tra"
                            + " có ít nhất 1 kỹ năng bắt buộc và hạn nộp không ở quá khứ.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Gửi duyệt JD thành công",
                content = @Content(schema = @Schema(implementation = JobDetailDto.class))),
        @ApiResponse(
                responseCode = "400",
                description =
                        "JD chưa đủ điều kiện gửi duyệt hoặc ID không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực danh tính: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "JD không tồn tại hoặc không thuộc doanh nghiệp của HR: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "409",
                description = "JD không ở trạng thái DRAFT hoặc REJECTED: CONFLICT",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public ResponseEntity<JobDetailDto> submitForApproval(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable Long jobId) {
        return ResponseEntity.ok(hrJobManagementService.submitForApproval(principal, jobId));
    }

    @PostMapping("/jobs/{jobId}/close")
    @Operation(
            summary = "Đóng tin tuyển dụng",
            description = "Chuyển JD thuộc doanh nghiệp của HR sang trạng thái CLOSED.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Đóng JD thành công",
                content = @Content(schema = @Schema(implementation = JobDetailDto.class))),
        @ApiResponse(
                responseCode = "400",
                description = "ID tin tuyển dụng không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực danh tính: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền HR hoặc cần đổi mật khẩu: FORBIDDEN, MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "JD không tồn tại hoặc không thuộc doanh nghiệp của HR: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "409",
                description = "Tin tuyển dụng đã ở trạng thái CLOSED: CONFLICT",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public ResponseEntity<JobDetailDto> closeJob(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable Long jobId) {
        return ResponseEntity.ok(hrJobManagementService.closeJob(principal, jobId));
    }
}
