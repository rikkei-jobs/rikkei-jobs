package com.rikkei.jobs.candidate.service;

import com.rikkei.jobs.common.exception.PayloadTooLargeException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Validates HS-02 candidate uploads (certificate PDFs and profile images). The real type is decided
 * from the file content (magic bytes plus decoded image structure), never from the extension alone,
 * so renaming {@code .exe} to {@code .pdf} is rejected.
 */
@Component
public class CandidateFileValidator {

    public static final long MAX_FILE_BYTES = 5_242_880L;
    public static final int MAX_IMAGE_DIMENSION = 4_096;
    public static final long MAX_IMAGE_PIXELS = (long) MAX_IMAGE_DIMENSION * MAX_IMAGE_DIMENSION;

    private static final String INVALID_FORMAT_MESSAGE =
            "Định dạng tệp không hợp lệ. Chỉ chấp nhận PDF, JPG hoặc PNG";
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of("pdf", "jpg", "jpeg", "png");
    private static final Set<String> DANGEROUS_INTERMEDIATE_EXTENSIONS =
            Set.of(
                    "php",
                    "php3",
                    "php4",
                    "php5",
                    "phtml",
                    "phar",
                    "exe",
                    "dll",
                    "bat",
                    "cmd",
                    "sh",
                    "bash",
                    "ps1",
                    "js",
                    "mjs",
                    "cjs",
                    "jsp",
                    "jspx",
                    "asp",
                    "aspx",
                    "cgi",
                    "pl",
                    "py",
                    "rb",
                    "jar",
                    "war",
                    "svg",
                    "html",
                    "htm",
                    "xml",
                    "htaccess");
    private static final byte[] PDF_MAGIC = {0x25, 0x50, 0x44, 0x46, 0x2D}; // %PDF-
    private static final byte[] PNG_MAGIC = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
    private static final byte[][] FORBIDDEN_MARKUP_MARKERS = {
        "<svg".getBytes(StandardCharsets.US_ASCII),
        "<script".getBytes(StandardCharsets.US_ASCII),
        "<html".getBytes(StandardCharsets.US_ASCII),
        "<!doctype".getBytes(StandardCharsets.US_ASCII)
    };

    public ValidatedFile validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ValidationException("Tệp tải lên không được để trống");
        }

        String extension = validateFilename(file.getOriginalFilename());

        if (file.getSize() > MAX_FILE_BYTES) {
            throw new PayloadTooLargeException(
                    "Dung lượng tệp tải lên vượt quá giới hạn tối đa 5 MB");
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw new ValidationException("Không thể đọc dữ liệu tệp tải lên");
        }
        if (bytes.length == 0) {
            throw new ValidationException("Tệp tải lên không được để trống");
        }
        if (bytes.length > MAX_FILE_BYTES) {
            throw new PayloadTooLargeException(
                    "Dung lượng tệp tải lên vượt quá giới hạn tối đa 5 MB");
        }

        if (containsEmbeddedMarkup(bytes)) {
            throw new ValidationException(INVALID_FORMAT_MESSAGE);
        }

        boolean pdfExtension = "pdf".equals(extension);
        boolean jpgExtension = "jpg".equals(extension) || "jpeg".equals(extension);
        boolean pngExtension = "png".equals(extension);

        if (startsWith(bytes, PDF_MAGIC)) {
            if (!pdfExtension) {
                throw new ValidationException(
                        "Phần mở rộng tệp không khớp với định dạng PDF thực tế");
            }
            return new ValidatedFile(bytes, "application/pdf", "PDF", "pdf");
        }
        if (startsWith(bytes, PNG_MAGIC)) {
            if (!pngExtension) {
                throw new ValidationException(
                        "Phần mở rộng tệp không khớp với định dạng PNG thực tế");
            }
            validateDecodedImage(bytes, "png");
            return new ValidatedFile(bytes, "image/png", "PNG", "png");
        }
        if (isJpeg(bytes)) {
            if (!jpgExtension) {
                throw new ValidationException(
                        "Phần mở rộng tệp không khớp với định dạng JPG thực tế");
            }
            validateDecodedImage(bytes, "jpeg");
            return new ValidatedFile(bytes, "image/jpeg", "JPG", "jpg");
        }

        throw new ValidationException(INVALID_FORMAT_MESSAGE);
    }

    private static String validateFilename(String originalFilename) {
        if (originalFilename == null || originalFilename.isBlank()) {
            throw new ValidationException("Tên tệp không hợp lệ");
        }
        if (originalFilename.contains("..")
                || originalFilename.contains("/")
                || originalFilename.contains("\\")) {
            throw new ValidationException("Tên tệp không được chứa ký tự điều hướng đường dẫn");
        }
        for (int i = 0; i < originalFilename.length(); i++) {
            if (Character.isISOControl(originalFilename.charAt(i))) {
                throw new ValidationException("Tên tệp chứa ký tự điều khiển không hợp lệ");
            }
        }

        String[] parts = originalFilename.split("\\.", -1);
        if (parts.length < 2) {
            throw new ValidationException("Phần mở rộng tệp phải là .pdf, .jpg, .jpeg hoặc .png");
        }
        for (String part : parts) {
            if (part.trim().isEmpty()) {
                throw new ValidationException("Tên tệp không hợp lệ");
            }
        }
        for (int i = 1; i < parts.length - 1; i++) {
            String intermediate = parts[i].trim().toLowerCase(Locale.ROOT);
            if (DANGEROUS_INTERMEDIATE_EXTENSIONS.contains(intermediate)) {
                throw new ValidationException(
                        "Tên tệp chứa phần mở rộng trung gian không được phép");
            }
        }

        String rawExtension = parts[parts.length - 1];
        if (!rawExtension.equals(rawExtension.trim())) {
            throw new ValidationException("Phần mở rộng tệp phải là .pdf, .jpg, .jpeg hoặc .png");
        }
        String extension = rawExtension.toLowerCase(Locale.ROOT);
        if (!ALLOWED_EXTENSIONS.contains(extension)) {
            throw new ValidationException("Phần mở rộng tệp phải là .pdf, .jpg, .jpeg hoặc .png");
        }
        return extension;
    }

    private static boolean startsWith(byte[] bytes, byte[] prefix) {
        if (bytes.length < prefix.length) {
            return false;
        }
        for (int i = 0; i < prefix.length; i++) {
            if (bytes[i] != prefix[i]) {
                return false;
            }
        }
        return true;
    }

    private static boolean isJpeg(byte[] bytes) {
        return bytes.length >= 3
                && bytes[0] == (byte) 0xFF
                && bytes[1] == (byte) 0xD8
                && bytes[2] == (byte) 0xFF;
    }

    private static void validateDecodedImage(byte[] bytes, String expectedFormat) {
        try (ImageInputStream iis =
                ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            if (iis == null) {
                throw new ValidationException(INVALID_FORMAT_MESSAGE);
            }
            Iterator<ImageReader> readers = ImageIO.getImageReaders(iis);
            if (!readers.hasNext()) {
                throw new ValidationException(INVALID_FORMAT_MESSAGE);
            }
            ImageReader reader = readers.next();
            try {
                String formatName = reader.getFormatName();
                if (formatName == null || !expectedFormat.equalsIgnoreCase(formatName.trim())) {
                    throw new ValidationException(INVALID_FORMAT_MESSAGE);
                }
                reader.setInput(iis, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                validateDimensions(width, height);
                BufferedImage decoded = reader.read(0);
                if (decoded == null) {
                    throw new ValidationException(INVALID_FORMAT_MESSAGE);
                }
                validateDimensions(decoded.getWidth(), decoded.getHeight());
            } finally {
                reader.dispose();
            }
        } catch (ValidationException ex) {
            throw ex;
        } catch (IOException | RuntimeException ex) {
            throw new ValidationException(INVALID_FORMAT_MESSAGE);
        }
    }

    private static void validateDimensions(int width, int height) {
        if (width < 1 || height < 1) {
            throw new ValidationException(INVALID_FORMAT_MESSAGE);
        }
        if (width > MAX_IMAGE_DIMENSION
                || height > MAX_IMAGE_DIMENSION
                || (long) width * (long) height > MAX_IMAGE_PIXELS) {
            throw new ValidationException("Kích thước ảnh vượt quá giới hạn tối đa cho phép");
        }
    }

    private static boolean containsEmbeddedMarkup(byte[] bytes) {
        for (byte[] marker : FORBIDDEN_MARKUP_MARKERS) {
            if (indexOfAsciiIgnoreCase(bytes, marker) >= 0) {
                return true;
            }
        }
        return false;
    }

    private static int indexOfAsciiIgnoreCase(byte[] haystack, byte[] lowercaseNeedle) {
        int limit = haystack.length - lowercaseNeedle.length;
        for (int i = 0; i <= limit; i++) {
            boolean matched = true;
            for (int j = 0; j < lowercaseNeedle.length; j++) {
                byte b = haystack[i + j];
                if (b >= 'A' && b <= 'Z') {
                    b = (byte) (b + ('a' - 'A'));
                }
                if (b != lowercaseNeedle[j]) {
                    matched = false;
                    break;
                }
            }
            if (matched) {
                return i;
            }
        }
        return -1;
    }

    /** Validated payload with the content type and HS-02 file type derived from the bytes. */
    public record ValidatedFile(
            byte[] data, String contentType, String fileType, String extension) {}
}
