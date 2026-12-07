package com.rikkei.jobs.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.rikkei.jobs.ai.dto.AiDraftWarning;
import com.rikkei.jobs.ai.dto.AiJobSkill;
import com.rikkei.jobs.ai.dto.CvAiPromptContext;
import com.rikkei.jobs.ai.service.AiFabricationValidator;
import com.rikkei.jobs.candidate.dto.CvAiSnapshot;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("AI-02 fabrication validator")
class AiFabricationValidatorTest {

    private final AiFabricationValidator validator = new AiFabricationValidator();

    private static final CvAiSnapshot SUMMARY_SNAPSHOT =
            new CvAiSnapshot(
                    1L,
                    "SUMMARY",
                    null,
                    "Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot.",
                    "Lập trình viên Backend",
                    "Java Backend Fresher",
                    List.of(
                            new CvAiSnapshot.Skill("JAVA", "Lập trình Java", 85, "ADVANCED", true),
                            new CvAiSnapshot.Skill(
                                    "SPRING_BOOT", "Framework Spring Boot", 75, "ADVANCED", true),
                            new CvAiSnapshot.Skill(
                                    "SQL", "Cơ sở dữ liệu & SQL", 80, "ADVANCED", true),
                            new CvAiSnapshot.Skill(
                                    "REST_API", "Thiết kế API RESTful", 70, "ADVANCED", true)),
                    List.of("Đại học Rikkei - Kỹ thuật phần mềm"),
                    List.of(),
                    List.of(),
                    null);

    @Test
    @DisplayName("mock text with Kubernetes and 30% yields exactly one warning per fabricated fact")
    void flagsFabricatedTechAndNumber() {
        String output =
                "Lập trình viên Backend với nền tảng Java, Spring Boot và SQL vững chắc, đã xây dựng"
                        + " REST API và phối hợp tốt trong nhóm phát triển. Thành thạo triển khai"
                        + " Kubernetes cho hệ thống lớn, giúp rút ngắn 30% thời gian phản hồi.";

        List<AiDraftWarning> warnings =
                validator.validate(output, new CvAiPromptContext(SUMMARY_SNAPSHOT, List.of()));

        assertEquals(2, warnings.size());
        assertEquals(
                new AiDraftWarning(AiDraftWarning.KIND_UNSUPPORTED_CLAIM, "Kubernetes"),
                warnings.get(0));
        assertEquals(new AiDraftWarning(AiDraftWarning.KIND_NUMERIC_CLAIM, "30"), warnings.get(1));
    }

    @Test
    @DisplayName("text built only from snapshot facts produces no warnings")
    void acceptsSupportedFacts() {
        String output =
                "Lập trình viên Backend với nền tảng Java, Spring Boot, SQL và REST API, đang học"
                        + " Kỹ thuật phần mềm tại Đại học Rikkei.";

        assertTrue(
                validator
                        .validate(output, new CvAiPromptContext(SUMMARY_SNAPSHOT, List.of()))
                        .isEmpty());
    }

    @Test
    @DisplayName("a JD skill lets the output mention it without warnings")
    void jobSkillsExtendTheAllowlist() {
        String output = "Ứng viên có nền tảng Java và Docker cho vị trí Backend Engineer.";
        CvAiPromptContext withoutJob = new CvAiPromptContext(SUMMARY_SNAPSHOT, List.of());
        assertEquals(
                List.of(new AiDraftWarning(AiDraftWarning.KIND_UNSUPPORTED_CLAIM, "Docker")),
                validator.validate(output, withoutJob));

        CvAiPromptContext withJob =
                new CvAiPromptContext(
                        SUMMARY_SNAPSHOT,
                        List.of(new AiJobSkill("DOCKER", "Docker & Container", 60, true)));
        assertTrue(validator.validate(output, withJob).isEmpty());
    }

    @Test
    @DisplayName("numbers that exist in the snapshot are not flagged")
    void keepsNumbersPresentInTheInput() {
        CvAiSnapshot snapshotWithGpa =
                new CvAiSnapshot(
                        1L,
                        "SUMMARY",
                        null,
                        null,
                        "Lập trình viên Backend",
                        "Java Backend Fresher",
                        List.of(new CvAiSnapshot.Skill("JAVA", "Lập trình Java", 85, null, true)),
                        List.of("GPA 3.45"),
                        List.of(),
                        List.of(),
                        null);
        String output = "Tôi đạt GPA 3.45 khi học Java với điểm 85.";
        assertTrue(
                validator
                        .validate(output, new CvAiPromptContext(snapshotWithGpa, List.of()))
                        .isEmpty());
    }

    @Test
    @DisplayName("project facts support the project description and unsupported ones are flagged")
    void validatesProjectSection() {
        CvAiSnapshot projectSnapshot =
                new CvAiSnapshot(
                        1L,
                        "PROJECT",
                        7L,
                        "Ứng dụng web giúp sinh viên theo dõi chi tiêu hằng tháng.",
                        "Lập trình viên Backend",
                        "Frontend ReactJS Fresher",
                        List.of(),
                        List.of(),
                        List.of(),
                        List.of(),
                        new CvAiSnapshot.Project(
                                7L,
                                "Ứng dụng quản lý chi tiêu",
                                "Fullstack Developer",
                                "React, TypeScript, Node.js",
                                "Ứng dụng web giúp sinh viên theo dõi chi tiêu hằng tháng.",
                                null,
                                null,
                                false));

        String supported = "Tôi phát triển ứng dụng quản lý chi tiêu bằng React và TypeScript.";
        assertTrue(
                validator
                        .validate(supported, new CvAiPromptContext(projectSnapshot, List.of()))
                        .isEmpty());

        String unsupported =
                "Tôi phát triển ứng dụng quản lý chi tiêu bằng React, TypeScript và Kubernetes.";
        assertEquals(
                List.of(new AiDraftWarning(AiDraftWarning.KIND_UNSUPPORTED_CLAIM, "Kubernetes")),
                validator.validate(unsupported, new CvAiPromptContext(projectSnapshot, List.of())));
    }

    @Test
    @DisplayName("blank output never produces warnings")
    void blankOutputIsSafe() {
        assertTrue(
                validator
                        .validate("   ", new CvAiPromptContext(SUMMARY_SNAPSHOT, List.of()))
                        .isEmpty());
        assertFalse(
                validator
                        .validate(null, new CvAiPromptContext(SUMMARY_SNAPSHOT, List.of()))
                        .iterator()
                        .hasNext());
    }
}
