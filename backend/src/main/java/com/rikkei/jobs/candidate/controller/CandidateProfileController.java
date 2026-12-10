package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.CandidateProfileResponse;
import com.rikkei.jobs.candidate.dto.CertificateRequest;
import com.rikkei.jobs.candidate.dto.CertificateResponse;
import com.rikkei.jobs.candidate.dto.EducationRequest;
import com.rikkei.jobs.candidate.dto.EducationResponse;
import com.rikkei.jobs.candidate.dto.SelfSkillRequest;
import com.rikkei.jobs.candidate.dto.SkillProfileItemDto;
import com.rikkei.jobs.candidate.dto.UpdateProfileRequest;
import com.rikkei.jobs.candidate.service.CandidateProfileService;
import com.rikkei.jobs.candidate.service.CertificateService;
import com.rikkei.jobs.candidate.service.EducationService;
import com.rikkei.jobs.candidate.service.SelfSkillService;
import com.rikkei.jobs.candidate.service.SkillProfileService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.ArraySchema;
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
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * HS-02 "Hồ sơ của tôi" endpoints. All routes are self-service for the authenticated CANDIDATE;
 * LMS-owned fields (program, class code, course name) are returned read-only.
 */
@Tag(name = "Candidate Profile", description = "Hồ sơ của tôi: thông tin, học vấn, chứng chỉ")
@RestController
@RequestMapping("/api/v1/profiles/me")
public class CandidateProfileController {

    private final CandidateProfileService profileService;
    private final EducationService educationService;
    private final CertificateService certificateService;
    private final SelfSkillService selfSkillService;
    private final SkillProfileService skillProfileService;

    public CandidateProfileController(
            CandidateProfileService profileService,
            EducationService educationService,
            CertificateService certificateService,
            SelfSkillService selfSkillService,
            SkillProfileService skillProfileService) {
        this.profileService = profileService;
        this.educationService = educationService;
        this.certificateService = certificateService;
        this.selfSkillService = selfSkillService;
        this.skillProfileService = skillProfileService;
    }

    @Operation(
            summary = "Lấy hồ sơ của tôi",
            description =
                    "Lần truy cập đầu tiên tự tạo hồ sơ từ dữ liệu LMS (họ tên, email, hệ, lớp,"
                            + " khoá). Các trường lấy từ LMS chỉ đọc.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Hồ sơ ứng viên",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                CandidateProfileResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping
    public CandidateProfileResponse getMyProfile(@AuthenticationPrincipal UserPrincipal user) {
        return profileService.getOrBootstrap(user.getId());
    }

    @Operation(
            summary = "Cập nhật hồ sơ của tôi",
            description =
                    "Chỉ cập nhật các trường cá nhân. Hệ, lớp và khoá lấy từ LMS bị bỏ qua nếu"
                            + " client gửi lên vì chúng không nằm trong payload cập nhật.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Hồ sơ sau khi cập nhật",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                CandidateProfileResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PutMapping
    public CandidateProfileResponse updateMyProfile(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody UpdateProfileRequest request) {
        return profileService.update(user.getId(), request);
    }

    @Operation(
            summary = "Danh sách học vấn của tôi",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách học vấn",
                        content =
                                @Content(
                                        array =
                                                @ArraySchema(
                                                        schema =
                                                                @Schema(
                                                                        implementation =
                                                                                EducationResponse
                                                                                        .class)))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping("/educations")
    public List<EducationResponse> listEducations(@AuthenticationPrincipal UserPrincipal user) {
        return educationService.list(user.getId());
    }

    @Operation(
            summary = "Thêm học vấn",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Học vấn vừa tạo",
                        content =
                                @Content(
                                        schema =
                                                @Schema(implementation = EducationResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping("/educations")
    public ResponseEntity<EducationResponse> createEducation(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody EducationRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(educationService.create(user.getId(), request));
    }

    @Operation(
            summary = "Cập nhật học vấn",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Học vấn sau khi cập nhật",
                        content =
                                @Content(
                                        schema =
                                                @Schema(implementation = EducationResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy học vấn: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PutMapping("/educations/{id}")
    public EducationResponse updateEducation(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @Valid @RequestBody EducationRequest request) {
        return educationService.update(user.getId(), id, request);
    }

    @Operation(
            summary = "Xoá học vấn",
            responses = {
                @ApiResponse(responseCode = "204", description = "Đã xoá học vấn"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy học vấn: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @DeleteMapping("/educations/{id}")
    public ResponseEntity<Void> deleteEducation(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        educationService.delete(user.getId(), id);
        return ResponseEntity.noContent().build();
    }

    @Operation(
            summary = "Danh sách chứng chỉ của tôi",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách chứng chỉ",
                        content =
                                @Content(
                                        array =
                                                @ArraySchema(
                                                        schema =
                                                                @Schema(
                                                                        implementation =
                                                                                CertificateResponse
                                                                                        .class)))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping("/certificates")
    public List<CertificateResponse> listCertificates(@AuthenticationPrincipal UserPrincipal user) {
        return certificateService.list(user.getId());
    }

    @Operation(
            summary = "Thêm chứng chỉ",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Chứng chỉ vừa tạo",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                CertificateResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping("/certificates")
    public ResponseEntity<CertificateResponse> createCertificate(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody CertificateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(certificateService.create(user.getId(), request));
    }

    @Operation(
            summary = "Cập nhật chứng chỉ",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Chứng chỉ sau khi cập nhật",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                CertificateResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy chứng chỉ: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PutMapping("/certificates/{id}")
    public CertificateResponse updateCertificate(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @Valid @RequestBody CertificateRequest request) {
        return certificateService.update(user.getId(), id, request);
    }

    @Operation(
            summary = "Xoá chứng chỉ",
            responses = {
                @ApiResponse(responseCode = "204", description = "Đã xoá chứng chỉ"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy chứng chỉ: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @DeleteMapping("/certificates/{id}")
    public ResponseEntity<Void> deleteCertificate(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        certificateService.delete(user.getId(), id);
        return ResponseEntity.noContent().build();
    }

    @Operation(
            summary = "Cập nhật kỹ năng tự đánh giá",
            description =
                    "Thay thế toàn bộ kỹ năng tự khai (source = SELF, verified = false) rồi tính lại"
                            + " điểm. Kỹ năng đã xác thực không bị ảnh hưởng.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Hồ sơ kỹ năng sau khi cập nhật",
                        content =
                                @Content(
                                        array =
                                                @ArraySchema(
                                                        schema =
                                                                @Schema(
                                                                        implementation =
                                                                                SkillProfileItemDto
                                                                                        .class)))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PutMapping("/self-skills")
    public List<SkillProfileItemDto> updateSelfSkills(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody List<SelfSkillRequest> requests) {
        selfSkillService.replaceSelfSkills(user.getId(), requests);
        return skillProfileService.getSkills(user.getId(), user.getRoleName(), user.getId());
    }
}
