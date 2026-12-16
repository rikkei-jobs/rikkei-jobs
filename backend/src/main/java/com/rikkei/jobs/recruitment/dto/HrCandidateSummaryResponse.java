package com.rikkei.jobs.recruitment.dto;

import com.rikkei.jobs.candidate.dto.CandidateSkillScoreDto;
import com.rikkei.jobs.recruitment.model.ContactAccessVia;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/**
 * HR view of a candidate summary/detail with backend-enforced UT-03 contact masking ({@code email}
 * and {@code phone} are always {@code null} until revealed via {@code GET
 * /api/v1/candidates/{userId}/contact}).
 */
@Schema(
        description =
                "Thông tin ứng viên cho HR với trạng thái che/mở liên hệ theo UT-03 (email và phone bị che tại Backend nếu chưa đủ điều kiện)")
public record HrCandidateSummaryResponse(
        @Schema(description = "ID ứng viên", example = "2") Long userId,
        @Schema(description = "Họ tên ứng viên", example = "Trần Thị Bình") String fullName,
        @Schema(
                        description =
                                "Email ứng viên (luôn null trong kết quả tìm kiếm/chưa mở liên hệ; mở qua GET /candidates/{userId}/contact)",
                        nullable = true)
                String email,
        @Schema(
                        description =
                                "Số điện thoại ứng viên (luôn null trong kết quả tìm kiếm/chưa mở liên hệ; mở qua GET /candidates/{userId}/contact)",
                        nullable = true)
                String phone,
        @Schema(description = "Tiêu đề nghề nghiệp", example = "Lập trình viên Frontend")
                String headline,
        @Schema(description = "Tóm tắt giới thiệu bản thân") String summary,
        @Schema(description = "Chương trình đào tạo", example = "Kỹ sư phần mềm") String program,
        @Schema(description = "Mã lớp", example = "KS25-CNTT2") String classCode,
        @Schema(description = "Khóa học", example = "K25") String courseName,
        @Schema(description = "Ảnh đại diện") String avatarUrl,
        @Schema(description = "Hồ sơ công khai được duyệt hay không", example = "true")
                boolean visibleToRecruiters,
        @Schema(
                        description =
                                "Kết quả hàm canSeeContact(companyId, userId): HR có đủ điều kiện gọi GET /contact hay không",
                        example = "false")
                boolean canSeeContact,
        @Schema(description = "Căn cứ mở liên hệ nếu đủ điều kiện", nullable = true)
                ContactAccessVia accessVia,
        @Schema(
                        description =
                                "Yêu cầu mở liên hệ gần nhất của doanh nghiệp HR với ứng viên này (nếu có)",
                        nullable = true)
                ContactRequestResponse latestContactRequest,
        @Schema(description = "Danh sách kỹ năng đã xác thực của ứng viên")
                List<CandidateSkillScoreDto> verifiedSkills) {

    public HrCandidateSummaryResponse {
        verifiedSkills = verifiedSkills == null ? List.of() : List.copyOf(verifiedSkills);
    }
}
