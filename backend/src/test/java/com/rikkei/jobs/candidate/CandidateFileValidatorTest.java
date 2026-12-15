package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.rikkei.jobs.candidate.service.CandidateFileValidator;
import com.rikkei.jobs.common.exception.PayloadTooLargeException;
import com.rikkei.jobs.common.exception.ValidationException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

/** HS-02 upload rules: content-based type detection, 5 MB boundary and extension mismatch. */
class CandidateFileValidatorTest {

    private final CandidateFileValidator validator = new CandidateFileValidator();

    @Test
    @DisplayName("Accepts a 4 MB PDF and reports the type derived from magic bytes")
    void acceptsFourMegabytePdf() {
        byte[] bytes = new byte[4 * 1024 * 1024];
        System.arraycopy("%PDF-1.7\n".getBytes(StandardCharsets.US_ASCII), 0, bytes, 0, 9);
        Arrays.fill(bytes, 9, bytes.length, (byte) ' ');

        var result =
                validator.validate(
                        new MockMultipartFile("file", "certificate.pdf", "application/pdf", bytes));

        assertEquals("PDF", result.fileType());
        assertEquals("application/pdf", result.contentType());
    }

    @Test
    @DisplayName("Rejects an upload above the 5 MB boundary")
    void rejectsSixMegabyteFile() {
        byte[] bytes = new byte[6 * 1024 * 1024];
        System.arraycopy("%PDF-1.7\n".getBytes(StandardCharsets.US_ASCII), 0, bytes, 0, 9);

        assertThrows(
                PayloadTooLargeException.class,
                () ->
                        validator.validate(
                                new MockMultipartFile(
                                        "file", "big.pdf", "application/pdf", bytes)));
    }

    @Test
    @DisplayName("Rejects an executable renamed to .pdf because content is not a PDF")
    void rejectsExeRenamedToPdf() {
        byte[] bytes = new byte[] {0x4D, 0x5A, (byte) 0x90, 0x00, 0x03, 0x00, 0x00, 0x00};

        assertThrows(
                ValidationException.class,
                () ->
                        validator.validate(
                                new MockMultipartFile(
                                        "file", "malware.pdf", "application/pdf", bytes)));
    }

    @Test
    @DisplayName("Rejects a real PNG whose extension claims PDF")
    void rejectsExtensionMismatch() {
        byte[] png = new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};

        assertThrows(
                ValidationException.class,
                () ->
                        validator.validate(
                                new MockMultipartFile(
                                        "file", "image.pdf", "application/pdf", png)));
    }

    @Test
    @DisplayName("Rejects dangerous intermediate extensions and path traversal names")
    void rejectsUnsafeNames() {
        byte[] pdf = "%PDF-1.4".getBytes(StandardCharsets.US_ASCII);

        assertThrows(
                ValidationException.class,
                () ->
                        validator.validate(
                                new MockMultipartFile(
                                        "file", "cert.exe.pdf", "application/pdf", pdf)));
        assertThrows(
                ValidationException.class,
                () ->
                        validator.validate(
                                new MockMultipartFile(
                                        "file", "../cert.pdf", "application/pdf", pdf)));
    }

    @Test
    @DisplayName("Rejects an empty upload")
    void rejectsEmptyFile() {
        assertThrows(
                ValidationException.class,
                () ->
                        validator.validate(
                                new MockMultipartFile(
                                        "file", "empty.pdf", "application/pdf", new byte[0])));
    }
}
