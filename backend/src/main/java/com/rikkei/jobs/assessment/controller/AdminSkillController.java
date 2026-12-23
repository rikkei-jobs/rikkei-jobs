package com.rikkei.jobs.assessment.controller;

import com.rikkei.jobs.assessment.dto.AdminSkillActiveRequest;
import com.rikkei.jobs.assessment.dto.AdminSkillRequest;
import com.rikkei.jobs.assessment.dto.AdminSkillResponse;
import com.rikkei.jobs.assessment.service.AdminSkillService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** NT-12: ADMIN-only CRUD for the skill catalogue (HS-01 skills table). */
@Tag(name = "Admin Skills", description = "ADMIN quản lý danh mục kỹ năng (NT-12)")
@RestController
@RequestMapping("/api/v1/admin/skills")
public class AdminSkillController {

    private final AdminSkillService adminSkillService;

    public AdminSkillController(AdminSkillService adminSkillService) {
        this.adminSkillService = adminSkillService;
    }

    @Operation(
            summary = "Danh sách toàn bộ kỹ năng (kể cả inactive)",
            responses = {
                @ApiResponse(responseCode = "200", description = "Danh sách kỹ năng"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền ADMIN hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping
    public List<AdminSkillResponse> listSkills() {
        return adminSkillService.listSkills();
    }

    @Operation(
            summary = "Thêm kỹ năng mới",
            description =
                    "Mã kỹ năng trùng trả về 409 CONFLICT. Kỹ năng mới mặc định active và xuất hiện ở form JD/hồ sơ.",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Kỹ năng vừa tạo",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                AdminSkillResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền ADMIN hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "Mã kỹ năng đã tồn tại: CONFLICT",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping
    public ResponseEntity<AdminSkillResponse> createSkill(
            @Valid @RequestBody AdminSkillRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminSkillService.createSkill(request));
    }

    @Operation(
            summary = "Sửa kỹ năng",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Kỹ năng sau khi sửa",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                AdminSkillResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy kỹ năng: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền ADMIN hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}")
    public AdminSkillResponse updateSkill(
            @PathVariable Integer id, @Valid @RequestBody AdminSkillRequest request) {
        return adminSkillService.updateSkill(id, request);
    }

    @Operation(
            summary = "Bật/tắt kỹ năng",
            description =
                    "Tắt active: kỹ năng rời danh mục công khai nhưng bằng chứng/điểm cũ còn nguyên.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Kỹ năng sau khi đổi trạng thái",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                AdminSkillResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy kỹ năng: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền ADMIN hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @PatchMapping("/{id}/active")
    public AdminSkillResponse setActive(
            @PathVariable Integer id, @Valid @RequestBody AdminSkillActiveRequest request) {
        return adminSkillService.setActive(id, request.active());
    }

    @Operation(
            summary = "Xoá kỹ năng (chỉ khi chưa có dữ liệu ứng viên)",
            description =
                    "Kỹ năng đã có bằng chứng/điểm trả về 409 SKILL_IN_USE; hãy tắt active thay vì xoá.",
            responses = {
                @ApiResponse(responseCode = "204", description = "Đã xoá kỹ năng"),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền ADMIN hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy kỹ năng: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "409",
                        description = "Kỹ năng đang được dùng: SKILL_IN_USE",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteSkill(@PathVariable Integer id) {
        adminSkillService.deleteSkill(id);
        return ResponseEntity.noContent().build();
    }
}
