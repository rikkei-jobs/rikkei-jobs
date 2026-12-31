package com.rikkei.jobs.ai.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.ai.config.AiProperties;
import com.rikkei.jobs.ai.dto.AiConfigDto;
import com.rikkei.jobs.ai.dto.AiGenerationResult;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

@Component
public class MockAiClient implements AiClient {

    private static final ObjectMapper JSON_MAPPER = new ObjectMapper();
    private static final Pattern FENCED_QUESTION_PATTERN =
            Pattern.compile("Câu hỏi:\\s*<<<(.*?)>>>", Pattern.DOTALL);
    private static final Pattern FENCED_ANSWER_PATTERN =
            Pattern.compile("Câu trả lời của ứng viên:\\s*<<<(.*?)>>>", Pattern.DOTALL);
    private static final Pattern WORD_SPLIT_PATTERN = Pattern.compile("[^\\p{L}\\p{N}+]+");
    // cspell:disable-next-line
    private static final Pattern VOWEL_PATTERN =
            Pattern.compile(
                    // cspell:disable-next-line
                    "[aeiouyAEIOUYàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]");
    private static final Pattern REPEATED_CHAR_PATTERN = Pattern.compile("(.)\\1{3,}");

    private static final String MOCK_INTERVIEW_QUESTIONS =
            """
            {"questions":[
            {"question":"Bạn hãy trình bày cách thiết kế một REST API an toàn và dễ bảo trì cho hệ thống tuyển dụng.","type":"TECH"},
            {"question":"Bạn xử lý hiệu năng truy vấn và tránh lỗi N+1 trong ứng dụng web như thế nào?","type":"TECH"},
            {"question":"Bạn sẽ kiểm thử và đảm bảo chất lượng cho một thay đổi trước khi phát hành ra sao?","type":"TECH"},
            {"question":"Hãy kể về một lần bạn xử lý bất đồng ý kiến trong nhóm phát triển.","type":"BEHAVIOR"},
            {"question":"Hãy kể về một lần bạn phải học công nghệ mới trong thời gian ngắn để hoàn thành công việc.","type":"BEHAVIOR"}
            ]}
            """;

    private static final String MOCK_INTERVIEW_ANSWER =
            """
            {"correctness":7.5,"completeness":7.0,"clarity":8.0,"feedback":"Câu trả lời nêu được ý chính và có ví dụ minh hoạ, tuy nhiên cần giải thích rõ hơn về các bước xử lý và đánh đổi kỹ thuật.","suggestion":"Bạn nên trình bày theo cấu trúc: bối cảnh, cách tiếp cận, các bước thực hiện, kết quả và bài học rút ra; nêu rõ lý do chọn giải pháp và rủi ro cần lưu ý."}
            """;

    private static final String CAREER_OFF_TOPIC_REFUSAL =
            """
            Xin lỗi, mình là Trợ lý AI nghề nghiệp của Rikkei Jobs nên không thể hỗ trợ chủ đề ngoài phạm vi hướng nghiệp.

            Mình có thể đồng hành cùng bạn trong các nội dung:

            - Định hướng lộ trình học tập (Java, Spring Boot, ReactJS, SQL, Docker).
            - Chuẩn bị CV cho vị trí thực tập sinh / Fresher và phân tích kỹ năng.
            - Luyện phỏng vấn kỹ thuật & hành vi theo tin tuyển dụng thực tế.

            Bạn hãy đặt một câu hỏi liên quan đến nghề nghiệp, học tập hoặc tuyển dụng nhé.
            """;

    private static final List<String> OFF_TOPIC_MARKERS =
            List.of(
                    "thời tiết",
                    "nấu ăn",
                    "nấu phở",
                    "món ngon",
                    "công thức nấu",
                    "bóng đá",
                    "tỷ số",
                    "xổ số",
                    "giá vàng",
                    "chứng khoán",
                    "tử vi",
                    "bói toán",
                    "tình yêu",
                    "thơ tình",
                    "kể chuyện cười",
                    "du lịch",
                    "phim hay",
                    "trò chơi điện tử",
                    "chơi game",
                    "ăn gì",
                    "uống gì",
                    "ca nhạc");

    private static final List<String> CAREER_PHRASE_MARKERS =
            List.of(
                    "nghề nghiệp",
                    "nghề",
                    "việc làm",
                    "tìm việc",
                    "xin việc",
                    "ứng tuyển",
                    "tuyển dụng",
                    "phỏng vấn",
                    "học tập",
                    "lộ trình",
                    "kỹ năng",
                    "năng lực",
                    "hồ sơ",
                    "portfolio",
                    "thực tập",
                    "fresher",
                    "intern",
                    "junior",
                    "senior",
                    "java",
                    "spring",
                    "react",
                    "backend",
                    "frontend",
                    "fullstack",
                    "software",
                    "developer",
                    "engineer",
                    "lập trình",
                    "công nghệ",
                    "dự án",
                    "docker",
                    "devops",
                    "cloud",
                    "database",
                    "csdl",
                    "thuật toán",
                    "bảo mật",
                    "kiểm thử",
                    "testing",
                    "mức lương",
                    "chứng chỉ",
                    "khóa học",
                    "khoá học",
                    "mentor",
                    "nên học",
                    "chuẩn bị gì",
                    "cần chuẩn bị",
                    "công ty",
                    "doanh nghiệp",
                    "sự nghiệp",
                    "định hướng",
                    "chuyên môn",
                    "tư vấn");

    private static final Set<String> CAREER_EXACT_TOKENS =
            Set.of(
                    "cv", "jd", "it", "ai", "sql", "git", "api", "rest", "oop", "dsa", "qa", "ba",
                    "pm", "ui", "ux", "lms", "ioc", "dev", "web", "app", "code", "coding", "skill",
                    "skills", "job", "jobs", "hr");

    private static final Set<String> EVASIVE_INTERVIEW_ANSWERS =
            Set.of(
                    "không biết",
                    "ko biết",
                    "k biết",
                    "chịu",
                    "em chịu",
                    "mình chịu",
                    "bỏ qua",
                    "skip",
                    "chưa biết",
                    "không rõ",
                    "chưa làm bao giờ",
                    "không trả lời",
                    "test",
                    "abc",
                    "xyz",
                    "alo");

    private final AiProperties aiProperties;

    public MockAiClient(AiProperties aiProperties) {
        this.aiProperties = aiProperties;
    }

    @Override
    public AiProvider getProvider() {
        return AiProvider.MOCK;
    }

    @Override
    public AiGenerationResult generate(String prompt, AiConfigDto config) {
        // Match task markers only at prompt prefix so candidate answers quoting markers cannot
        // hijack mock task routing.
        if (prompt != null
                && prompt.startsWith(InterviewPracticePromptBuilder.QUESTION_TASK_MARKER)) {
            return new AiGenerationResult(MOCK_INTERVIEW_QUESTIONS, 0, 0);
        }
        if (prompt != null
                && prompt.startsWith(InterviewPracticePromptBuilder.ANSWER_TASK_MARKER)) {
            String evaluationJson = evaluateMockInterviewAnswer(prompt);
            return new AiGenerationResult(evaluationJson, 0, 0);
        }
        if (prompt != null && prompt.startsWith(AiChatPromptBuilder.CAREER_CHAT_MARKER)) {
            String reply = buildMockCareerChatReply(extractCurrentMessage(prompt));
            int estimatedTokensOut = Math.max(12, reply.split("\\s+").length);
            return new AiGenerationResult(reply, 24, estimatedTokensOut);
        }
        // AI-02 acceptance path: under AI_PROVIDER=mock the CV draft carries one fabricated skill
        // (Kubernetes) and one unsourced number (30%) so the anti-fabrication validator and the
        // yellow warnings in the compare dialog are demonstrable without a real provider.
        if (prompt != null && prompt.contains(AiCvPromptBuilder.TASK_MARKER)) {
            return new AiGenerationResult(aiProperties.getMock().getCvDraft(), 0, 0);
        }
        return new AiGenerationResult(aiProperties.getMock().getExplanation(), 0, 0);
    }

    private static String extractCurrentMessage(String prompt) {
        int start = prompt.indexOf(AiChatPromptBuilder.CURRENT_MESSAGE_START);
        int end = prompt.indexOf(AiChatPromptBuilder.CURRENT_MESSAGE_END);
        if (start < 0 || end <= start) {
            return "";
        }
        return prompt.substring(start + AiChatPromptBuilder.CURRENT_MESSAGE_START.length(), end)
                .trim();
    }

    private static String buildMockCareerChatReply(String userMessage) {
        String trimmed = userMessage == null ? "" : userMessage.trim();
        String lower = trimmed.toLowerCase(Locale.ROOT);

        if (!hasCareerIntent(lower) || isGibberishInput(trimmed)) {
            return CAREER_OFF_TOPIC_REFUSAL.stripTrailing();
        }

        if (lower.contains("cv") || lower.contains("thực tập sinh")) {
            return """
                    ### Gợi ý trình bày CV cho vị trí Thực tập sinh IT

                    Để nhà tuyển dụng dễ đánh giá năng lực thực tế, bạn nên cấu trúc CV thành **3 trọng tâm**:

                    | Mục trong CV | Nội dung nên nhấn mạnh | Cần tránh |
                    | :--- | :--- | :--- |
                    | Mục tiêu nghề nghiệp | Vị trí mong muốn và thế mạnh kỹ thuật chính | Viết chung chung, sao chép mẫu |
                    | Dự án thực hành | Vai trò, công nghệ (Java/Spring Boot/React), kết quả đo được | Chỉ liệt kê tên đề tài |
                    | Kỹ năng & Chứng chỉ | Mức độ nắm vững thực tế và link GitHub/Portfolio | Đưa kỹ năng chưa từng dùng |

                    - Hãy ưu tiên trình bày các dự án có **REST API**, phân quyền và kiểm thử tự động để tăng điểm nổi bật khi xét duyệt hồ sơ.
                    """;
        }

        if (lower.contains("spring") || lower.contains("java") || lower.contains("backend")) {
            return """
                    ### Lộ trình phát triển Java Backend Developer

                    Bạn nên xây dựng kiến thức theo thứ tự ưu tiên sau để sớm đáp ứng yêu cầu doanh nghiệp:

                    1. **Java Core & OOP**: thành thạo Collections, Stream API, xử lý ngoại lệ và lập trình hướng đối tượng.
                    2. **Spring Boot & REST API**: nắm vững Dependency Injection, Spring Web, Validation, JPA/Hibernate và phân quyền JWT.
                    3. **Cơ sở dữ liệu SQL**: biết thiết kế bảng chuẩn, tối ưu index và tránh lỗi N+1 khi truy vấn.

                    ```java
                    @RestController
                    @RequestMapping("/api/v1/health")
                    public class SampleEndpoint {
                        public String ping() {
                            return "ready";
                        }
                    }
                    ```

                    | Giai đoạn | Mục tiêu chính | Kết quả đầu ra |
                    | :--- | :--- | :--- |
                    | Tuần 1 - 2 | Java Core, SQL & Git | Viết truy vấn `JOIN`, `GROUP BY` chuẩn |
                    | Tuần 3 - 6 | Spring Boot + Security | Hoàn thiện CRUD API có test tích hợp |
                    | Tuần 7 - 8 | Docker & Phỏng vấn | Sẵn sàng ứng tuyển Fresher/Junior |
                    """;
        }

        return """
                ### Tư vấn phát triển nghề nghiệp trên Rikkei Jobs

                Dựa trên mục tiêu nghề nghiệp và hồ sơ năng lực của bạn, đây là kế hoạch hành động gợi ý:

                - **Củng cố nền tảng cốt lõi**: rà soát các kỹ năng bắt buộc của vị trí mục tiêu (OOP, SQL, REST API, Git) và bù đắp phần còn thiếu.
                - **Chuẩn hóa minh chứng dự án**: mô tả rõ bài toán, công nghệ sử dụng và vai trò cá nhân trong từng dự án ở mục Portfolio/CV.
                - **Thực hành phỏng vấn theo JD**: chuyển sang tab **Luyện phỏng vấn**, chọn một JD phù hợp để luyện tập câu hỏi kỹ thuật và hành vi.

                | Bước thực hiện | Hoạt động khuyến nghị |
                | :--- | :--- |
                | Bước 1 | Kiểm tra Phân tích khoảng thiếu kỹ năng |
                | Bước 2 | Cập nhật CV và điểm dự án nổi bật |
                | Bước 3 | Luyện phỏng vấn với AI theo từng JD |
                """;
    }

    private static boolean hasCareerIntent(String lower) {
        if (CAREER_PHRASE_MARKERS.stream().anyMatch(lower::contains)) {
            return true;
        }
        String[] tokens = WORD_SPLIT_PATTERN.split(lower);
        for (String token : tokens) {
            if (!token.isEmpty() && CAREER_EXACT_TOKENS.contains(token)) {
                return true;
            }
        }
        return false;
    }

    private static boolean isGibberishInput(String text) {
        if (text == null || text.isBlank()) {
            return true;
        }
        String compact = text.trim();
        if (compact.length() < 2) {
            return true;
        }
        if (REPEATED_CHAR_PATTERN.matcher(compact.toLowerCase(Locale.ROOT)).find()) {
            return true;
        }
        String[] rawTokens = WORD_SPLIT_PATTERN.split(compact);
        int validTokens = 0;
        for (String token : rawTokens) {
            if (token.isEmpty()) {
                continue;
            }
            if (isGibberishWord(token)) {
                if (rawTokens.length <= 2) {
                    return true;
                }
            } else {
                validTokens++;
            }
        }
        return validTokens == 0;
    }

    private static boolean isGibberishWord(String token) {
        String lower = token.toLowerCase(Locale.ROOT);
        if (CAREER_EXACT_TOKENS.contains(lower)) {
            return false;
        }
        if (lower.matches("\\d+")) {
            return false;
        }
        if (lower.length() == 1) {
            return true;
        }
        if (!VOWEL_PATTERN.matcher(lower).find()) {
            return true;
        }
        // cspell:disable-next-line
        return lower.matches(".*[bcdfghjklmnpqrstvwxz]{4,}.*");
    }

    private static String evaluateMockInterviewAnswer(String prompt) {
        String question = extractFencedField(prompt, FENCED_QUESTION_PATTERN);
        String answer = extractFencedField(prompt, FENCED_ANSWER_PATTERN);

        if (!isWrongOrNonsenseInterviewAnswer(question, answer)) {
            return MOCK_INTERVIEW_ANSWER;
        }

        String qLower = question.toLowerCase(Locale.ROOT);
        String feedback = buildZeroScoreFeedback(qLower);
        String sampleAnswer = buildModelInterviewAnswer(question, qLower);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("correctness", 0.0);
        payload.put("completeness", 0.0);
        payload.put("clarity", 0.0);
        payload.put("feedback", feedback);
        payload.put("suggestion", sampleAnswer);
        try {
            return JSON_MAPPER.writeValueAsString(payload);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize mock interview evaluation", ex);
        }
    }

    private static String extractFencedField(String prompt, Pattern pattern) {
        Matcher matcher = pattern.matcher(prompt);
        return matcher.find() ? matcher.group(1).trim() : "";
    }

    private static boolean isWrongOrNonsenseInterviewAnswer(String question, String answer) {
        if (answer == null || answer.isBlank()) {
            return true;
        }
        String trimmed = answer.trim();
        String lower = trimmed.toLowerCase(Locale.ROOT);

        if (OFF_TOPIC_MARKERS.stream().anyMatch(lower::contains) && !hasCareerIntent(lower)) {
            return true;
        }
        if (EVASIVE_INTERVIEW_ANSWERS.contains(lower)
                || lower.startsWith("không biết")
                || lower.startsWith("ko biết")
                || lower.startsWith("em không biết")
                || lower.startsWith("mình không biết")) {
            return true;
        }
        if (isContradictoryAnswer(question.toLowerCase(Locale.ROOT), lower)) {
            return true;
        }

        String[] tokens = WORD_SPLIT_PATTERN.split(trimmed);
        int validWords = 0;
        int gibberishCount = 0;
        for (String token : tokens) {
            if (token.isEmpty()) {
                continue;
            }
            if (isGibberishWord(token)) {
                gibberishCount++;
            } else {
                validWords++;
            }
        }
        if (validWords < 4 || gibberishCount > validWords) {
            return true;
        }
        return REPEATED_CHAR_PATTERN.matcher(lower).find();
    }

    private static boolean isContradictoryAnswer(String qLower, String aLower) {
        if (qLower.contains("rest api")
                && (aLower.contains("không cần bảo mật")
                        || aLower.contains("không cần xác thực")
                        || aLower.contains("lưu plain text"))) {
            return true;
        }
        if (qLower.contains("n+1")
                && (aLower.contains("n+1 là tốt") || aLower.contains("không cần tối ưu"))) {
            return true;
        }
        return (qLower.contains("kiểm thử") || qLower.contains("test"))
                && (aLower.contains("không cần test") || aLower.contains("không cần kiểm thử"));
    }

    private static String buildZeroScoreFeedback(String qLower) {
        if (qLower.contains("rest api")) {
            return "Câu trả lời sai hoặc chưa cung cấp nội dung kỹ thuật hợp lệ (0 điểm). "
                    + "Bạn chưa nêu được cách thiết kế REST API chuẩn, xác thực/phân quyền hay bảo vệ dữ liệu.";
        }
        if (qLower.contains("n+1")) {
            return "Câu trả lời sai hoặc chưa giải thích được bản chất lỗi N+1 (0 điểm). "
                    + "Bạn chưa chỉ ra nguyên nhân phát sinh nhiều truy vấn phụ và cách tối ưu SQL/JPA.";
        }
        if (qLower.contains("kiểm thử") || qLower.contains("chất lượng")) {
            return "Câu trả lời sai hoặc chưa nêu được quy trình kiểm thử phần mềm (0 điểm). "
                    + "Bạn chưa đề cập đến Unit Test, Integration Test hay bước kiểm tra trước khi phát hành.";
        }
        if (qLower.contains("bất đồng")) {
            return "Câu trả lời chưa hợp lệ cho câu hỏi hành vi (0 điểm). "
                    + "Bạn cần mô tả tình huống bất đồng thực tế, cách trao đổi mang tính xây dựng và kết quả đạt được.";
        }
        if (qLower.contains("công nghệ mới")) {
            return "Câu trả lời chưa đạt yêu cầu cho câu hỏi hành vi (0 điểm). "
                    + "Bạn chưa nêu được tình huống, phương pháp tự học nhanh và kết quả áp dụng vào dự án.";
        }
        return "Câu trả lời chưa đúng trọng tâm hoặc không chứa lập luận kỹ thuật/hành vi hợp lệ (0 điểm).";
    }

    private static String buildModelInterviewAnswer(String question, String qLower) {
        if (qLower.contains("rest api")) {
            return "Đáp án đúng tham khảo: Thiết kế REST API theo tài nguyên chuẩn, dùng đúng HTTP method/status code và DTO tách biệt Entity; "
                    + "bảo mật bằng HTTPS, xác thực JWT, phân quyền RBAC trên server, validate dữ liệu đầu vào, rate limit chống lạm dụng; "
                    + "dùng versioning (/api/v1), phân trang chuẩn và xử lý lỗi tập trung qua GlobalExceptionHandler.";
        }
        if (qLower.contains("n+1")) {
            return "Đáp án đúng tham khảo: Lỗi N+1 xảy ra khi chạy 1 query lấy N bản ghi cha rồi lặp N query lấy quan hệ con. "
                    + "Cách xử lý chuẩn gồm: dùng JOIN FETCH hoặc @EntityGraph khi cần dữ liệu liên kết, dùng batch query / @BatchSize, "
                    + "chỉ select cột cần thiết qua DTO projection, bổ sung index phù hợp và kiểm tra SQL thực tế khi test.";
        }
        if (qLower.contains("kiểm thử") || qLower.contains("chất lượng")) {
            return "Đáp án đúng tham khảo: Cần áp dụng kiểm thử nhiều tầng gồm Unit Test cho logic nghiệp vụ và biên dữ liệu, "
                    + "Integration Test kiểm tra API/phân quyền/DB migration trên PostgreSQL thực (Testcontainers), "
                    + "kết hợp công cụ lint/static analysis (SpotBugs, ESLint), review chéo PR và chạy CI xanh trước khi phát hành.";
        }
        if (qLower.contains("bất đồng")) {
            return "Đáp án đúng tham khảo (mô hình STAR): (S) Bối cảnh bất đồng giải pháp kỹ thuật trong nhóm; "
                    + "(T) Mục tiêu thống nhất phương án tối ưu mà vẫn kịp tiến độ; "
                    + "(A) Chủ động lắng nghe quan điểm đồng đội, phân tích ưu/nhược điểm dựa trên dữ liệu benchmark và tiêu chí dự án; "
                    + "(R) Nhóm đồng thuận chọn giải pháp phù hợp, hoàn thành sprint đúng hạn và giữ tinh thần hợp tác tốt.";
        }
        if (qLower.contains("công nghệ mới")) {
            return "Đáp án đúng tham khảo (mô hình STAR): (S) Dự án cần tích hợp công nghệ mới trong thời gian gấp; "
                    + "(T) Nhanh chóng nắm vững để triển khai module đúng chuẩn; "
                    + "(A) Đọc tài liệu chính thức, dựng prototype nhỏ kiểm chứng luồng chính, hỏi mentor điểm dễ vướng và viết test tự động; "
                    + "(R) Hoàn thành tính năng đúng tiến độ, chạy ổn định và chia sẻ tài liệu lại cho cả nhóm.";
        }
        return "Đáp án tham khảo cho câu hỏi \""
                + question
                + "\": Hãy trình bày rõ (1) Khái niệm hoặc bối cảnh cụ thể theo STAR, (2) Các bước triển khai kỹ thuật, bảo mật/hiệu năng cốt lõi, "
                + "và (3) Ví dụ thực tế hoặc kết quả đo được.";
    }
}
