package com.rikkei.jobs.candidate.service;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.WriterException;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import com.rikkei.jobs.candidate.dto.CvContentResponse;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.springframework.stereotype.Component;

/**
 * Renders a CV into the Rikkei template PDF (HS-04): cobalt header with the brand mark, QR code to
 * the public profile page, and the six profile sections. Text is drawn with the embedded Be Vietnam
 * Pro family so Vietnamese diacritics render correctly and stay extractable/searchable.
 */
@Component
public class CvPdfRenderer {

    private static final float PAGE_MARGIN = 50f;
    private static final float HEADER_HEIGHT = 132f;
    private static final float FOOTER_HEIGHT = 46f;
    private static final float QR_SIZE = 88f;
    private static final float QR_PADDING = 6f;
    private static final float SECTION_GAP = 22f;

    // Design-token equivalents (Confident Royal Cobalt & Iron Obsidian palette).
    private static final float[] COBALT = {13f / 255, 85f / 255, 184f / 255};
    private static final float[] COBALT_DEEP = {10f / 255, 69f / 255, 150f / 255};
    private static final float[] LIGHT_ON_COBALT = {234f / 255, 241f / 255, 251f / 255};
    private static final float[] INK = {34f / 255, 38f / 255, 46f / 255};
    private static final float[] MUTED = {90f / 255, 100f / 255, 114f / 255};
    private static final float[] RULE = {213f / 255, 218f / 255, 225f / 255};
    private static final float[] VERIFIED_TINT = {208f / 255, 225f / 255, 249f / 255};
    private static final float[] SELF_TINT = {238f / 255, 241f / 255, 245f / 255};

    private static final String FONT_REGULAR = "/fonts/BeVietnamPro-Regular.ttf";
    private static final String FONT_SEMIBOLD = "/fonts/BeVietnamPro-SemiBold.ttf";
    private static final String FONT_BOLD = "/fonts/BeVietnamPro-Bold.ttf";

    public byte[] render(CvContentResponse content, String publicUrl) {
        try (PDDocument document = new PDDocument()) {
            PDType0Font regular = loadFont(document, FONT_REGULAR);
            PDType0Font semibold = loadFont(document, FONT_SEMIBOLD);
            PDType0Font bold = loadFont(document, FONT_BOLD);
            Fonts fonts = new Fonts(regular, semibold, bold);

            RenderState state = new RenderState(document, fonts, publicUrl);
            drawHeader(state, content);

            Cursor cursor = new Cursor(state, fonts);
            boolean first = true;
            for (CvContentResponse.Section section : content.sections()) {
                if (!first) {
                    cursor.advance(SECTION_GAP);
                }
                first = false;
                drawSectionHeader(cursor, section);
                for (CvContentResponse.Item item : section.items()) {
                    drawItem(cursor, section.type(), item);
                }
            }

            finishEveryPage(state);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            document.save(out);
            return out.toByteArray();
        } catch (IOException ex) {
            throw new UncheckedIOException("Không thể tạo tệp PDF cho CV", ex);
        }
    }

    private static PDType0Font loadFont(PDDocument document, String classpath) throws IOException {
        try (InputStream in = CvPdfRenderer.class.getResourceAsStream(classpath)) {
            if (in == null) {
                throw new IOException("Không tìm thấy phông chữ " + classpath);
            }
            return PDType0Font.load(document, in, true);
        }
    }

    private void drawHeader(RenderState state, CvContentResponse content) throws IOException {
        PDPage page = state.currentPage();
        float width = page.getMediaBox().getWidth();
        float top = page.getMediaBox().getHeight();

        // The page stream stays open until the next page starts; closing it here would silently
        // drop every later drawing instruction on this page, so never use try-with-resources.
        PDPageContentStream cs = state.contentStream();
        cs.setNonStrokingColor(COBALT[0], COBALT[1], COBALT[2]);
        cs.addRect(0, top - HEADER_HEIGHT, width, HEADER_HEIGHT);
        cs.fill();

        // Brand mark: three descending bars, the same motif as the web brand mark.
        cs.setNonStrokingColor(1f, 1f, 1f);
        float barX = PAGE_MARGIN;
        float barY = top - HEADER_HEIGHT + 34f;
        cs.addRect(barX, barY, 9f, 30f);
        cs.fill();
        cs.addRect(barX + 13f, barY + 9f, 9f, 21f);
        cs.fill();
        cs.addRect(barX + 26f, barY + 18f, 9f, 12f);
        cs.fill();

        cs.setNonStrokingColor(COBALT_DEEP[0], COBALT_DEEP[1], COBALT_DEEP[2]);
        cs.addRect(0, top - 4f, width, 4f);
        cs.fill();

        float textX = PAGE_MARGIN + 49f;
        cs.beginText();
        cs.setFont(state.fonts().bold(), 21f);
        cs.setNonStrokingColor(1f, 1f, 1f);
        cs.newLineAtOffset(textX, top - 70f);
        String title = firstNonBlank(content.fullName(), content.name(), "Ứng viên");
        showExtractableText(cs, safeText(state.fonts().bold(), title, 21f, 300f));
        cs.endText();

        String subtitle =
                content.targetPosition() == null || content.targetPosition().isBlank()
                        ? "Hồ sơ năng lực"
                        : content.targetPosition();
        float textWidth = width - PAGE_MARGIN - textX - QR_SIZE - 2 * QR_PADDING - 20f;
        drawLine(
                cs,
                state.fonts().semibold(),
                11.5f,
                textX,
                top - 90f,
                subtitle,
                LIGHT_ON_COBALT,
                textWidth);

        String contact = contactLine(content);
        if (!contact.isBlank()) {
            drawLine(
                    cs,
                    state.fonts().regular(),
                    9.5f,
                    textX,
                    top - 108f,
                    contact,
                    LIGHT_ON_COBALT,
                    textWidth);
        }

        drawQr(
                state,
                state.publicUrl(),
                width - PAGE_MARGIN - QR_SIZE - QR_PADDING,
                top - HEADER_HEIGHT + 16f);
        state.setCursorY(top - HEADER_HEIGHT - 32f);
    }

    private void drawQr(RenderState state, String publicUrl, float x, float y) throws IOException {
        PDImageXObject image = qrImage(state.document(), publicUrl);
        PDPageContentStream cs = state.contentStream();
        cs.setNonStrokingColor(1f, 1f, 1f);
        cs.addRect(
                x - QR_PADDING, y - QR_PADDING, QR_SIZE + 2 * QR_PADDING, QR_SIZE + 2 * QR_PADDING);
        cs.fill();
        cs.drawImage(image, x, y, QR_SIZE, QR_SIZE);
    }

    private PDImageXObject qrImage(PDDocument document, String publicUrl) throws IOException {
        Map<EncodeHintType, Object> hints = new EnumMap<>(EncodeHintType.class);
        hints.put(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M);
        hints.put(EncodeHintType.MARGIN, 0);
        try {
            BitMatrix matrix =
                    new QRCodeWriter().encode(publicUrl, BarcodeFormat.QR_CODE, 256, 256, hints);
            BufferedImage image =
                    new BufferedImage(
                            matrix.getWidth(), matrix.getHeight(), BufferedImage.TYPE_INT_RGB);
            for (int py = 0; py < matrix.getHeight(); py++) {
                for (int px = 0; px < matrix.getWidth(); px++) {
                    image.setRGB(px, py, matrix.get(px, py) ? 0x10131A : 0xFFFFFF);
                }
            }
            return LosslessFactory.createFromImage(document, image);
        } catch (WriterException ex) {
            throw new IOException("Không thể tạo mã QR cho hồ sơ công khai", ex);
        }
    }

    private static String contactLine(CvContentResponse content) {
        List<String> parts = new ArrayList<>();
        if (content.email() != null && !content.email().isBlank()) {
            parts.add(content.email());
        }
        if (content.phone() != null && !content.phone().isBlank()) {
            parts.add(content.phone());
        }
        if (content.address() != null && !content.address().isBlank()) {
            parts.add(content.address());
        }
        return String.join("   ·   ", parts);
    }

    private void drawSectionHeader(Cursor cursor, CvContentResponse.Section section)
            throws IOException {
        cursor.ensureSpace(34f);
        PDPageContentStream cs = cursor.stream();
        float x = PAGE_MARGIN;
        cs.setNonStrokingColor(COBALT[0], COBALT[1], COBALT[2]);
        drawLine(
                cs,
                cursor.fonts().bold(),
                12f,
                x,
                cursor.y(),
                section.label().toUpperCase(Locale.ROOT),
                COBALT,
                cursor.contentWidth());
        cs.setStrokingColor(COBALT[0], COBALT[1], COBALT[2]);
        cs.setLineWidth(1.2f);
        cs.moveTo(x, cursor.y() - 6f);
        cs.lineTo(x + 34f, cursor.y() - 6f);
        cs.stroke();
        cs.setStrokingColor(RULE[0], RULE[1], RULE[2]);
        cs.setLineWidth(0.6f);
        cs.moveTo(x + 40f, cursor.y() - 6f);
        cs.lineTo(x + cursor.contentWidth(), cursor.y() - 6f);
        cs.stroke();
        cursor.advance(16f);
    }

    private void drawItem(Cursor cursor, String sectionType, CvContentResponse.Item item)
            throws IOException {
        switch (sectionType) {
            case "SUMMARY" -> drawSummary(cursor, item);
            case "SKILLS" -> drawSkill(cursor, item);
            case "EDUCATION", "PROJECTS", "INTERNSHIP" -> drawDatedItem(cursor, item);
            case "CERTIFICATES" -> drawCertificate(cursor, item);
            default -> drawDatedItem(cursor, item);
        }
    }

    private void drawSummary(Cursor cursor, CvContentResponse.Item item) throws IOException {
        if (item.subtitle() != null && !item.subtitle().isBlank()) {
            cursor.ensureSpace(30f);
            drawLine(
                    cursor.stream(),
                    cursor.fonts().semibold(),
                    11f,
                    PAGE_MARGIN,
                    cursor.y(),
                    item.subtitle(),
                    COBALT,
                    cursor.contentWidth());
            cursor.advance(15f);
        }
        for (String line :
                wrap(item.description(), cursor.fonts().regular(), 10f, cursor.contentWidth())) {
            cursor.ensureSpace(15f);
            drawLine(
                    cursor.stream(),
                    cursor.fonts().regular(),
                    10f,
                    PAGE_MARGIN,
                    cursor.y(),
                    line,
                    INK,
                    cursor.contentWidth());
            cursor.advance(15f);
        }
        cursor.advance(8f);
    }

    private void drawSkill(Cursor cursor, CvContentResponse.Item item) throws IOException {
        cursor.ensureSpace(20f);
        float right = PAGE_MARGIN + cursor.contentWidth();
        // Reserve fixed name and code columns so neighbours never collide.
        float nameWidth = 155f;
        float codeX = PAGE_MARGIN + nameWidth + 10f;
        float codeWidth = 85f;
        String name =
                item.title() == null || item.title().isBlank() ? item.subtitle() : item.title();
        String code = item.subtitle() == null ? "" : item.subtitle();
        String levelText = item.level() == null ? "" : levelLabel(item.level());
        String meta =
                item.score() == null
                        ? ""
                        : formatScore(item.score())
                                + (levelText.isBlank() ? "" : " · " + levelText);
        String tag = item.verified() ? "[Đã xác thực]" : "[Tự khai]";
        float tagWidth = measure(cursor.fonts().regular(), 8f, tag) + 10f;
        float tagX = right - tagWidth;
        float[] badgeBg = item.verified() ? VERIFIED_TINT : SELF_TINT;
        float[] badgeFg = item.verified() ? COBALT_DEEP : MUTED;

        PDPageContentStream cs = cursor.stream();
        cs.setNonStrokingColor(INK[0], INK[1], INK[2]);
        drawLine(
                cs, cursor.fonts().semibold(), 9.5f, PAGE_MARGIN, cursor.y(), name, INK, nameWidth);

        if (!code.isBlank()) {
            drawLine(cs, cursor.fonts().regular(), 8.5f, codeX, cursor.y(), code, MUTED, codeWidth);
        }

        cs.setNonStrokingColor(badgeBg[0], badgeBg[1], badgeBg[2]);
        cs.addRect(tagX, cursor.y() - 4f, tagWidth, 11.5f);
        cs.fill();
        drawLine(
                cs,
                cursor.fonts().regular(),
                8f,
                tagX + 5f,
                cursor.y() + 0.5f,
                tag,
                badgeFg,
                tagWidth - 8f);

        if (!meta.isBlank()) {
            float metaMaxRight = tagX - 10f;
            float metaMinLeft = codeX + codeWidth + 8f;
            float metaMaxWidth = Math.max(40f, metaMaxRight - metaMinLeft);
            float metaWidth = Math.min(measure(cursor.fonts().semibold(), 9f, meta), metaMaxWidth);
            drawLine(
                    cs,
                    cursor.fonts().semibold(),
                    9f,
                    metaMaxRight - metaWidth,
                    cursor.y(),
                    meta,
                    INK,
                    metaMaxWidth);
        }
        cursor.advance(17f);
    }

    private void drawDatedItem(Cursor cursor, CvContentResponse.Item item) throws IOException {
        cursor.ensureSpace(40f);
        float right = PAGE_MARGIN + cursor.contentWidth();
        PDPageContentStream cs = cursor.stream();

        String period = item.period() == null ? "" : item.period();
        float periodWidth = period.isBlank() ? 0f : measure(cursor.fonts().regular(), 9f, period);
        float titleWidth = Math.max(120f, cursor.contentWidth() - periodWidth - 16f);
        drawLine(
                cs,
                cursor.fonts().semibold(),
                10.5f,
                PAGE_MARGIN,
                cursor.y(),
                item.title(),
                INK,
                titleWidth);
        if (!period.isBlank()) {
            drawLine(
                    cs,
                    cursor.fonts().regular(),
                    9f,
                    right - periodWidth,
                    cursor.y(),
                    period,
                    MUTED,
                    cursor.contentWidth());
        }
        cursor.advance(14f);

        String subtitle = item.subtitle() == null ? "" : item.subtitle();
        if (!subtitle.isBlank()) {
            drawLine(
                    cs,
                    cursor.fonts().regular(),
                    9.5f,
                    PAGE_MARGIN,
                    cursor.y(),
                    subtitle,
                    MUTED,
                    cursor.contentWidth());
            cursor.advance(13.5f);
        }
        for (String line :
                wrap(item.description(), cursor.fonts().regular(), 9.5f, cursor.contentWidth())) {
            cursor.ensureSpace(14f);
            drawLine(
                    cursor.stream(),
                    cursor.fonts().regular(),
                    9.5f,
                    PAGE_MARGIN,
                    cursor.y(),
                    line,
                    INK,
                    cursor.contentWidth());
            cursor.advance(13.5f);
        }
        if (item.techStack() != null && !item.techStack().isBlank()) {
            for (String line :
                    wrap(
                            "Công nghệ: " + item.techStack(),
                            cursor.fonts().regular(),
                            9f,
                            cursor.contentWidth())) {
                cursor.ensureSpace(13f);
                drawLine(
                        cursor.stream(),
                        cursor.fonts().regular(),
                        9f,
                        PAGE_MARGIN,
                        cursor.y(),
                        line,
                        COBALT_DEEP,
                        cursor.contentWidth());
                cursor.advance(13f);
            }
        }
        for (String detail : item.details()) {
            for (String line :
                    wrap("•  " + detail, cursor.fonts().regular(), 8.5f, cursor.contentWidth())) {
                cursor.ensureSpace(12.5f);
                drawLine(
                        cursor.stream(),
                        cursor.fonts().regular(),
                        8.5f,
                        PAGE_MARGIN,
                        cursor.y(),
                        line,
                        MUTED,
                        cursor.contentWidth());
                cursor.advance(12.5f);
            }
        }
        cursor.advance(10f);
    }

    private void drawCertificate(Cursor cursor, CvContentResponse.Item item) throws IOException {
        cursor.ensureSpace(34f);
        float right = PAGE_MARGIN + cursor.contentWidth();
        PDPageContentStream cs = cursor.stream();
        String period = item.period() == null ? "" : item.period();
        float periodWidth = period.isBlank() ? 0f : measure(cursor.fonts().regular(), 9f, period);
        drawLine(
                cs,
                cursor.fonts().semibold(),
                10f,
                PAGE_MARGIN,
                cursor.y(),
                item.title(),
                INK,
                Math.max(140f, cursor.contentWidth() - periodWidth - 16f));
        if (!period.isBlank()) {
            drawLine(
                    cs,
                    cursor.fonts().regular(),
                    9f,
                    right - periodWidth,
                    cursor.y(),
                    period,
                    MUTED,
                    cursor.contentWidth());
        }
        cursor.advance(13.5f);
        String issuer = item.subtitle() == null ? "" : item.subtitle();
        String details = item.details().isEmpty() ? "" : String.join("  ·  ", item.details());
        String meta = issuer + (issuer.isBlank() || details.isBlank() ? "" : "  ·  ") + details;
        if (!meta.isBlank()) {
            for (String line : wrap(meta, cursor.fonts().regular(), 9f, cursor.contentWidth())) {
                cursor.ensureSpace(13f);
                drawLine(
                        cursor.stream(),
                        cursor.fonts().regular(),
                        9f,
                        PAGE_MARGIN,
                        cursor.y(),
                        line,
                        MUTED,
                        cursor.contentWidth());
                cursor.advance(13f);
            }
        }
        cursor.advance(9f);
    }

    /** Draws the footer and page number on every page; must run once per page at the end. */
    private void finishEveryPage(RenderState state) throws IOException {
        List<PDPage> pages = state.documentPages();
        for (int index = 0; index < pages.size(); index++) {
            PDPage page = pages.get(index);
            float width = page.getMediaBox().getWidth();
            try (PDPageContentStream cs =
                    new PDPageContentStream(
                            state.document(),
                            page,
                            PDPageContentStream.AppendMode.APPEND,
                            true,
                            true)) {
                cs.setStrokingColor(RULE[0], RULE[1], RULE[2]);
                cs.setLineWidth(0.6f);
                cs.moveTo(PAGE_MARGIN, FOOTER_HEIGHT + 10f);
                cs.lineTo(width - PAGE_MARGIN, FOOTER_HEIGHT + 10f);
                cs.stroke();

                String footer = "Rikkei Jobs · Hồ sơ năng lực được xác thực · " + state.publicUrl();
                drawLine(
                        cs,
                        state.fonts().regular(),
                        8f,
                        PAGE_MARGIN,
                        FOOTER_HEIGHT - 4f,
                        footer,
                        MUTED,
                        width - 2 * PAGE_MARGIN - 60f);
                String pageLabel = "Trang " + (index + 1) + "/" + pages.size();
                float pageWidth = measure(state.fonts().regular(), 8f, pageLabel);
                drawLine(
                        cs,
                        state.fonts().regular(),
                        8f,
                        width - PAGE_MARGIN - pageWidth,
                        FOOTER_HEIGHT - 4f,
                        pageLabel,
                        MUTED,
                        100f);
            }
        }
    }

    private static void drawLine(
            PDPageContentStream cs,
            PDType0Font font,
            float size,
            float x,
            float y,
            String text,
            float[] color,
            float maxWidth)
            throws IOException {
        if (text == null || text.isBlank()) {
            return;
        }
        cs.beginText();
        cs.setFont(font, size);
        cs.setNonStrokingColor(color[0], color[1], color[2]);
        cs.newLineAtOffset(x, y);
        showExtractableText(cs, safeText(font, text, size, maxWidth));
        cs.endText();
    }

    /** Prevents font ligatures without Unicode mappings from corrupting the PDF text layer. */
    private static void showExtractableText(PDPageContentStream cs, String text)
            throws IOException {
        for (int index = 0; index < text.length(); index++) {
            cs.showText(String.valueOf(text.charAt(index)));
        }
    }

    /** Clips text to {@code maxWidth} and replaces glyphs the embedded font cannot encode. */
    private static String safeText(PDType0Font font, String text, float size, float maxWidth)
            throws IOException {
        String clean = sanitize(text);
        if (maxWidth <= 0f) {
            return clean;
        }
        if (measure(font, size, clean) <= maxWidth) {
            return encodeOrClean(font, clean);
        }
        StringBuilder builder = new StringBuilder();
        for (int i = 0; i < clean.length(); i++) {
            String candidate = builder.toString() + clean.charAt(i);
            if (measure(font, size, candidate + "…") > maxWidth) {
                return encodeOrClean(font, builder + "…");
            }
            builder.append(clean.charAt(i));
        }
        return encodeOrClean(font, builder.toString());
    }

    private static String encodeOrClean(PDType0Font font, String text) {
        try {
            font.encode(text);
            return text;
        } catch (IllegalArgumentException | IOException ex) {
            StringBuilder builder = new StringBuilder(text.length());
            for (char ch : text.toCharArray()) {
                try {
                    font.encode(String.valueOf(ch));
                    builder.append(ch);
                } catch (IllegalArgumentException | IOException ignored) {
                    builder.append('?');
                }
            }
            return builder.toString();
        }
    }

    /** Removes control characters and non-BMP code points that cannot be drawn on a PDF line. */
    private static String sanitize(String text) {
        if (text == null) {
            return "";
        }
        StringBuilder builder = new StringBuilder(text.length());
        text.codePoints()
                .filter(cp -> !Character.isISOControl(cp))
                .filter(cp -> cp <= Character.MAX_VALUE)
                .forEach(builder::appendCodePoint);
        return builder.toString();
    }

    private static float measure(PDType0Font font, float size, String text) throws IOException {
        if (text == null || text.isEmpty()) {
            return 0f;
        }
        String safe = encodeOrClean(font, sanitize(text));
        return font.getStringWidth(safe) / 1000f * size;
    }

    private static List<String> wrap(String text, PDType0Font font, float size, float maxWidth)
            throws IOException {
        List<String> lines = new ArrayList<>();
        if (text == null || text.isBlank()) {
            return lines;
        }
        for (String paragraph : sanitize(text).split("\\R")) {
            if (paragraph.isBlank()) {
                continue;
            }
            StringBuilder current = new StringBuilder();
            for (String word : paragraph.trim().split("\\s+")) {
                String candidate = current.isEmpty() ? word : current + " " + word;
                if (measure(font, size, candidate) <= maxWidth || current.isEmpty()) {
                    current = new StringBuilder(candidate);
                } else {
                    lines.add(encodeOrClean(font, current.toString()));
                    current = new StringBuilder(word);
                }
            }
            if (!current.isEmpty()) {
                lines.add(encodeOrClean(font, current.toString()));
            }
        }
        return lines;
    }

    private static String firstNonBlank(String... candidates) {
        for (String candidate : candidates) {
            if (candidate != null && !candidate.isBlank()) {
                return candidate;
            }
        }
        return "";
    }

    private static String formatScore(BigDecimal score) {
        return score.stripTrailingZeros().toPlainString();
    }

    /** Vietnamese proficiency band, matching the builder preview labels. */
    private static String levelLabel(String level) {
        return switch (level) {
            case "BASIC" -> "Cơ bản";
            case "INTERMEDIATE" -> "Trung cấp";
            case "ADVANCED" -> "Thành thạo";
            case "EXPERT" -> "Chuyên gia";
            default -> "";
        };
    }

    private record Fonts(PDType0Font regular, PDType0Font semibold, PDType0Font bold) {}

    /** Page-level state: the document, fonts, public URL and the content streams per page. */
    private static final class RenderState {

        private final PDDocument document;
        private final Fonts fonts;
        private final String publicUrl;
        private PDPage currentPage;
        private PDPageContentStream stream;
        private float cursorY;

        RenderState(PDDocument document, Fonts fonts, String publicUrl) {
            this.document = document;
            this.fonts = fonts;
            this.publicUrl = publicUrl;
            newPage();
        }

        void newPage() {
            closeStream();
            PDPage page = new PDPage(PDRectangle.A4);
            document.addPage(page);
            currentPage = page;
            try {
                stream =
                        new PDPageContentStream(
                                document, page, PDPageContentStream.AppendMode.APPEND, true, true);
            } catch (IOException ex) {
                throw new UncheckedIOException(ex);
            }
            cursorY = page.getMediaBox().getHeight() - FOOTER_HEIGHT;
        }

        void closeStream() {
            if (stream != null) {
                try {
                    stream.close();
                } catch (IOException ex) {
                    throw new UncheckedIOException(ex);
                }
                stream = null;
            }
        }

        PDDocument document() {
            return document;
        }

        Fonts fonts() {
            return fonts;
        }

        String publicUrl() {
            return publicUrl;
        }

        PDPage currentPage() {
            return currentPage;
        }

        PDPageContentStream contentStream() {
            return stream;
        }

        float cursorY() {
            return cursorY;
        }

        void setCursorY(float y) {
            this.cursorY = y;
        }

        List<PDPage> documentPages() {
            closeStream();
            List<PDPage> pages = new ArrayList<>();
            document.getPages().forEach(pages::add);
            return pages;
        }
    }

    /** Flow cursor that wraps to a fresh page when the next block would overflow the footer. */
    private static final class Cursor {

        private final RenderState state;
        private final Fonts fonts;

        Cursor(RenderState state, Fonts fonts) {
            this.state = state;
            this.fonts = fonts;
        }

        Fonts fonts() {
            return fonts;
        }

        float y() {
            return state.cursorY();
        }

        float contentWidth() {
            return state.currentPage().getMediaBox().getWidth() - 2 * PAGE_MARGIN;
        }

        PDPageContentStream stream() {
            return state.contentStream();
        }

        void advance(float points) {
            state.setCursorY(state.cursorY() - points);
        }

        void ensureSpace(float needed) {
            if (state.cursorY() - needed < FOOTER_HEIGHT + 24f) {
                state.newPage();
            }
        }
    }
}
