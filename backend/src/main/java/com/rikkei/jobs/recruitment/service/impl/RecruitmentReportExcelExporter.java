package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.recruitment.dto.RecruitmentFunnelStepDto;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportCompanyRowDto;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportJobRowDto;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportResponse;
import com.rikkei.jobs.recruitment.dto.RecruitmentReportTotalsDto;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.springframework.stereotype.Component;

/**
 * Dependency-free OOXML SpreadsheetML (.xlsx) exporter generating genuine 3-sheet Excel workbooks
 * ({@code Tổng quan}, {@code Theo JD}, {@code Theo doanh nghiệp}) for UT-05 without introducing
 * external dependencies. Neutralizes formula-injection prefixes on all text cells.
 */
@Component
public class RecruitmentReportExcelExporter {

    private static final String SHEET_OVERVIEW = "Tổng quan";
    private static final String SHEET_BY_JOB = "Theo JD";
    private static final String SHEET_BY_COMPANY = "Theo doanh nghiệp";

    public byte[] exportWorkbook(RecruitmentReportResponse report) {
        String overviewXml = buildOverviewSheet(report);
        String byJobXml = buildByJobSheet(report);
        String byCompanyXml = buildByCompanySheet(report);

        try (ByteArrayOutputStream baos = new ByteArrayOutputStream();
                ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {
            writeEntry(zos, "[Content_Types].xml", contentTypesXml());
            writeEntry(zos, "_rels/.rels", rootRelsXml());
            writeEntry(zos, "xl/workbook.xml", workbookXml());
            writeEntry(zos, "xl/_rels/workbook.xml.rels", workbookRelsXml());
            writeEntry(zos, "xl/styles.xml", stylesXml());
            writeEntry(zos, "xl/worksheets/sheet1.xml", overviewXml);
            writeEntry(zos, "xl/worksheets/sheet2.xml", byJobXml);
            writeEntry(zos, "xl/worksheets/sheet3.xml", byCompanyXml);
            zos.finish();
            return baos.toByteArray();
        } catch (IOException ex) {
            throw new UncheckedIOException("Không thể tạo tệp Excel báo cáo tuyển dụng.", ex);
        }
    }

    private static String buildOverviewSheet(RecruitmentReportResponse report) {
        List<List<CellValue>> rows = new ArrayList<>();
        rows.add(
                List.of(
                        textHeader("BÁO CÁO HIỆU QUẢ TUYỂN DỤNG (UT-05)"),
                        text("Từ ngày: " + report.from()),
                        text("Đến ngày: " + report.to())));
        rows.add(List.of());
        rows.add(
                List.of(
                        textHeader("Chỉ số tổng hợp"),
                        textHeader("Giá trị"),
                        textHeader("Đơn vị / Ghi chú")));

        RecruitmentReportTotalsDto totals = report.totals();
        rows.add(List.of(text("Tổng lượt xem JD"), number(totals.views()), text("lượt xem")));
        rows.add(List.of(text("Tổng số ứng tuyển"), number(totals.applied()), text("hồ sơ")));
        rows.add(
                List.of(
                        text("Số ứng viên vào phỏng vấn"),
                        number(totals.interview()),
                        text("ứng viên")));
        rows.add(List.of(text("Tổng số Offer đã gửi"), number(totals.offer()), text("offer")));
        rows.add(
                List.of(
                        text("Tổng số ứng viên nhận việc (HIRED)"),
                        number(totals.hired()),
                        text("ứng viên")));
        rows.add(
                List.of(
                        text("Tỷ lệ Xem JD -> Ứng tuyển"),
                        number(totals.viewToApplyRate()),
                        text("%")));
        rows.add(
                List.of(
                        text("Tỷ lệ Ứng tuyển -> Phỏng vấn"),
                        number(totals.applyToInterviewRate()),
                        text("%")));
        rows.add(
                List.of(
                        text("Tỷ lệ Phỏng vấn -> Offer"),
                        number(totals.interviewToOfferRate()),
                        text("%")));
        rows.add(
                List.of(
                        text("Tỷ lệ Offer -> Nhận việc"),
                        number(totals.offerToHiredRate()),
                        text("%")));
        rows.add(
                List.of(
                        text("Tỷ lệ chuyển đổi tổng thể (Xem -> Nhận việc)"),
                        number(totals.overallConversionRate()),
                        text("%")));

        rows.add(List.of());
        rows.add(
                List.of(
                        textHeader("Bước phễu"),
                        textHeader("Mã bước"),
                        textHeader("Số lượng"),
                        textHeader("Tỷ lệ chuyển đổi (%)")));
        for (RecruitmentFunnelStepDto step : report.funnel()) {
            rows.add(
                    List.of(
                            text(step.label()),
                            text(step.step()),
                            number(step.count()),
                            number(step.rate())));
        }

        return renderWorksheet(rows, new int[] {38, 18, 22, 24});
    }

    private static String buildByJobSheet(RecruitmentReportResponse report) {
        List<List<CellValue>> rows = new ArrayList<>();
        rows.add(
                List.of(
                        textHeader("ID JD"),
                        textHeader("Tin tuyển dụng"),
                        textHeader("Doanh nghiệp"),
                        textHeader("Trạng thái"),
                        textHeader("Lượt xem"),
                        textHeader("Ứng tuyển"),
                        textHeader("Phỏng vấn"),
                        textHeader("Offer"),
                        textHeader("Nhận việc"),
                        textHeader("Tỷ lệ Xem -> Ứng tuyển (%)"),
                        textHeader("Tỷ lệ Nhận việc / Ứng tuyển (%)")));

        for (RecruitmentReportJobRowDto job : report.byJob()) {
            rows.add(
                    List.of(
                            number(job.jobId()),
                            text(job.jobTitle()),
                            text(job.companyName()),
                            text(job.status()),
                            number(job.views()),
                            number(job.applied()),
                            number(job.interview()),
                            number(job.offer()),
                            number(job.hired()),
                            number(job.viewToApplyRate()),
                            number(job.conversionRate())));
        }

        return renderWorksheet(rows, new int[] {10, 36, 30, 14, 12, 12, 12, 12, 12, 24, 26});
    }

    private static String buildByCompanySheet(RecruitmentReportResponse report) {
        List<List<CellValue>> rows = new ArrayList<>();
        rows.add(
                List.of(
                        textHeader("ID doanh nghiệp"),
                        textHeader("Tên doanh nghiệp"),
                        textHeader("Lượt xem"),
                        textHeader("Ứng tuyển"),
                        textHeader("Phỏng vấn"),
                        textHeader("Offer"),
                        textHeader("Nhận việc"),
                        textHeader("Tỷ lệ Xem -> Ứng tuyển (%)"),
                        textHeader("Tỷ lệ Nhận việc / Ứng tuyển (%)")));

        for (RecruitmentReportCompanyRowDto company : report.byCompany()) {
            rows.add(
                    List.of(
                            number(company.companyId()),
                            text(company.companyName()),
                            number(company.views()),
                            number(company.applied()),
                            number(company.interview()),
                            number(company.offer()),
                            number(company.hired()),
                            number(company.viewToApplyRate()),
                            number(company.conversionRate())));
        }

        return renderWorksheet(rows, new int[] {16, 36, 12, 12, 12, 12, 12, 24, 26});
    }

    private static String renderWorksheet(List<List<CellValue>> rows, int[] widths) {
        StringBuilder sb = new StringBuilder(2048);
        sb.append("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>");
        sb.append(
                "<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">");
        if (widths.length > 0) {
            sb.append("<cols>");
            for (int i = 0; i < widths.length; i++) {
                int colIdx = i + 1;
                sb.append("<col min=\"")
                        .append(colIdx)
                        .append("\" max=\"")
                        .append(colIdx)
                        .append("\" width=\"")
                        .append(widths[i])
                        .append("\" customWidth=\"1\"/>");
            }
            sb.append("</cols>");
        }
        sb.append("<sheetData>");
        for (int rowIndex = 0; rowIndex < rows.size(); rowIndex++) {
            int rNum = rowIndex + 1;
            List<CellValue> row = rows.get(rowIndex);
            sb.append("<row r=\"").append(rNum).append("\">");
            for (int colIndex = 0; colIndex < row.size(); colIndex++) {
                String ref = toColumnName(colIndex) + rNum;
                CellValue cell = row.get(colIndex);
                if (cell.numeric()) {
                    sb.append("<c r=\"").append(ref).append("\" t=\"n\">");
                    sb.append("<v>").append(cell.rawValue()).append("</v>");
                    sb.append("</c>");
                } else {
                    sb.append("<c r=\"").append(ref).append("\"");
                    if (cell.header()) {
                        sb.append(" s=\"1\"");
                    }
                    sb.append(" t=\"inlineStr\"><is><t xml:space=\"preserve\">");
                    sb.append(escapeXml(neutralizeFormula(cell.rawValue())));
                    sb.append("</t></is></c>");
                }
            }
            sb.append("</row>");
        }
        sb.append("</sheetData></worksheet>");
        return sb.toString();
    }

    private static String contentTypesXml() {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">"
                + "<Default Extension=\"rels\""
                + " ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>"
                + "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"
                + "<Override PartName=\"/xl/workbook.xml\""
                + " ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>"
                + "<Override PartName=\"/xl/styles.xml\""
                + " ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\"/>"
                + "<Override PartName=\"/xl/worksheets/sheet1.xml\""
                + " ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"
                + "<Override PartName=\"/xl/worksheets/sheet2.xml\""
                + " ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"
                + "<Override PartName=\"/xl/worksheets/sheet3.xml\""
                + " ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"
                + "</Types>";
    }

    private static String rootRelsXml() {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                + "<Relationship Id=\"rId1\""
                + " Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\""
                + " Target=\"xl/workbook.xml\"/>"
                + "</Relationships>";
    }

    private static String workbookXml() {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\""
                + " xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">"
                + "<sheets>"
                + "<sheet name=\""
                + escapeXml(SHEET_OVERVIEW)
                + "\" sheetId=\"1\" r:id=\"rId1\"/>"
                + "<sheet name=\""
                + escapeXml(SHEET_BY_JOB)
                + "\" sheetId=\"2\" r:id=\"rId2\"/>"
                + "<sheet name=\""
                + escapeXml(SHEET_BY_COMPANY)
                + "\" sheetId=\"3\" r:id=\"rId3\"/>"
                + "</sheets>"
                + "</workbook>";
    }

    private static String workbookRelsXml() {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                + "<Relationship Id=\"rId1\""
                + " Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\""
                + " Target=\"worksheets/sheet1.xml\"/>"
                + "<Relationship Id=\"rId2\""
                + " Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\""
                + " Target=\"worksheets/sheet2.xml\"/>"
                + "<Relationship Id=\"rId3\""
                + " Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\""
                + " Target=\"worksheets/sheet3.xml\"/>"
                + "<Relationship Id=\"rId4\""
                + " Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\""
                + " Target=\"styles.xml\"/>"
                + "</Relationships>";
    }

    private static String stylesXml() {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">"
                + "<fonts count=\"2\">"
                + "<font><sz val=\"11\"/><name val=\"Calibri\"/></font>"
                + "<font><b/><sz val=\"11\"/><name val=\"Calibri\"/></font>"
                + "</fonts>"
                + "<fills count=\"3\">"
                + "<fill><patternFill patternType=\"none\"/></fill>"
                + "<fill><patternFill patternType=\"gray125\"/></fill>"
                + "<fill><patternFill patternType=\"solid\"><fgColor rgb=\"FFECEFF4\"/></patternFill></fill>"
                + "</fills>"
                + "<borders count=\"1\"><border><left/><right/><top/><bottom/><diagonal/></border></borders>"
                + "<cellStyleXfs count=\"1\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/></cellStyleXfs>"
                + "<cellXfs count=\"2\">"
                + "<xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\"/>"
                + "<xf numFmtId=\"0\" fontId=\"1\" fillId=\"2\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\"/>"
                + "</cellXfs>"
                + "</styleSheet>";
    }

    private static void writeEntry(ZipOutputStream zos, String name, String xml)
            throws IOException {
        ZipEntry entry = new ZipEntry(name);
        zos.putNextEntry(entry);
        zos.write(xml.getBytes(StandardCharsets.UTF_8));
        zos.closeEntry();
    }

    private static String toColumnName(int index) {
        StringBuilder name = new StringBuilder();
        int current = index;
        while (current >= 0) {
            name.insert(0, (char) ('A' + (current % 26)));
            current = (current / 26) - 1;
        }
        return name.toString();
    }

    private static String neutralizeFormula(String input) {
        if (input == null || input.isEmpty()) {
            return "";
        }
        char first = input.charAt(0);
        if (first == '='
                || first == '+'
                || first == '-'
                || first == '@'
                || first == '\t'
                || first == '\r'
                || first == '\n') {
            return "'" + input;
        }
        String trimmed = input.trim();
        if (!trimmed.isEmpty()) {
            char trimmedFirst = trimmed.charAt(0);
            if (trimmedFirst == '='
                    || trimmedFirst == '+'
                    || trimmedFirst == '-'
                    || trimmedFirst == '@') {
                return "'" + input;
            }
        }
        return input;
    }

    private static String escapeXml(String input) {
        if (input == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder(input.length());
        for (int i = 0; i < input.length(); i++) {
            char ch = input.charAt(i);
            if (ch < 0x20 && ch != '\t' && ch != '\n' && ch != '\r') {
                continue;
            }
            switch (ch) {
                case '&' -> sb.append("&amp;");
                case '<' -> sb.append("&lt;");
                case '>' -> sb.append("&gt;");
                case '"' -> sb.append("&quot;");
                case '\'' -> sb.append("&apos;");
                default -> sb.append(ch);
            }
        }
        return sb.toString();
    }

    private static CellValue text(String value) {
        return new CellValue(value == null ? "" : value, false, false);
    }

    private static CellValue textHeader(String value) {
        return new CellValue(value == null ? "" : value, false, true);
    }

    private static CellValue number(long value) {
        return new CellValue(Long.toString(value), true, false);
    }

    private static CellValue number(double value) {
        if (!Double.isFinite(value)) {
            return new CellValue("0", true, false);
        }
        return new CellValue(Double.toString(value), true, false);
    }

    private record CellValue(String rawValue, boolean numeric, boolean header) {}
}
