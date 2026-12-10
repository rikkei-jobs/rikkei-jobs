package com.rikkei.jobs.learning.controller;

import com.rikkei.jobs.common.dto.ErrorResponse;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.learning.dto.CourseSuggestionsResponse;
import com.rikkei.jobs.learning.dto.EnrollCourseRequest;
import com.rikkei.jobs.learning.dto.EnrollmentDto;
import com.rikkei.jobs.learning.dto.EnrollmentRefreshResponse;
import com.rikkei.jobs.learning.dto.LearningPathResponse;
import com.rikkei.jobs.learning.service.LearningService;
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
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * DT-02 endpoints: supplementary LMS course suggestions for the DT-01 skill gap, enrollment, and
 * progress tracking. Every endpoint is scoped to the authenticated candidate via {@code /me}.
 */
@Tag(
        name = "Learning Enrollment",
        description = "Gợi ý khoá học bổ sung trên LMS, ghi danh và theo dõi tiến độ")
@RestController
@RequestMapping("/api/v1/me")
public class LearningController {

    private final LearningService learningService;

    public LearningController(LearningService learningService) {
        this.learningService = learningService;
    }

    @Operation(
            summary = "Gợi ý khoá học bổ sung theo kỹ năng còn thiếu",
            description =
                    "Dựa trên phân tích khoảng thiếu hụt (DT-01) của mục tiêu đã lưu, trả về mỗi"
                            + " kỹ năng còn thiếu kèm các khoá học LMS được ánh xạ trong"
                            + " skill_course_mappings và phù hợp với bậc năng lực hiện tại. Mỗi"
                            + " khoá học kèm gợi ý nội dung, bậc phù hợp và trạng thái ghi danh"
                            + " hiện tại nếu đã ghi danh.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách khoá học gợi ý theo kỹ năng",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                CourseSuggestionsResponse.class))),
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
    @GetMapping("/course-suggestions")
    public CourseSuggestionsResponse courseSuggestions(
            @AuthenticationPrincipal UserPrincipal user) {
        return learningService.suggestCourses(user.getId());
    }

    @Operation(
            summary = "Danh sách khoá học đã ghi danh",
            description =
                    "Trả về các khoá học bổ sung ứng viên đã ghi danh cùng trạng thái và tiến độ mới nhất.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Danh sách khoá học đã ghi danh, mới nhất trước"),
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
    @GetMapping("/enrollments")
    public List<EnrollmentDto> enrollments(@AuthenticationPrincipal UserPrincipal user) {
        return learningService.listEnrollments(user.getId());
    }

    @Operation(
            summary = "Ghi danh một khoá học bổ sung",
            description =
                    "Ghi danh ứng viên vào khoá học LMS thuộc một kỹ năng còn thiếu. Khoá học phải"
                            + " tồn tại trong skill_course_mappings của kỹ năng đó. Ghi danh trùng trả"
                            + " về 409 ALREADY_ENROLLED. Khi LMS lỗi, không có bản ghi nào được lưu.",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Ghi danh thành công",
                        content = @Content(schema = @Schema(implementation = EnrollmentDto.class))),
                @ApiResponse(
                        responseCode = "400",
                        description =
                                "Dữ liệu không hợp lệ hoặc khoá học không thuộc kỹ năng:"
                                        + " VALIDATION_ERROR",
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
                        description = "Đã ghi danh khoá học này: ALREADY_ENROLLED",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
                @ApiResponse(
                        responseCode = "503",
                        description = "Hệ thống LMS không khả dụng: EXTERNAL_UNAVAILABLE",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping("/enrollments")
    public ResponseEntity<EnrollmentDto> enroll(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody EnrollCourseRequest request) {
        EnrollmentDto created = learningService.enroll(user.getId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @Operation(
            summary = "Cập nhật tiến độ khoá học từ LMS",
            description =
                    "Gọi LMS để lấy tiến độ và điểm của các khoá học đã ghi danh. Khoá học vừa"
                            + " hoàn thành sẽ được ghi nhận minh chứng năng lực đã xác thực theo điểm"
                            + " khoá học, sau đó tính lại điểm kỹ năng và trả về chênh lệch điểm.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Kết quả cập nhật tiến độ",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                EnrollmentRefreshResponse.class))),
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
                        responseCode = "503",
                        description = "Hệ thống LMS không khả dụng: EXTERNAL_UNAVAILABLE",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping("/enrollments/refresh")
    public EnrollmentRefreshResponse refresh(@AuthenticationPrincipal UserPrincipal user) {
        return learningService.refresh(user.getId());
    }

    @Operation(
            summary = "Sinh lộ trình học bổ sung từ khoảng thiếu hụt",
            description =
                    "Sinh lộ trình có thứ tự từ kết quả phân tích khoảng thiếu hụt (DT-01) và gợi ý"
                            + " khoá học (DT-02): kỹ năng bắt buộc trước, thiếu nhiều trước, mỗi kỹ"
                            + " năng tối đa hai khoá học. Lộ trình đang hoạt động trước đó chuyển"
                            + " sang ARCHIVED. Chưa chọn mục tiêu trả về 404 NOT_FOUND.",
            responses = {
                @ApiResponse(
                        responseCode = "201",
                        description = "Lộ trình vừa sinh",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                LearningPathResponse.class))),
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
                        description = "Chưa chọn mục tiêu nghề nghiệp: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @PostMapping("/learning-path")
    public ResponseEntity<LearningPathResponse> generateLearningPath(
            @AuthenticationPrincipal UserPrincipal user) {
        LearningPathResponse created = learningService.generateLearningPath(user.getId());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @Operation(
            summary = "Lộ trình học bổ sung hiện tại và tiến độ",
            description =
                    "Trả về lộ trình ACTIVE kèm các bước theo thứ tự, phần trăm hoàn thành và mức"
                            + " sẵn sàng hiện tại so với lúc tạo. Chưa có lộ trình trả về 404"
                            + " NOT_FOUND.",
            responses = {
                @ApiResponse(
                        responseCode = "200",
                        description = "Lộ trình hiện tại",
                        content =
                                @Content(
                                        schema =
                                                @Schema(
                                                        implementation =
                                                                LearningPathResponse.class))),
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
                        description = "Chưa có lộ trình học bổ sung: NOT_FOUND",
                        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
            })
    @SecurityRequirement(name = "bearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    @GetMapping("/learning-path")
    public LearningPathResponse learningPath(@AuthenticationPrincipal UserPrincipal user) {
        return learningService.getLearningPath(user.getId());
    }
}
