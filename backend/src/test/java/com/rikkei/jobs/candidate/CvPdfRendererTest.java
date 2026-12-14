package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertTrue;

import com.rikkei.jobs.candidate.dto.CvContentResponse;
import com.rikkei.jobs.candidate.service.CvPdfRenderer;
import java.math.BigDecimal;
import java.util.List;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class CvPdfRendererTest {

    private final CvPdfRenderer renderer = new CvPdfRenderer();

    @Test
    @DisplayName(
            "render falls back to 'Ứng viên' when both fullName and cv name are null/blank and distinguishes verified vs self-declared skills")
    void renderHandlesNullNameAndDistinguishesSkillOrigin() throws Exception {
        CvContentResponse content =
                new CvContentResponse(
                        1L,
                        "   ",
                        null,
                        "RIKKEI",
                        "/p/sample-token-1234567890",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        List.of(
                                new CvContentResponse.Section(
                                        "SKILLS",
                                        "Kỹ năng",
                                        List.of(
                                                new CvContentResponse.Item(
                                                        1L,
                                                        "Lập trình Java",
                                                        "JAVA",
                                                        null,
                                                        null,
                                                        null,
                                                        "EXPERT",
                                                        new BigDecimal("92"),
                                                        true,
                                                        List.of("Đã xác thực")),
                                                new CvContentResponse.Item(
                                                        2L,
                                                        "Kỹ năng giao tiếp",
                                                        "COMMUNICATION",
                                                        null,
                                                        null,
                                                        null,
                                                        "INTERMEDIATE",
                                                        new BigDecimal("65"),
                                                        false,
                                                        List.of("Tự khai"))))));

        byte[] pdf = renderer.render(content, "http://localhost:3000/p/sample-token-1234567890");
        try (PDDocument doc = Loader.loadPDF(pdf)) {
            String text = new PDFTextStripper().getText(doc);
            assertTrue(text.contains("Ứng viên"), "Expected fallback 'Ứng viên', got:\n" + text);
            assertTrue(text.contains("[Đã xác thực]"), text);
            assertTrue(text.contains("[Tự khai]"), text);
        }
    }
}
