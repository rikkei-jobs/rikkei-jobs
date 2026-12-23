package com.rikkei.jobs.internship.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.common.exception.ResourceNotFoundException;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.internship.dto.CreateInternshipPlacementRequest;
import com.rikkei.jobs.internship.dto.InternshipDemandResponse;
import com.rikkei.jobs.internship.dto.InternshipPlacementResponse;
import com.rikkei.jobs.internship.service.InternshipPlacementService;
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
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** REST Controller for STAFF to manage enterprise internship demands and IOC placements. */
@RestController
@RequestMapping("/api/v1/staff")
@PreAuthorize("hasRole('STAFF')")
@SecurityRequirement(name = "bearerAuth")
@Tag(
        name = "Staff Internship Placement",
        description =
                "Quản lý nhu cầu thực tập của doanh nghiệp và ghép ứng viên HIRED vào đợt IOC")
public class StaffInternshipPlacementController {

    private final InternshipPlacementService service;

    public StaffInternshipPlacementController(InternshipPlacementService service) {
        this.service = service;
    }

    @GetMapping("/internship-demands")
    @Operation(
            summary = "Danh sách nhu cầu thực tập đã duyệt và số ứng viên HIRED chờ ghép đợt",
            description =
                    "STAFF xem các JD thực tập đã duyệt (INTERNSHIP/APPROVED) cùng số ứng viên"
                            + " HIRED đang chờ ghép và danh sách lượt ghép đang hoạt động.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Lấy danh sách nhu cầu thực tập thành công"),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực danh tính: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền STAFF hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "500",
                description = "Lỗi nội bộ hệ thống: INTERNAL_SERVER_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public List<InternshipDemandResponse> getInternshipDemands() {
        return service.getInternshipDemands();
    }

    @PostMapping("/internship-placements")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(
            summary = "Ghép ứng viên HIRED vào đợt thực tập IOC trên hệ thống PM",
            description =
                    "Kiểm tra điều kiện JD thực tập đã duyệt và đơn ứng tuyển HIRED, gọi đồng bộ"
                            + " sang PM POST /pm/batches/{batchId}/members ngoài transaction DB rồi"
                            + " mới lưu lượt ghép PLACED.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "201",
                description = "Ghép ứng viên vào đợt IOC thành công",
                content =
                        @Content(
                                schema =
                                        @Schema(
                                                implementation =
                                                        InternshipPlacementResponse.class))),
        @ApiResponse(
                responseCode = "400",
                description = "Dữ liệu đầu vào hoặc LMS User ID không hợp lệ: VALIDATION_ERROR",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực danh tính: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền STAFF hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "Không tìm thấy JD hoặc đợt IOC trên hệ thống PM: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "409",
                description =
                        "Ứng viên chưa đủ điều kiện HIRED hoặc đã được ghép trước đó:"
                                + " PLACEMENT_NOT_ELIGIBLE, ALREADY_PLACED, CONFLICT",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "503",
                description = "Hệ thống PM tạm thời không khả dụng: EXTERNAL_UNAVAILABLE",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public InternshipPlacementResponse createPlacement(
            @Valid @RequestBody CreateInternshipPlacementRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null || principal.getId() == null) {
            throw new ResourceNotFoundException("Không tìm thấy thông tin nhân sự STAFF");
        }
        return service.createPlacement(request, principal.getId());
    }

    @PostMapping("/internship-placements/{id}/cancel")
    @Operation(
            summary = "Hủy lượt ghép thực tập",
            description = "Chuyển trạng thái lượt ghép thực tập từ PLACED sang CANCELLED.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Hủy lượt ghép thực tập thành công",
                content =
                        @Content(
                                schema =
                                        @Schema(
                                                implementation =
                                                        InternshipPlacementResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "Chưa xác thực danh tính: UNAUTHORIZED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description =
                        "Không có quyền STAFF hoặc cần đổi mật khẩu: FORBIDDEN,"
                                + " MUST_CHANGE_PASSWORD",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "404",
                description = "Không tìm thấy lượt ghép thực tập: NOT_FOUND",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(
                responseCode = "409",
                description =
                        "Lượt ghép thực tập đã được hủy trước đó: PLACEMENT_ALREADY_CANCELLED",
                content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    })
    public InternshipPlacementResponse cancelPlacement(@PathVariable Long id) {
        return service.cancelPlacement(id);
    }
}
