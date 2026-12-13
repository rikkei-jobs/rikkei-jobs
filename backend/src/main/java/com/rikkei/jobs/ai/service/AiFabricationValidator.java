package com.rikkei.jobs.ai.service;

import com.rikkei.jobs.ai.dto.AiDraftWarning;
import com.rikkei.jobs.ai.dto.CvAiPromptContext;
import com.rikkei.jobs.candidate.dto.CvAiSnapshot;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Post-validates AI text against the exact facts given in the prompt. Two rules from the AI-02
 * spec:
 *
 * <ul>
 *   <li>a known technology token in the output that does not appear anywhere in the input is an
 *       {@code UNSUPPORTED_CLAIM};
 *   <li>a quantified claim (percentage, years, people, months, users...) whose number is absent
 *       from the input is a {@code NUMERIC_CLAIM}.
 * </ul>
 *
 * <p>Warnings never block the candidate: they are shown highlighted in the compare dialog so the
 * human decides. The detector is deterministic and dictionary-based, so a mock provider that
 * fabricates "Kubernetes" produces exactly one warning per unsupported term.
 */
@Component
public class AiFabricationValidator {

    private static final int MAX_WARNINGS = 10;

    /** Known technology vocabulary; display term plus normalized match key. */
    private static final List<TechTerm> TECH_TERMS =
            List.of(
                    tech("Kubernetes", "kubernetes"),
                    tech("Docker", "docker"),
                    tech("Docker Compose", "docker compose"),
                    tech("AWS", "aws"),
                    tech("Azure", "azure"),
                    tech("Google Cloud", "google cloud"),
                    tech("Redis", "redis"),
                    tech("Kafka", "kafka"),
                    tech("Elasticsearch", "elasticsearch"),
                    tech("Jenkins", "jenkins"),
                    tech("Terraform", "terraform"),
                    tech("GraphQL", "graphql"),
                    tech("MongoDB", "mongodb"),
                    tech("MySQL", "mysql"),
                    tech("PostgreSQL", "postgresql"),
                    tech("SQL Server", "sql server"),
                    tech("Oracle", "oracle"),
                    tech("TypeScript", "typescript"),
                    tech("React", "react"),
                    tech("Next.js", "nextjs"),
                    tech("Angular", "angular"),
                    tech("Vue", "vue"),
                    tech("Svelte", "svelte"),
                    tech("Node.js", "nodejs"),
                    tech("Python", "python"),
                    tech("Golang", "golang"),
                    tech("Kotlin", "kotlin"),
                    tech("Swift", "swift"),
                    tech("Ruby", "ruby"),
                    tech("PHP", "php"),
                    tech("Laravel", "laravel"),
                    tech(".NET", "dotnet"),
                    tech("C#", "csharp"),
                    tech("Spring Boot", "spring boot"),
                    tech("Spring MVC", "spring mvc"),
                    tech("Spring Cloud", "spring cloud"),
                    tech("Hibernate", "hibernate"),
                    tech("Microservices", "microservices"),
                    tech("CI/CD", "ci cd"),
                    tech("Ansible", "ansible"),
                    tech("Linux", "linux"),
                    tech("Agile", "agile"),
                    tech("Scrum", "scrum"),
                    tech("Machine Learning", "machine learning"),
                    tech("Deep Learning", "deep learning"),
                    tech("TensorFlow", "tensorflow"),
                    tech("PyTorch", "pytorch"),
                    tech("DevOps", "devops"));

    private static final Pattern NUMERIC_CLAIM =
            Pattern.compile(
                    "(?<![\\d.,])(\\d+(?:[.,]\\d+)*)\\s*(%|phần trăm|năm|tháng|người|người dùng|"
                            + "khách hàng|dự án|đồng nghiệp|sinh viên)",
                    Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private static final Pattern NUMBER_TOKEN = Pattern.compile("(?<![\\d.,])\\d+(?:[.,]\\d+)*");

    private static final Pattern THOUSANDS_GROUPED =
            Pattern.compile("^\\d{1,3}(?:\\.\\d{3})+$|^\\d{1,3}(?:,\\d{3})+$");

    private static final Pattern US_THOUSANDS_DECIMAL =
            Pattern.compile("^\\d{1,3}(?:,\\d{3})+\\.\\d+$");

    private static final Pattern EU_THOUSANDS_DECIMAL =
            Pattern.compile("^\\d{1,3}(?:\\.\\d{3})+,\\d+$");

    public List<AiDraftWarning> validate(String output, CvAiPromptContext context) {
        if (output == null || output.isBlank()) {
            return List.of();
        }
        String normalizedOutput = normalize(output);
        String rawHaystack = haystack(context);
        String factHaystack = normalize(rawHaystack);
        Set<String> factNumbers = numbers(rawHaystack);

        Map<String, AiDraftWarning> warnings = new LinkedHashMap<>();
        for (TechTerm term : TECH_TERMS) {
            if (warnings.size() >= MAX_WARNINGS) {
                break;
            }
            if (!containsTerm(normalizedOutput, term.key())) {
                continue;
            }
            if (containsTerm(factHaystack, term.key())) {
                continue;
            }
            String key = AiDraftWarning.KIND_UNSUPPORTED_CLAIM + "|" + term.display();
            warnings.putIfAbsent(
                    key, new AiDraftWarning(AiDraftWarning.KIND_UNSUPPORTED_CLAIM, term.display()));
        }

        Matcher matcher = NUMERIC_CLAIM.matcher(output);
        while (matcher.find() && warnings.size() < MAX_WARNINGS) {
            String rawNumber = matcher.group(1);
            String normalizedNumber = normalizeNumber(rawNumber);
            if (factNumbers.contains(normalizedNumber)) {
                continue;
            }
            String key = AiDraftWarning.KIND_NUMERIC_CLAIM + "|" + normalizedNumber;
            String displayNumber = warningNumberValue(rawNumber, normalizedNumber);
            warnings.putIfAbsent(
                    key, new AiDraftWarning(AiDraftWarning.KIND_NUMERIC_CLAIM, displayNumber));
        }
        return List.copyOf(warnings.values());
    }

    /** Every fact the prompt was allowed to use, flattened into one comparison text. */
    static String haystack(CvAiPromptContext context) {
        CvAiSnapshot snapshot = context.snapshot();
        List<String> parts = new ArrayList<>();
        parts.add(snapshot.targetPosition());
        parts.add(snapshot.headline());
        parts.add(snapshot.currentText());
        for (CvAiSnapshot.Skill skill : snapshot.skills()) {
            if (!skill.verified()) {
                continue;
            }
            parts.add(skill.code());
            parts.add(skill.name());
            parts.add(skill.score() == null ? null : String.valueOf(skill.score()));
            parts.add(skill.level());
        }
        parts.addAll(snapshot.educations());
        parts.addAll(snapshot.certificates());
        parts.addAll(snapshot.internships());
        CvAiSnapshot.Project project = snapshot.project();
        if (project != null) {
            parts.add(project.name());
            parts.add(project.role());
            parts.add(project.techStack());
            parts.add(project.description());
            parts.add(project.repoUrl());
            parts.add(project.demoUrl());
        }
        StringBuilder builder = new StringBuilder();
        for (String part : parts) {
            if (part != null && !part.isBlank()) {
                builder.append(part).append('\n');
            }
        }
        return builder.toString();
    }

    /**
     * Lower-cases and folds punctuation so "REST_API", "REST API" and "rest api" match; common
     * technology spellings collapse to one key (k8s/Kubernetes, ReactJS/React, Node.js/NodeJS,
     * .NET/ASP.NET/dotnet).
     */
    static String normalize(String value) {
        if (value == null) {
            return "";
        }
        String lower = value.toLowerCase(Locale.ROOT);
        lower = lower.replaceAll("(?<![\\p{L}\\p{N}])k8s(?![\\p{L}\\p{N}])", " kubernetes ");
        lower = lower.replace("reactjs", " react ");
        lower = lower.replace("node.js", " nodejs ");
        lower = lower.replace("next.js", " nextjs ");
        lower = lower.replace("c#", " csharp ");
        lower = lower.replaceAll("\\.net(?![\\p{L}\\p{N}])", " dotnet ");
        lower = lower.replace('_', ' ');
        lower = lower.replace("/", " ");
        return lower.replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
    }

    private static boolean containsTerm(String normalizedText, String normalizedTerm) {
        if (normalizedText.isEmpty()) {
            return false;
        }
        return Pattern.compile(
                        "(?<![\\p{L}\\p{N}])"
                                + Pattern.quote(normalizedTerm)
                                + "(?![\\p{L}\\p{N}])")
                .matcher(normalizedText)
                .find();
    }

    private static Set<String> numbers(String normalizedText) {
        Set<String> result = new LinkedHashSet<>();
        Matcher matcher = NUMBER_TOKEN.matcher(normalizedText);
        while (matcher.find()) {
            result.add(normalizeNumber(matcher.group()));
        }
        return result;
    }

    private static String warningNumberValue(String raw, String normalized) {
        if (THOUSANDS_GROUPED.matcher(raw).matches()
                || US_THOUSANDS_DECIMAL.matcher(raw).matches()
                || EU_THOUSANDS_DECIMAL.matcher(raw).matches()) {
            return raw;
        }
        return normalized;
    }

    private static String normalizeNumber(String raw) {
        String value;
        if (THOUSANDS_GROUPED.matcher(raw).matches()) {
            value = raw.replace(".", "").replace(",", "");
        } else if (US_THOUSANDS_DECIMAL.matcher(raw).matches()) {
            value = raw.replace(",", "");
        } else if (EU_THOUSANDS_DECIMAL.matcher(raw).matches()) {
            value = raw.replace(".", "").replace(',', '.');
        } else {
            value = raw.replace(',', '.');
        }
        if (value.endsWith(".0")) {
            value = value.substring(0, value.length() - 2);
        }
        return value;
    }

    private static TechTerm tech(String display, String key) {
        return new TechTerm(display, key);
    }

    private record TechTerm(String display, String key) {}
}
