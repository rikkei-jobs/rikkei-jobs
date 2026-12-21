package com.rikkei.jobs.learning.service;

import com.rikkei.jobs.learning.dto.StaffUpskillingCandidateDto;
import com.rikkei.jobs.learning.dto.StaffUpskillingEnrollmentDto;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.util.List;
import java.util.stream.Collectors;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

/**
 * DT-04: renders the filtered STAFF cohort as a single-sheet {@code .xlsx} workbook (Apache POI,
 * same license family as the PDFBox CV export). One row per candidate; missing skills and
 * enrollments are joined into their columns so the file mirrors the on-screen table exactly.
 */
@Component
public class StaffUpskillingExcelExporter {

    private static final String[] HEADERS = {
        "Ứng viên",
        "Lớp",
        "Khoá",
        "Mục tiêu",
        "Mức sẵn sàng (%)",
        "Kỹ năng còn thiếu",
        "Khoá học đã ghi danh"
    };
    private static final int[] COLUMN_WIDTHS = {22, 16, 10, 26, 16, 48, 64};

    public byte[] export(List<StaffUpskillingCandidateDto> rows) {
        try (Workbook workbook = new XSSFWorkbook();
                ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("Dao tao bo sung");
            CellStyle headerStyle = workbook.createCellStyle();
            Font headerFont = workbook.createFont();
            headerFont.setBold(true);
            headerStyle.setFont(headerFont);

            Row header = sheet.createRow(0);
            for (int index = 0; index < HEADERS.length; index++) {
                Cell cell = header.createCell(index);
                cell.setCellValue(HEADERS[index]);
                cell.setCellStyle(headerStyle);
                sheet.setColumnWidth(index, COLUMN_WIDTHS[index] * 256);
            }
            sheet.createFreezePane(0, 1);

            int rowIndex = 1;
            for (StaffUpskillingCandidateDto candidate : rows) {
                Row row = sheet.createRow(rowIndex++);
                row.createCell(0).setCellValue(nullToEmpty(candidate.candidateName()));
                row.createCell(1).setCellValue(nullToEmpty(candidate.classCode()));
                row.createCell(2).setCellValue(nullToEmpty(candidate.courseName()));
                row.createCell(3)
                        .setCellValue(
                                candidate.target() == null
                                        ? ""
                                        : nullToEmpty(candidate.target().name()));
                Cell readiness = row.createCell(4);
                if (candidate.readiness() != null) {
                    readiness.setCellValue(candidate.readiness());
                }
                row.createCell(5)
                        .setCellValue(
                                candidate.missingSkills().stream()
                                        .map(
                                                missing ->
                                                        missing.skillName()
                                                                + " (thiếu "
                                                                + formatNumber(missing.gap())
                                                                + ")")
                                        .collect(Collectors.joining("; ")));
                row.createCell(6)
                        .setCellValue(
                                candidate.enrollments().stream()
                                        .map(StaffUpskillingExcelExporter::formatEnrollment)
                                        .collect(Collectors.joining("; ")));
            }

            workbook.write(buffer);
            return buffer.toByteArray();
        } catch (IOException ex) {
            throw new UncheckedIOException("Không xuất được file Excel đào tạo bổ sung", ex);
        }
    }

    private static String formatEnrollment(StaffUpskillingEnrollmentDto enrollment) {
        String course =
                enrollment.courseName() != null
                        ? enrollment.courseName()
                        : enrollment.lmsCourseId();
        StringBuilder text =
                new StringBuilder(course)
                        .append(" [")
                        .append(enrollment.status())
                        .append("] ")
                        .append(enrollment.progress())
                        .append('%');
        if (enrollment.score() != null) {
            text.append(" · điểm ").append(formatNumber(enrollment.score()));
        }
        return text.toString();
    }

    private static String formatNumber(BigDecimal value) {
        return value == null ? "" : value.stripTrailingZeros().toPlainString();
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }
}
