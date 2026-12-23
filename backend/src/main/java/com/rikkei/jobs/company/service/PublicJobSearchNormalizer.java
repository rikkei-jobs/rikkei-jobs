package com.rikkei.jobs.company.service;

import com.rikkei.jobs.assessment.dto.SkillDto;
import com.rikkei.jobs.assessment.service.SkillCatalogService;
import com.rikkei.jobs.common.exception.ValidationException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Pure input normalization, Vietnamese accent folding, LIKE-wildcard escaping, and validation
 * utilities for public job search. Mirrors PostgreSQL {@code translate(lower(...))} without
 * requiring database extensions or Flyway migrations.
 */
public final class PublicJobSearchNormalizer {

    public static final int MAX_QUERY_LENGTH = 120;
    public static final int MAX_LOCATION_LENGTH = 120;
    public static final int MAX_SKILL_CODES = 10;
    public static final int MAX_SKILL_CODE_LENGTH = 50;
    public static final String SORT_NEWEST = "newest";
    public static final String SORT_DEADLINE_ASC = "deadline_asc";
    public static final String SORT_MATCH = "match";
    public static final int MAX_POSITION_LENGTH = 150;
    private static final Set<String> LEVELS =
            Set.of("INTERN", "FRESHER", "JUNIOR", "MIDDLE", "SENIOR");
    private static final Set<String> TYPES =
            Set.of("RECRUITMENT", "FULLTIME", "PARTTIME", "INTERNSHIP");

    private static final String VI_LOWER_CHARS =
            "àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ";
    private static final String VI_UPPER_CHARS =
            "ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ";
    private static final String VI_ASCII_LOWER =
            "aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd";

    public static final String PG_TRANSLATE_FROM = VI_LOWER_CHARS + VI_UPPER_CHARS;
    public static final String PG_TRANSLATE_TO = VI_ASCII_LOWER + VI_ASCII_LOWER;

    private static final Pattern SKILL_CODE_PATTERN = Pattern.compile("^[A-Z0-9_]+$");

    private PublicJobSearchNormalizer() {}

    public static String normalizeSearchPattern(String rawQuery) {
        if (rawQuery == null) {
            return null;
        }
        String trimmed = rawQuery.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > MAX_QUERY_LENGTH) {
            throw new ValidationException("Từ khóa tìm kiếm tối đa 120 ký tự");
        }
        String nfc = Normalizer.normalize(trimmed, Normalizer.Form.NFC);
        String lower = nfc.toLowerCase(Locale.ROOT);
        StringBuilder folded = new StringBuilder(lower.length());
        for (int i = 0; i < lower.length(); i++) {
            char ch = lower.charAt(i);
            int idx = VI_LOWER_CHARS.indexOf(ch);
            if (idx >= 0) {
                folded.append(VI_ASCII_LOWER.charAt(idx));
            } else if (Character.getType(ch) != Character.NON_SPACING_MARK) {
                folded.append(ch);
            }
        }
        if (folded.isEmpty()) {
            return null;
        }
        String escaped = folded.toString().replace("!", "!!").replace("%", "!%").replace("_", "!_");
        return "%" + escaped + "%";
    }

    public static String normalizeLocation(String rawLocation) {
        if (rawLocation == null) {
            return null;
        }
        String trimmed = rawLocation.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > MAX_LOCATION_LENGTH) {
            throw new ValidationException("Địa điểm tối đa 120 ký tự");
        }
        return Normalizer.normalize(trimmed, Normalizer.Form.NFC);
    }

    public static String normalizeSort(String rawSort) {
        if (rawSort == null || rawSort.trim().isEmpty()) {
            return SORT_NEWEST;
        }
        String trimmed = rawSort.trim();
        if (SORT_NEWEST.equals(trimmed)
                || SORT_DEADLINE_ASC.equals(trimmed)
                || SORT_MATCH.equals(trimmed)) {
            return trimmed;
        }
        throw new ValidationException("Tham số sắp xếp chỉ hỗ trợ newest, match hoặc deadline_asc");
    }

    public static String normalizePosition(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.length() > MAX_POSITION_LENGTH) {
            throw new ValidationException("Vị trí tối đa 150 ký tự");
        }
        return Normalizer.normalize(trimmed, Normalizer.Form.NFC);
    }

    public static String normalizeLevel(String raw) {
        return normalizeChoice(raw, LEVELS, "Cấp độ không hợp lệ");
    }

    public static String normalizeType(String raw) {
        return normalizeChoice(raw, TYPES, "Loại tin không hợp lệ");
    }

    private static String normalizeChoice(String raw, Set<String> allowed, String message) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String value = raw.trim().toUpperCase(Locale.ROOT);
        if (!allowed.contains(value)) {
            throw new ValidationException(message);
        }
        return value;
    }

    public static List<String> normalizeAndValidateSkillCodes(
            List<String> rawSkillCodes, SkillCatalogService skillCatalogService) {
        if (rawSkillCodes == null || rawSkillCodes.isEmpty()) {
            return List.of();
        }
        Set<String> deduplicated = new LinkedHashSet<>();
        for (String rawEntry : rawSkillCodes) {
            if (rawEntry == null) {
                continue;
            }
            String trimmedEntry = rawEntry.trim();
            if (trimmedEntry.isEmpty()) {
                continue;
            }
            boolean hasComma = trimmedEntry.indexOf(',') >= 0;
            String[] parts = trimmedEntry.split(",", -1);
            int addedInEntry = 0;
            for (String part : parts) {
                String token = part.trim().toUpperCase(Locale.ROOT);
                if (token.isEmpty()) {
                    continue;
                }
                if (token.length() > MAX_SKILL_CODE_LENGTH
                        || !SKILL_CODE_PATTERN.matcher(token).matches()) {
                    throw new ValidationException("Mã kỹ năng không đúng định dạng: " + token);
                }
                deduplicated.add(token);
                addedInEntry++;
                if (deduplicated.size() > MAX_SKILL_CODES) {
                    throw new ValidationException("Chỉ được chọn tối đa 10 mã kỹ năng");
                }
            }
            if (hasComma && addedInEntry == 0) {
                throw new ValidationException("Danh sách mã kỹ năng không hợp lệ");
            }
        }
        if (deduplicated.isEmpty()) {
            return List.of();
        }
        List<String> normalizedCodes = new ArrayList<>(deduplicated);
        Map<String, SkillDto> found = skillCatalogService.findByCodes(normalizedCodes);
        for (String code : normalizedCodes) {
            if (!found.containsKey(code)) {
                throw new ValidationException("Mã kỹ năng không tồn tại: " + code);
            }
        }
        return List.copyOf(normalizedCodes);
    }

    public static boolean isMatchingCompanyName(String profileName, String jobCompanyName) {
        String normalizedProfile = normalizeNameForComparison(profileName);
        String normalizedJob = normalizeNameForComparison(jobCompanyName);
        return normalizedProfile != null
                && normalizedJob != null
                && normalizedProfile.equalsIgnoreCase(normalizedJob);
    }

    private static String normalizeNameForComparison(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.isEmpty() ? null : Normalizer.normalize(trimmed, Normalizer.Form.NFC);
    }
}
