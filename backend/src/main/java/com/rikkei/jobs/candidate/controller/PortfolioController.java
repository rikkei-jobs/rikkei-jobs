package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.PortfolioProjectRequest;
import com.rikkei.jobs.candidate.dto.PortfolioProjectResponse;
import com.rikkei.jobs.candidate.service.CandidateFileValidator;
import com.rikkei.jobs.candidate.service.CandidateFileValidator.ValidatedFile;
import com.rikkei.jobs.candidate.service.PortfolioService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** HS-03 portfolio endpoints. */
@Tag(name = "Candidate Portfolio", description = "Portfolio: dự án thực tập IOC và dự án cá nhân")
@Validated
@RestController
@RequestMapping("/api/v1/profiles")
public class PortfolioController {

    private final PortfolioService portfolioService;
    private final CandidateFileValidator fileValidator;

    public PortfolioController(
            PortfolioService portfolioService, CandidateFileValidator fileValidator) {
        this.portfolioService = portfolioService;
        this.fileValidator = fileValidator;
    }

    @Operation(
            summary = "Portfolio của tôi",
            description = "Trả về toàn bộ dự án của ứng viên, gồm cả dự án đang ẩn.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách dự án",
                        content =
                                @Content(
                                        array =
                                                @ArraySchema(
                                                        schema =
                                                                @Schema(
                                                                        implementation =
                                                                                PortfolioProjectResponse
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
    @GetMapping("/me/portfolio")
    public List<PortfolioProjectResponse> myPortfolio(@AuthenticationPrincipal UserPrincipal user) {
        return portfolioService.listMine(user.getId());
    }

    @Operation(
            summary = "Portfolio của một ứng viên",
            description =
                    "Ứng viên chỉ xem được portfolio của chính mình. Nhà tuyển dụng chỉ xem được dự"
                            + " án đang hiển thị của hồ sơ đã công khai; trường hợp khác trả 404.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách dự án đang hiển thị",
                        content =
                                @Content(
                                        array =
                                                @ArraySchema(
                                                        schema =
                                                                @Schema(
                                                                        implementation =
                                                                                PortfolioProjectResponse
                                                                                        .class)))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Không có quyền CANDIDATE/HR hoặc yêu cầu đổi mật khẩu: FORBIDDEN,"
                                        + " MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy hồ sơ hoặc hồ sơ chưa công khai: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasAnyRole('CANDIDATE', 'HR')")
    @GetMapping("/{userId}/portfolio")
    public List<PortfolioProjectResponse> portfolioOf(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long userId) {
        return portfolioService.listOf(user.getId(), user.getRoleName(), userId);
    }

    @Operation(
            summary = "Thêm dự án cá nhân",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Dự án vừa tạo",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                PortfolioProjectResponse.class))),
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
    @PostMapping("/me/portfolio")
    public ResponseEntity<PortfolioProjectResponse> create(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody PortfolioProjectRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(portfolioService.create(user.getId(), request));
    }

    @Operation(
            summary = "Cập nhật dự án",
            description =
                    "Dự án cá nhân cho sửa toàn bộ. Dự án IOC chỉ nhận vai trò, mô tả và trạng thái"
                            + " hiển thị; các trường đã xác thực giữ nguyên.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Dự án sau khi cập nhật",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                PortfolioProjectResponse.class))),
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
                        responseCode = "400",
                        description = "Dữ liệu không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy dự án: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PutMapping("/me/portfolio/{id}")
    public PortfolioProjectResponse update(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @Valid @RequestBody PortfolioProjectRequest request) {
        return portfolioService.update(user.getId(), id, request);
    }

    @Operation(
            summary = "Xoá dự án cá nhân",
            description = "Dự án thực tập IOC không thể xoá và trả 400 VALIDATION_ERROR.",
            responses = {
                @ApiResponse(responseCode = "204", description = "Đã xoá dự án"),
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
                        responseCode = "400",
                        description = "Dự án IOC không thể xoá: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy dự án: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @DeleteMapping("/me/portfolio/{id}")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        portfolioService.delete(user.getId(), id);
        return ResponseEntity.noContent().build();
    }

    @Operation(
            summary = "Đổi thứ tự dự án",
            description =
                    "Payload phải liệt kê đúng toàn bộ id dự án của ứng viên, theo thứ tự mới.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách dự án theo thứ tự mới",
                        content =
                                @Content(
                                        array =
                                                @ArraySchema(
                                                        schema =
                                                                @Schema(
                                                                        implementation =
                                                                                PortfolioProjectResponse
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
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Danh sách thứ tự không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PutMapping("/me/portfolio/order")
    public List<PortfolioProjectResponse> reorder(
            @AuthenticationPrincipal UserPrincipal user, @RequestBody List<Long> ids) {
        return portfolioService.reorder(user.getId(), ids);
    }

    @Operation(
            summary = "Thêm ảnh cho dự án",
            description =
                    "Chỉ nhận ảnh JPG hoặc PNG tối đa 5 MB, tối đa 6 ảnh mỗi dự án. Loại tệp được"
                            + " xác định từ nội dung.",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Dự án kèm ảnh mới",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                PortfolioProjectResponse.class))),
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
                        responseCode = "400",
                        description = "Tệp không phải ảnh hoặc đã đủ 6 ảnh: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy dự án: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "413",
                        description = "Ảnh vượt quá 5 MB: PAYLOAD_TOO_LARGE",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping(value = "/me/portfolio/{id}/media", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<PortfolioProjectResponse> addMedia(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @Parameter(
                            description = "Ảnh JPG hoặc PNG tối đa 5 MB",
                            required = true,
                            content =
                                    @Content(
                                            mediaType = MediaType.MULTIPART_FORM_DATA_VALUE,
                                            schema = @Schema(type = "string", format = "binary")))
                    @RequestPart("file")
                    MultipartFile file,
            @RequestParam(required = false) @Size(max = 255, message = "Chú thích tối đa 255 ký tự")
                    String caption) {
        ValidatedFile validated = fileValidator.validate(file);
        String originalFilename =
                file.getOriginalFilename() == null ? "portfolio-image" : file.getOriginalFilename();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        portfolioService.addImage(
                                user.getId(), id, originalFilename, validated, caption));
    }

    @Operation(
            summary = "Xoá ảnh dự án",
            description = "Chỉ chủ dự án được xoá ảnh, kể cả dự án IOC. Xoá cả tệp đã tải lên.",
            responses = {
                @ApiResponse(responseCode = "204", description = "Đã xoá ảnh"),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = "Yêu cầu CANDIDATE: FORBIDDEN, MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy dự án hoặc ảnh: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @DeleteMapping("/me/portfolio/{id}/media/{mediaId}")
    public ResponseEntity<Void> deleteMedia(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @PathVariable Long mediaId) {
        portfolioService.deleteImage(user.getId(), id, mediaId);
        return ResponseEntity.noContent().build();
    }

    @Operation(
            summary = "Đổi thứ tự ảnh dự án",
            description =
                    "Payload phải liệt kê đúng toàn bộ id ảnh của dự án. Ảnh đầu tiên là ảnh bìa.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Dự án với thứ tự ảnh mới",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                PortfolioProjectResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Danh sách thứ tự không hợp lệ: VALIDATION_ERROR",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description = "Yêu cầu CANDIDATE: FORBIDDEN, MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Không tìm thấy dự án: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PutMapping("/me/portfolio/{id}/media/order")
    public PortfolioProjectResponse reorderMedia(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @RequestBody List<Long> ids) {
        return portfolioService.reorderImages(user.getId(), id, ids);
    }
}
