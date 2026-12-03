package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

/** Transactional notification mailer for recruitment status transitions and job offers. */
@Service
public class RecruitmentMailService {

    private static final Logger log = LoggerFactory.getLogger(RecruitmentMailService.class);
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter DATETIME_FMT =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final ObjectProvider<JavaMailSender> mailSenderProvider;

    public RecruitmentMailService(ObjectProvider<JavaMailSender> mailSenderProvider) {
        this.mailSenderProvider = mailSenderProvider;
    }

    public void sendStatusTransitionEmail(
            String toEmail,
            String candidateName,
            String jobTitle,
            String companyName,
            ApplicationStatus fromStatus,
            ApplicationStatus toStatus,
            String note) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "[Rikkei Jobs] Cập nhật trạng thái đơn ứng tuyển: " + safeText(jobTitle);
        String html =
                "<div style=\"font-family: sans-serif; max-width: 600px; margin: 0 auto;\">"
                        + "<h3>Thông báo cập nhật hồ sơ ứng tuyển</h3>"
                        + "<p>Xin chào <strong>"
                        + HtmlUtils.htmlEscape(safeName(candidateName))
                        + "</strong>,</p>"
                        + "<p>Đơn ứng tuyển vị trí <strong>"
                        + HtmlUtils.htmlEscape(safeText(jobTitle))
                        + "</strong> tại <strong>"
                        + HtmlUtils.htmlEscape(safeText(companyName))
                        + "</strong> đã chuyển từ <strong>"
                        + fromStatus
                        + "</strong> sang <strong>"
                        + toStatus
                        + "</strong>.</p>"
                        + (note != null && !note.isBlank()
                                ? "<p>Ghi chú từ nhà tuyển dụng: "
                                        + HtmlUtils.htmlEscape(note)
                                        + "</p>"
                                : "")
                        + "<p>Trân trọng,<br/>Đội ngũ Rikkei Jobs</p></div>";
        sendHtmlEmail(toEmail, subject, html);
    }

    public void sendOfferSentEmail(
            String toEmail,
            String candidateName,
            String position,
            String companyName,
            String salary,
            LocalDate startDate,
            String workLocation,
            OffsetDateTime responseDeadline) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject =
                "[Rikkei Jobs] Thư mời nhận việc (Offer): "
                        + safeText(position)
                        + " tại "
                        + safeText(companyName);
        String html =
                "<div style=\"font-family: sans-serif; max-width: 600px; margin: 0 auto;\">"
                        + "<h3>Chúc mừng bạn nhận được Thư mời nhận việc (Offer)</h3>"
                        + "<p>Xin chào <strong>"
                        + HtmlUtils.htmlEscape(safeName(candidateName))
                        + "</strong>,</p>"
                        + "<p><strong>"
                        + HtmlUtils.htmlEscape(safeText(companyName))
                        + "</strong> trân trọng gửi đến bạn Offer cho vị trí <strong>"
                        + HtmlUtils.htmlEscape(safeText(position))
                        + "</strong>.</p>"
                        + "<ul>"
                        + "<li><strong>Mức lương:</strong> "
                        + HtmlUtils.htmlEscape(safeText(salary))
                        + "</li>"
                        + "<li><strong>Ngày dự kiến bắt đầu:</strong> "
                        + (startDate != null ? DATE_FMT.format(startDate) : "")
                        + "</li>"
                        + "<li><strong>Địa điểm làm việc:</strong> "
                        + HtmlUtils.htmlEscape(safeText(workLocation))
                        + "</li>"
                        + "<li><strong>Hạn cuối phản hồi:</strong> "
                        + (responseDeadline != null ? DATETIME_FMT.format(responseDeadline) : "")
                        + "</li>"
                        + "</ul>"
                        + "<p>Vui lòng đăng nhập vào Rikkei Jobs để xem chi tiết và phản hồi Offer trước thời hạn.</p>"
                        + "<p>Trân trọng,<br/>Đội ngũ Rikkei Jobs</p></div>";
        sendHtmlEmail(toEmail, subject, html);
    }

    private void sendHtmlEmail(String toEmail, String subject, String htmlBody) {
        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            return;
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setTo(toEmail);
            helper.setSubject(subject);
            helper.setText(htmlBody, true);
            mailSender.send(message);
        } catch (MessagingException | MailException ex) {
            log.warn("Could not deliver recruitment email to {}: {}", toEmail, ex.getMessage());
        }
    }

    private static String safeName(String name) {
        return name != null && !name.isBlank() ? name : "Ứng viên";
    }

    private static String safeText(String value) {
        return value != null ? value : "";
    }
}
