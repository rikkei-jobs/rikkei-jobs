package com.rikkei.jobs.assessment.controller;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.common.dto.ErrorResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Authenticated read-only endpoint for listing the 20 standard skills in the catalogue. */
@Tag(name = "Skills", description = "Danh mục kỹ năng chuẩn dùng cho JD và đánh giá năng lực")
@RestController
@RequestMapping("/api/v1/skills")
public class SkillCatalogController {

    private final SkillCatalogService skillCatalogService;

    public SkillCatalogController(SkillCatalogService skillCatalogService) {
        this.skillCatalogService = skillCatalogService;
    }

    @Operation(
            summary = "Danh sách danh mục kỹ năng chuẩn",
            description =
                    "Chính sách authenticated-any (D6): trả về toàn bộ danh mục kỹ năng sắp xếp"
                            + " theo id tăng dần cho mọi vai trò đã đăng nhập.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách kỹ năng chuẩn",
                        content =
                                @Content(
                                        array =
                                                @ArraySchema(
                                                        schema =
                                                                @Schema(
                                                                        implementation =
                                                                                SkillDto.class)))),
                @ApiResponse(
                        responseCode = "401",
                        description = "Chưa xác thực tài khoản: UNAUTHORIZED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "403",
                        description =
                                "Yêu cầu đổi mật khẩu trước khi tiếp tục: MUST_CHANGE_PASSWORD",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("isAuthenticated()")
    @GetMapping
    public List<SkillDto> listSkills() {
        return skillCatalogService.findAll();
    }
}
