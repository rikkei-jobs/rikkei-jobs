package com.rikkei.jobs.candidate.controller;

import com.rikkei.jobs.candidate.dto.PublicProfileResponse;
import com.rikkei.jobs.candidate.service.PublicProfileService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public page behind the QR code printed on an exported CV (HS-04). The link is public by design;
 * the response only carries verified data, and says the profile is not public otherwise.
 */
@Tag(
        name = "Public Profile",
        description = "Trang hồ sơ công khai truy cập qua mã QR trên CV đã xuất")
@RestController
@RequestMapping("/api/v1/public/profiles")
public class PublicProfileController {

    private final PublicProfileService publicProfileService;

    public PublicProfileController(PublicProfileService publicProfileService) {
        this.publicProfileService = publicProfileService;
    }

    @Operation(
            summary = "Trang hồ sơ công khai từ mã QR",
            description =
                    "Trả hồ sơ đã xác thực (kỹ năng đã xác thực, thực tập IOC) khi hồ sơ ứng viên đang"
                            + " công khai. Nếu ứng viên đã tắt công khai, trả publicVisible=false để"
                            + " trang hiển thị \"Hồ sơ không công khai\".",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description =
                                "Hồ sơ công khai, hoặc publicVisible=false khi ứng viên đã tắt công khai",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                PublicProfileResponse.class))),
                @ApiResponse(
                        responseCode = "404",
                        description = "Mã công khai không tồn tại: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "429",
                        description = "Vượt quá giới hạn tần suất truy cập: RATE_LIMITED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @GetMapping("/{publicToken}")
    public PublicProfileResponse byToken(@PathVariable String publicToken) {
        return publicProfileService.byToken(publicToken);
    }
}
