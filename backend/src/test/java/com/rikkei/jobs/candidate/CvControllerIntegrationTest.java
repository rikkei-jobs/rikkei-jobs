package com.rikkei.jobs.candidate;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.LuminanceSource;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.awt.image.BufferedImage;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * HS-04 end-to-end coverage on a real PostgreSQL: CV CRUD with the five-CV cap, owner scoping, PDF
 * export with Vietnamese text and a QR that decodes to the public profile URL, and the public page
 * gate that hides the profile once the candidate turns publication off.
 */
@SpringBootTest
@Testcontainers
@ActiveProfiles("dev")
class CvControllerIntegrationTest {

    private static final String BACKEND_TOKEN = "hs04-dev-cand1-backend-token-01";

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired private WebApplicationContext context;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private UserRepository users;
    @Autowired private JwtService jwt;
    @Autowired private ObjectMapper objectMapper;

    private MockMvc mvc;
    private Long candidate1Id;
    private Long candidate3Id;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        candidate1Id = userId("candidate1");
        candidate3Id = userId("candidate3");
        // Tests create extra CVs; keep the seeded baseline (2 CVs for candidate1, 1 for
        // candidate2, 0 for candidate3).
        jdbc.update("DELETE FROM cvs WHERE name LIKE 'IT-%'");
        jdbc.update("DELETE FROM cvs WHERE user_id = ?", candidate3Id);
        jdbc.update(
                "UPDATE candidate_profiles SET visibility = 'PRIVATE', is_public = FALSE, consent_at = NULL, consent_withdrawn_at = NULL, version = 0,"
                        + " headline = 'Lập trình viên Backend',"
                        + " summary = 'Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot.' WHERE user_id = ?",
                candidate1Id);
    }

    private Long userId(String username) {
        return users.findByEmail(username + "@rikkeijobs.test").orElseThrow().getId();
    }

    private RequestPostProcessor bearer(String email) {
        String token =
                jwt.generateToken(users.findByEmail(email + "@rikkeijobs.test").orElseThrow());
        return request -> {
            request.addHeader("Authorization", "Bearer " + token);
            return request;
        };
    }

    @Test
    @DisplayName("create/list/update/delete a CV with all six sections and a URL-safe token")
    void crudFlow() throws Exception {
        MvcResult created =
                mvc.perform(
                                post("/api/v1/cvs")
                                        .with(bearer("candidate1"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"name\":\"IT-CV Kiểm thử\",\"targetPosition\":\"Tester\"}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.name").value("IT-CV Kiểm thử"))
                        .andExpect(jsonPath("$.targetPosition").value("Tester"))
                        .andExpect(jsonPath("$.template").value("RIKKEI"))
                        .andExpect(jsonPath("$.sections", hasSize(6)))
                        .andReturn();
        JsonNode body = objectMapper.readTree(created.getResponse().getContentAsString());
        long id = body.path("id").asLong();
        String token = body.path("publicToken").asText();
        assertTrue(token.matches("^[A-Za-z0-9_-]{20,64}$"), token);
        assertEquals("/p/" + token, body.path("publicPath").asText());

        mvc.perform(get("/api/v1/cvs").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)));

        mvc.perform(
                        put("/api/v1/cvs/" + id)
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"name\":\"IT-CV Tester đổi tên\",\"targetPosition\":null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("IT-CV Tester đổi tên"));

        mvc.perform(
                        put("/api/v1/cvs/" + id + "/sections")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"sections\":["
                                                + "{\"section\":\"SKILLS\",\"itemIds\":[],\"sortOrder\":0,\"included\":true},"
                                                + "{\"section\":\"PROJECTS\",\"itemIds\":[],\"sortOrder\":1,\"included\":false}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sections", hasSize(2)))
                .andExpect(jsonPath("$.sections[1].included").value(false));

        mvc.perform(delete("/api/v1/cvs/" + id).with(bearer("candidate1")))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/cvs/" + id).with(bearer("candidate1")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    @DisplayName("the sixth CV is rejected with 409 CV_LIMIT_REACHED")
    void sixthCvIsRejected() throws Exception {
        for (int index = 0; index < 3; index++) {
            mvc.perform(
                            post("/api/v1/cvs")
                                    .with(bearer("candidate1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"name\":\"IT-CV " + index + "\"}"))
                    .andExpect(status().isCreated());
        }
        mvc.perform(
                        post("/api/v1/cvs")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"name\":\"IT-CV thứ 6\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CV_LIMIT_REACHED"));
        assertEquals(
                Integer.valueOf(5),
                jdbc.queryForObject(
                        "SELECT count(*) FROM cvs WHERE user_id = ?", Integer.class, candidate1Id));
    }

    @Test
    @DisplayName("concurrent CV creation enforces the 5-CV limit atomically under contention")
    void concurrentCreateEnforcesFiveCvLimit() throws Exception {
        int threads = 6;
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Integer> statuses = new ArrayList<>();
        try (var executor = Executors.newFixedThreadPool(threads)) {
            List<Future<Integer>> futures = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                final int idx = i;
                futures.add(
                        executor.submit(
                                () -> {
                                    ready.countDown();
                                    start.await();
                                    return mvc.perform(
                                                    post("/api/v1/cvs")
                                                            .with(bearer("candidate3"))
                                                            .contentType(MediaType.APPLICATION_JSON)
                                                            .content(
                                                                    "{\"name\":\"IT-Concurrent-"
                                                                            + idx
                                                                            + "\"}"))
                                            .andReturn()
                                            .getResponse()
                                            .getStatus();
                                }));
            }
            ready.await();
            start.countDown();
            for (Future<Integer> future : futures) {
                statuses.add(future.get());
            }
        } finally {
            jdbc.update("DELETE FROM cvs WHERE user_id = ?", candidate3Id);
        }

        long createdCount = statuses.stream().filter(status -> status == 201).count();
        long conflictCount = statuses.stream().filter(status -> status == 409).count();
        assertEquals(5L, createdCount, "Expected exactly 5 created CVs, got statuses: " + statuses);
        assertEquals(
                1L, conflictCount, "Expected exactly 1 409 CV_LIMIT_REACHED, got: " + statuses);
    }

    @Test
    @DisplayName("a CV owned by another candidate is 404; missing authentication is 401; HR is 403")
    void ownerScopingAndRoles() throws Exception {
        mvc.perform(get("/api/v1/cvs").with(bearer("candidate2")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));
        long candidate1CvId =
                jdbc.queryForObject(
                        "SELECT id FROM cvs WHERE user_id = ? ORDER BY id LIMIT 1",
                        Long.class,
                        candidate1Id);
        mvc.perform(get("/api/v1/cvs/" + candidate1CvId).with(bearer("candidate2")))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/cvs/" + candidate1CvId + "/pdf").with(bearer("candidate2")))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/cvs")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/cvs").with(bearer("hr2"))).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("preview resolves verified and self-declared skills from the live profile")
    void previewAssemblesLiveProfile() throws Exception {
        long id =
                jdbc.queryForObject(
                        "SELECT id FROM cvs WHERE public_token = ?", Long.class, BACKEND_TOKEN);

        mvc.perform(get("/api/v1/cvs/" + id + "/preview").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Nguyễn Văn An"))
                .andExpect(jsonPath("$.targetPosition").value("Java Backend Fresher"))
                .andExpect(jsonPath("$.sections[?(@.type == 'SKILLS')]", hasSize(1)))
                .andExpect(
                        content()
                                .string(
                                        org.hamcrest.Matchers.containsString(
                                                "Đã xác thực từ LMS, bài thi và kết quả thực tập")));

        // candidate2 keeps the default selection, so the self-only COMMUNICATION skill appears
        // and must carry the "Tự khai" label instead of a verified badge.
        long openCv =
                jdbc.queryForObject(
                        "SELECT id FROM cvs WHERE public_token = 'hs04-dev-cand2-react-token-03'",
                        Long.class);
        mvc.perform(get("/api/v1/cvs/" + openCv + "/preview").with(bearer("candidate2")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Trần Thị Bình"))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Tự khai")));
    }

    @Test
    @DisplayName("PDF export carries Vietnamese text and a QR that decodes to the public page URL")
    void pdfExportContainsVietnameseTextAndQr() throws Exception {
        long id =
                jdbc.queryForObject(
                        "SELECT id FROM cvs WHERE public_token = ?", Long.class, BACKEND_TOKEN);
        byte[] payload =
                mvc.perform(get("/api/v1/cvs/" + id + "/pdf").with(bearer("candidate1")))
                        .andExpect(status().isOk())
                        .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                        .andExpect(
                                header().string(
                                                "Cache-Control",
                                                "no-store, no-cache, must-revalidate"))
                        .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                        .andExpect(
                                header().string(
                                                "Content-Disposition",
                                                org.hamcrest.Matchers.containsString("attachment")))
                        .andReturn()
                        .getResponse()
                        .getContentAsByteArray();

        assertTrue(payload.length > 4096, "PDF must not be a stub");
        assertEquals("%PDF", new String(payload, 0, 4, StandardCharsets.US_ASCII));

        try (PDDocument document = Loader.loadPDF(payload)) {
            String text = new PDFTextStripper().getText(document);
            assertTrue(text.contains("Nguyễn Văn An"), text);
            assertTrue(text.contains("HỒ SƠ NĂNG LỰC") || text.contains("Nguyễn"), text);
            assertTrue(text.contains("Thành thạo") || text.contains("Chuyên gia"), text);
            assertTrue(
                    text.contains("[Đã xác thực]"),
                    "Verified skills must carry explicit [Đã xác thực] label in PDF: " + text);
            assertEquals("http://localhost:3000/p/" + BACKEND_TOKEN, decodeQr(document));
        }

        long cand2CvId =
                jdbc.queryForObject(
                        "SELECT id FROM cvs WHERE public_token = 'hs04-dev-cand2-react-token-03'",
                        Long.class);
        byte[] cand2Payload =
                mvc.perform(get("/api/v1/cvs/" + cand2CvId + "/pdf").with(bearer("candidate2")))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsByteArray();
        try (PDDocument cand2Doc = Loader.loadPDF(cand2Payload)) {
            String cand2Text = new PDFTextStripper().getText(cand2Doc);
            assertTrue(
                    cand2Text.contains("[Đã xác thực]"),
                    "Candidate2 PDF must label verified skills [Đã xác thực]: " + cand2Text);
            assertTrue(
                    cand2Text.contains("[Tự khai]"),
                    "Candidate2 PDF must label self-declared skills [Tự khai]: " + cand2Text);
        }
    }

    @Test
    @DisplayName("editing the profile changes the next PDF without touching the CV row")
    void pdfReflectsLiveProfileEdits() throws Exception {
        long id =
                jdbc.queryForObject(
                        "SELECT id FROM cvs WHERE public_token = ?", Long.class, BACKEND_TOKEN);
        String before = pdfText(id);
        assertTrue(
                before.contains("Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot."),
                before);

        jdbc.update(
                "UPDATE candidate_profiles SET summary = 'Câu giới thiệu đã được sửa sau khi tạo CV.' WHERE user_id = ?",
                candidate1Id);

        String after = pdfText(id);
        assertTrue(after.contains("Câu giới thiệu đã được sửa sau khi tạo CV."), after);
        assertFalse(after.contains("Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot."));
    }

    @Test
    void pdfFallsBackToCvNameWhenProfileNameIsMissing() throws Exception {
        long id =
                jdbc.queryForObject(
                        "SELECT id FROM cvs WHERE public_token = ?", Long.class, BACKEND_TOKEN);
        String cvName = jdbc.queryForObject("SELECT name FROM cvs WHERE id = ?", String.class, id);
        try {
            for (String name : new String[] {null, "   "}) {
                jdbc.update(
                        "UPDATE candidate_profiles SET full_name = ? WHERE user_id = ?",
                        name,
                        candidate1Id);
                assertTrue(pdfText(id).contains(cvName));
            }
        } finally {
            jdbc.update(
                    "UPDATE candidate_profiles SET full_name = 'Nguyễn Văn An' WHERE user_id = ?",
                    candidate1Id);
        }
    }

    @Test
    void pdfPreservesLigaturesInHeadersAndBodyText() throws Exception {
        long id =
                jdbc.queryForObject(
                        "SELECT id FROM cvs WHERE public_token = ?", Long.class, BACKEND_TOKEN);
        try {
            jdbc.update(
                    "UPDATE candidate_profiles SET full_name = 'Certified profile', summary = 'AWS Certified office staff profile' WHERE user_id = ?",
                    candidate1Id);
            String text = pdfText(id);
            assertTrue(text.contains("Certified profile"), text);
            assertTrue(text.contains("AWS Certified office staff profile"), text);
        } finally {
            jdbc.update(
                    "UPDATE candidate_profiles SET full_name = 'Nguyễn Văn An' WHERE user_id = ?",
                    candidate1Id);
        }
    }

    @Test
    @DisplayName("public page shows verified data when public, and hides it once publication ends")
    void publicPageGate() throws Exception {
        mvc.perform(get("/api/v1/public/profiles/" + BACKEND_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publicVisible").value(false))
                .andExpect(jsonPath("$.fullName").doesNotExist());

        jdbc.update(
                "UPDATE candidate_profiles SET visibility = 'PUBLIC', is_public = TRUE, consent_at = NOW() WHERE user_id = ?",
                candidate1Id);

        mvc.perform(get("/api/v1/public/profiles/" + BACKEND_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publicVisible").value(true))
                .andExpect(jsonPath("$.fullName").value("Nguyễn Văn An"))
                .andExpect(
                        jsonPath("$.verifiedSkills", hasSize(org.hamcrest.Matchers.greaterThan(0))))
                .andExpect(jsonPath("$.internships", hasSize(1)));

        jdbc.update(
                "UPDATE candidate_profiles SET visibility = 'PRIVATE', is_public = FALSE WHERE user_id = ?",
                candidate1Id);

        mvc.perform(get("/api/v1/public/profiles/" + BACKEND_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publicVisible").value(false));

        mvc.perform(get("/api/v1/public/profiles/khong-ton-tai-token-000000"))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName(
            "PUT /api/v1/profiles/me without legacy publicProfile field updates headline and reflects in exported CV PDF")
    void putProfileWithoutPublicProfileUpdatesHeadlineAndReflectsInPdf() throws Exception {
        long id =
                jdbc.queryForObject(
                        "SELECT id FROM cvs WHERE public_token = ?", Long.class, BACKEND_TOKEN);
        String newHeadline = "Kỹ sư Java Spring Boot Thực chiến";
        try {
            // Payload matches ProfileInfoSection.tsx (omits deprecated publicProfile field).
            mvc.perform(
                            put("/api/v1/profiles/me")
                                    .with(bearer("candidate1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            """
                                            {
                                              "fullName": "Nguyễn Văn An",
                                              "phone": "0901234567",
                                              "email": "candidate1@rikkeijobs.test",
                                              "address": "Hà Nội",
                                              "headline": "Kỹ sư Java Spring Boot Thực chiến",
                                              "summary": "Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot."
                                            }
                                            """))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.headline").value(newHeadline));

            String pdfContent = pdfText(id);
            assertTrue(
                    pdfContent.contains(newHeadline),
                    "Exported CV PDF must contain updated headline '" + newHeadline + "'");

            // publicProfile=true must still be rejected with 400 VALIDATION_ERROR.
            mvc.perform(
                            put("/api/v1/profiles/me")
                                    .with(bearer("candidate1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            """
                                            {
                                              "fullName": "Nguyễn Văn An",
                                              "publicProfile": true
                                            }
                                            """))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

            // publicProfile=false and publicProfile=null must both return 200.
            for (String value : new String[] {"false", "null"}) {
                mvc.perform(
                                put("/api/v1/profiles/me")
                                        .with(bearer("candidate1"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"fullName\":\"Nguyễn Văn An\",\"headline\":\""
                                                        + newHeadline
                                                        + "\",\"publicProfile\":"
                                                        + value
                                                        + "}"))
                        .andExpect(status().isOk());
            }
        } finally {
            jdbc.update(
                    "UPDATE candidate_profiles SET full_name = 'Nguyễn Văn An', headline = 'Lập trình viên Backend',"
                            + " summary = 'Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot.' WHERE user_id = ?",
                    candidate1Id);
        }
    }

    @Test
    @DisplayName("preview of a CV with only two sections mirrors the selection")
    void previewHonoursSectionSelection() throws Exception {
        long frontendId =
                jdbc.queryForObject(
                        "SELECT id FROM cvs WHERE public_token = 'hs04-dev-cand1-frontend-token-02'",
                        Long.class);

        mvc.perform(get("/api/v1/cvs/" + frontendId + "/preview").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sections", hasSize(4)))
                .andExpect(jsonPath("$.sections[0].type").value("SUMMARY"))
                .andExpect(jsonPath("$.sections[1].type").value("SKILLS"))
                .andExpect(jsonPath("$.sections[2].type").value("EDUCATION"))
                .andExpect(jsonPath("$.sections[3].type").value("PROJECTS"));
    }

    private String pdfText(long id) throws Exception {
        byte[] payload =
                mvc.perform(get("/api/v1/cvs/" + id + "/pdf").with(bearer("candidate1")))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsByteArray();
        try (PDDocument document = Loader.loadPDF(payload)) {
            return new PDFTextStripper().getText(document);
        }
    }

    private String decodeQr(PDDocument document) throws Exception {
        BufferedImage image = new PDFRenderer(document).renderImageWithDPI(0, 200);
        Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        Result result =
                new MultiFormatReader()
                        .decode(
                                new BinaryBitmap(
                                        new HybridBinarizer(new GrayLuminanceSource(image))),
                                hints);
        assertNotNull(result);
        return result.getText();
    }

    /** Converts a rendered page to the 8-bit grayscale matrix ZXing expects. */
    private static final class GrayLuminanceSource extends LuminanceSource {

        private final byte[] matrix;

        GrayLuminanceSource(BufferedImage image) {
            super(image.getWidth(), image.getHeight());
            this.matrix = new byte[image.getWidth() * image.getHeight()];
            for (int y = 0; y < image.getHeight(); y++) {
                for (int x = 0; x < image.getWidth(); x++) {
                    int rgb = image.getRGB(x, y);
                    int luminance =
                            (int)
                                    (0.299 * ((rgb >> 16) & 0xFF)
                                            + 0.587 * ((rgb >> 8) & 0xFF)
                                            + 0.114 * (rgb & 0xFF));
                    matrix[y * image.getWidth() + x] = (byte) luminance;
                }
            }
        }

        private GrayLuminanceSource(byte[] matrix, int width, int height, boolean copy) {
            super(width, height);
            this.matrix = copy ? matrix.clone() : matrix;
        }

        @Override
        public byte[] getRow(int y, byte[] row) {
            int width = getWidth();
            byte[] out = row == null || row.length < width ? new byte[width] : row;
            System.arraycopy(matrix, y * width, out, 0, width);
            return out;
        }

        @Override
        public byte[] getMatrix() {
            return matrix.clone();
        }

        @Override
        public LuminanceSource crop(int left, int top, int width, int height) {
            byte[] cropped = new byte[width * height];
            for (int y = 0; y < height; y++) {
                System.arraycopy(matrix, (top + y) * getWidth() + left, cropped, y * width, width);
            }
            return new GrayLuminanceSource(cropped, width, height, false);
        }
    }
}
