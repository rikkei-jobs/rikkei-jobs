package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.CreateCvRequest;
import com.rikkei.jobs.candidate.dto.CvContentResponse;
import com.rikkei.jobs.candidate.dto.CvResponse;
import com.rikkei.jobs.candidate.dto.UpdateCvRequest;
import com.rikkei.jobs.candidate.dto.UpdateCvSectionsRequest;
import com.rikkei.jobs.candidate.service.CvService;
import com.rikkei.jobs.candidate.service.CvService.CvPdfExport;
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
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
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
 * HS-04 "CV của tôi" endpoints. CVs are assembled from the live profile at every preview/export;
 * the stored row only keeps the candidate's selection.
 */
@Tag(
        name = "Candidate CV",
        description = "CV của tôi: danh sách CV, chọn mục từ hồ sơ, xuất PDF có QR")
@RestController
@RequestMapping("/api/v1/cvs")
public class CvController {

    private final CvService cvService;

    public CvController(CvService cvService) {
        this.cvService = cvService;
    }

    @Operation(
            summary = "Danh sách CV của tôi",
            description = "Trả về tối đa 5 CV của ứng viên đang đăng nhập, kèm lựa chọn từng mục.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách CV",
                        content =
                                @Content(
                                        array =
                                                @ArraySchema(
                                                        schema =
                                                                @Schema(
                                                                        implementation =
                                                                                CvResponse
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
    @GetMapping
    public List<CvResponse> list(@AuthenticationPrincipal UserPrincipal user) {
        return cvService.listMine(user.getId());
    }

    @Operation(
            summary = "Tạo CV mới",
            description =
                    "Tạo CV theo mẫu Rikkei gắn với một vị trí ứng tuyển. Tối đa 5 CV mỗi ứng viên;"
                            + " CV thứ 6 trả 409 CV_LIMIT_REACHED.",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Đã tạo CV",
                        content = @Content(schema = @Schema(implementation = CvResponse.class))),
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
                        responseCode = "409",
                        description = "Đã đạt giới hạn 5 CV: CV_LIMIT_REACHED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping
    public ResponseEntity<CvResponse> create(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody CreateCvRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(cvService.create(user.getId(), request));
    }

    @Operation(
            summary = "Chi tiết một CV",
            description = "CV của chính ứng viên; CV của người khác hoặc không tồn tại trả 404.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "CV kèm lựa chọn từng mục",
                        content = @Content(schema = @Schema(implementation = CvResponse.class))),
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
                        description = "Không tìm thấy CV: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping("/{id}")
    public CvResponse get(@AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        return cvService.getMine(user.getId(), id);
    }

    @Operation(
            summary = "Đổi tên hoặc vị trí của CV",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "CV sau khi cập nhật",
                        content = @Content(schema = @Schema(implementation = CvResponse.class))),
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
                        description = "Không tìm thấy CV: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PutMapping("/{id}")
    public CvResponse update(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @Valid @RequestBody UpdateCvRequest request) {
        return cvService.update(user.getId(), id, request);
    }

    @Operation(
            summary = "Xoá CV",
            responses = {
                @ApiResponse(responseCode = "204", description = "Đã xoá CV"),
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
                        description = "Không tìm thấy CV: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        cvService.delete(user.getId(), id);
        return ResponseEntity.noContent().build();
    }

    @Operation(
            summary = "Cập nhật lựa chọn mục của CV",
            description =
                    "Thay toàn bộ danh sách mục: thứ tự hiển thị, bật/tắt từng mục và danh sách"
                            + " mã mục được chọn. Danh sách mã rỗng nghĩa là lấy toàn bộ mục.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "CV sau khi cập nhật",
                        content = @Content(schema = @Schema(implementation = CvResponse.class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Mục CV không hợp lệ: VALIDATION_ERROR",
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
                        description = "Không tìm thấy CV: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PutMapping("/{id}/sections")
    public CvResponse updateSections(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable Long id,
            @Valid @RequestBody UpdateCvSectionsRequest request) {
        return cvService.replaceSections(user.getId(), id, request);
    }

    @Operation(
            summary = "Xem trước nội dung CV",
            description =
                    "Dựng nội dung CV từ hồ sơ hiện tại (kỹ năng đã xác thực và kỹ năng tự khai,"
                            + " học vấn, chứng chỉ, dự án, thực tập IOC) theo các mục đã chọn.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Nội dung CV",
                        content =
                                @Content(
                                        schema =
                                                @Schema(implementation = CvContentResponse.class))),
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
                        description = "Không tìm thấy CV: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping("/{id}/preview")
    public CvContentResponse preview(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        return cvService.preview(user.getId(), id);
    }

    @Operation(
            summary = "Danh mục mục hồ sơ để chọn vào CV",
            description =
                    "Trả toàn bộ mục hồ sơ hiện có (kỹ năng, học vấn, chứng chỉ, dự án, thực tập"
                            + " IOC) kèm mã định danh, bất kể CV đã chọn mục nào, để giao diện dựng"
                            + " danh sách chọn bên trái.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh mục mục hồ sơ",
                        content =
                                @Content(
                                        schema =
                                                @Schema(implementation = CvContentResponse.class))),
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
                        description = "Không tìm thấy CV: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping("/{id}/catalog")
    public CvContentResponse catalog(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        return cvService.catalog(user.getId(), id);
    }

    @Operation(
            summary = "Tải PDF CV (mẫu Rikkei, kèm mã QR)",
            description =
                    "Trả về tệp PDF dựng từ hồ sơ tại thời điểm tải: tiêu đề Rikkei, phông chữ hỗ trợ"
                            + " tiếng Việt và mã QR trỏ tới trang hồ sơ công khai /p/{publicToken}.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Tệp PDF CV",
                        content = @Content(mediaType = MediaType.APPLICATION_PDF_VALUE)),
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
                        description = "Không tìm thấy CV: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping("/{id}/pdf")
    public ResponseEntity<ByteArrayResource> downloadPdf(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        CvPdfExport export = cvService.exportPdf(user.getId(), id);
        byte[] content = export.content();
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment()
                                .filename(safeFilename(export.filename()), StandardCharsets.UTF_8)
                                .build()
                                .toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store, no-cache, must-revalidate")
                .header("X-Content-Type-Options", "nosniff")
                .contentLength(content.length)
                .body(new ByteArrayResource(content));
    }

    private static String safeFilename(String filename) {
        if (filename == null || filename.isBlank()) {
            return "cv.pdf";
        }
        String cleaned =
                filename.replace('\\', '/')
                        .substring(filename.replace('\\', '/').lastIndexOf('/') + 1)
                        .replaceAll("[\\p{Cntrl}\";]+", "_");
        return cleaned.toLowerCase(Locale.ROOT).endsWith(".pdf") ? cleaned : cleaned + ".pdf";
    }
}
