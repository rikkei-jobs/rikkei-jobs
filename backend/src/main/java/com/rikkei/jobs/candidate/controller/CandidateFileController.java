package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.service.CandidateFileService;
import com.rikkei.jobs.candidate.service.CandidateFileValidator;
import com.rikkei.jobs.candidate.service.CandidateFileValidator.ValidatedFile;
import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** HS-02 file upload/serve endpoints for candidate certificate attachments. */
@Tag(name = "Candidate Files", description = "Tệp đính kèm hồ sơ ứng viên")
@RestController
@RequestMapping("/api/v1/files")
public class CandidateFileController {

    private final CandidateFileValidator validator;
    private final CandidateFileService fileService;

    public CandidateFileController(
            CandidateFileValidator validator, CandidateFileService fileService) {
        this.validator = validator;
        this.fileService = fileService;
    }

    @Operation(
            summary = "Tải tệp lên",
            description =
                    "Chỉ nhận PDF, JPG hoặc PNG tối đa 5 MB. Loại tệp được xác định từ nội dung"
                            + " (magic bytes), không dựa vào phần mở rộng.",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Tệp đã lưu và đường dẫn tải lại",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                CandidateFileService.StoredFile
                                                                        .class))),
                @ApiResponse(
                        responseCode = "400",
                        description = "Định dạng tệp không hợp lệ: VALIDATION_ERROR",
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
                        responseCode = "413",
                        description = "Dung lượng tệp vượt quá 5 MB: PAYLOAD_TOO_LARGE",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CandidateFileService.StoredFile> upload(
            @AuthenticationPrincipal UserPrincipal user,
            @Parameter(
                            description = "Tệp PDF, JPG hoặc PNG tối đa 5 MB",
                            required = true,
                            content =
                                    @Content(
                                            mediaType = MediaType.MULTIPART_FORM_DATA_VALUE,
                                            schema = @Schema(type = "string", format = "binary")))
                    @RequestPart("file")
                    MultipartFile file) {
        ValidatedFile validated = validator.validate(file);
        String originalFilename =
                file.getOriginalFilename() == null ? "upload" : file.getOriginalFilename();
        return ResponseEntity.status(201)
                .body(fileService.store(user.getId(), originalFilename, validated));
    }

    @Operation(
            summary = "Tải tệp đã lưu",
            description =
                    "Chủ sở hữu tệp luôn tải được. HR chỉ tải được tệp của ứng viên đang công khai"
                            + " hồ sơ; mọi trường hợp không được phép trả 404 NOT_FOUND.",
            responses = {
                @ApiResponse(responseCode = "200", description = "Nội dung tệp"),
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
                        description = "Không tìm thấy tệp: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasAnyRole('CANDIDATE','HR')")
    @GetMapping("/{id}")
    public ResponseEntity<byte[]> download(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        CandidateFileService.DownloadableFile file =
                fileService.load(user.getId(), user.getRoleName(), id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.contentType()))
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline().filename(file.filename()).build().toString())
                .body(file.data());
    }
}
