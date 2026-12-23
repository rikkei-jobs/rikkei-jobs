package com.rikkei.jobs.recruitment.integration;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.util.HtmlUtils;

/**
 * Post-commit asynchronous listener delivering HTML offer notification emails to candidates
 * (UT-07). Mirrors {@link HrNotificationListener} and {@link
 * CandidateTransitionNotificationListener} design tokens, header/HTML escaping, failure isolation,
 * and zero-PII logging.
 */
@Component
public class OfferNotificationListener {

    private static final Logger log = LoggerFactory.getLogger(OfferNotificationListener.class);

    public static final String CANDIDATE_OFFERS_PATH = "/candidate/offers";
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE_FORMATTER =
            DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter DEADLINE_FORMATTER =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final JavaMailSender mailSender;
    private final String mailFrom;
    private final String frontendUrl;

    public OfferNotificationListener(
            JavaMailSender mailSender,
            @Value("${app.mail.from:no-reply@rikkeijobs.local}") String mailFrom,
            @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl) {
        this.mailSender = mailSender;
        this.mailFrom = mailFrom;
        this.frontendUrl = frontendUrl;
    }

    @Async("notificationTaskExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleOfferSent(OfferSentNotificationEvent event) {
        if (event == null) {
            return;
        }
        if (event.candidateEmail() == null || event.candidateEmail().isBlank()) {
            log.warn(
                    "Missing candidate email for offer notification offerId={} applicationId={} candidateUserId={}",
                    event.offerId(),
                    event.applicationId(),
                    event.candidateUserId());
            return;
        }

        String candidateName =
                event.candidateName() != null && !event.candidateName().isBlank()
                        ? event.candidateName().trim()
                        : "Ứng viên";
        String position =
                event.position() != null && !event.position().isBlank()
                        ? event.position().trim()
                        : "Vị trí tuyển dụng";
        String companyName =
                event.companyName() != null && !event.companyName().isBlank()
                        ? event.companyName().trim()
                        : "Doanh nghiệp";
        String salary = event.salary() != null ? event.salary().trim() : "";
        String workLocation = event.workLocation() != null ? event.workLocation().trim() : "";
        String startDateText =
                event.startDate() != null ? event.startDate().format(DATE_FORMATTER) : "";
        String deadlineText =
                event.responseDeadline() != null
                        ? event.responseDeadline()
                                        .atZoneSameInstant(VIETNAM_ZONE)
                                        .format(DEADLINE_FORMATTER)
                                + " (GMT+7)"
                        : "";

        String targetUrl =
                HrNotificationListener.normalizeBaseUrl(frontendUrl) + CANDIDATE_OFFERS_PATH;
        String subject =
                HrNotificationListener.sanitizeHeader(
                        "Rikkei Jobs - Thư mời nhận việc: " + position + " tại " + companyName);

        String escapedCandidateName = HtmlUtils.htmlEscape(candidateName);
        String escapedPosition = HtmlUtils.htmlEscape(position);
        String escapedCompanyName = HtmlUtils.htmlEscape(companyName);
        String escapedSalary = HtmlUtils.htmlEscape(salary);
        String escapedWorkLocation = HtmlUtils.htmlEscape(workLocation);
        String escapedStartDate = HtmlUtils.htmlEscape(startDateText);
        String escapedDeadline = HtmlUtils.htmlEscape(deadlineText);
        String escapedTargetUrl = HtmlUtils.htmlEscape(targetUrl);

        String plainText =
                "Xin chào "
                        + candidateName
                        + ",\n\n"
                        + "Chúc mừng bạn đã nhận được thư mời nhận việc (Offer) cho vị trí \""
                        + position
                        + "\" tại "
                        + companyName
                        + ".\n\n"
                        + "- Mức lương: "
                        + salary
                        + "\n"
                        + "- Ngày bắt đầu dự kiến: "
                        + startDateText
                        + "\n"
                        + "- Địa điểm làm việc: "
                        + workLocation
                        + "\n"
                        + "- Hạn phản hồi: "
                        + deadlineText
                        + "\n\n"
                        + "Vui lòng xem chi tiết và phản hồi Offer tại: "
                        + targetUrl
                        + "\n\n"
                        + "Trân trọng,\n"
                        + "Đội ngũ Rikkei Jobs";

        String htmlBody =
                "<div style=\"font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: "
                        + HrNotificationListener.SURFACE_CARD_HEX
                        + "; color: "
                        + HrNotificationListener.TEXT_PRIMARY_HEX
                        + ";\">"
                        + "<h2 style=\"color: "
                        + HrNotificationListener.BRAND_PRIMARY_HEX
                        + ";\">Rikkei Jobs - Thư mời nhận việc</h2>"
                        + "<p style=\"color: "
                        + HrNotificationListener.TEXT_PRIMARY_HEX
                        + ";\">Xin chào <strong>"
                        + escapedCandidateName
                        + "</strong>,</p>"
                        + "<p style=\"color: "
                        + HrNotificationListener.TEXT_PRIMARY_HEX
                        + ";\">Chúc mừng bạn đã nhận được thư mời nhận việc cho vị trí <strong>"
                        + escapedPosition
                        + "</strong> tại <strong>"
                        + escapedCompanyName
                        + "</strong>.</p>"
                        + "<div style=\"background-color: "
                        + CandidateTransitionNotificationListener.SURFACE_NOTE_HEX
                        + "; padding: 14px; border-radius: 4px; margin: 16px 0; color: "
                        + HrNotificationListener.TEXT_PRIMARY_HEX
                        + ";\">"
                        + "<p style=\"margin: 4px 0;\"><strong>Mức lương:</strong> "
                        + escapedSalary
                        + "</p>"
                        + "<p style=\"margin: 4px 0;\"><strong>Ngày bắt đầu dự kiến:</strong> "
                        + escapedStartDate
                        + "</p>"
                        + "<p style=\"margin: 4px 0;\"><strong>Địa điểm làm việc:</strong> "
                        + escapedWorkLocation
                        + "</p>"
                        + "<p style=\"margin: 4px 0;\"><strong>Hạn phản hồi:</strong> "
                        + escapedDeadline
                        + "</p>"
                        + "</div>"
                        + "<p style=\"margin: 24px 0;\">"
                        + "<a href=\""
                        + escapedTargetUrl
                        + "\" style=\"background-color: "
                        + HrNotificationListener.BRAND_PRIMARY_HEX
                        + "; color: "
                        + HrNotificationListener.TEXT_INVERSE_HEX
                        + "; padding: 12px 24px; text-decoration: none; border-radius: 4px; display: inline-block; font-weight: 600;\">Xem và phản hồi Offer</a>"
                        + "</p>"
                        + "<p style=\"color: "
                        + HrNotificationListener.TEXT_MUTED_HEX
                        + "; font-size: 14px;\">Email này được gửi tự động từ hệ thống tuyển dụng Rikkei Jobs.</p>"
                        + "</div>";

        try {
            MimeMessage message = mailSender.createMimeMessage();
            if (message == null) {
                throw new IllegalStateException("JavaMailSender returned null MimeMessage");
            }
            MimeMessageHelper helper =
                    new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(mailFrom);
            helper.setTo(event.candidateEmail().trim());
            helper.setSubject(subject);
            helper.setText(plainText, htmlBody);
            mailSender.send(message);
            log.info(
                    "Dispatched candidate offer email for offerId={} applicationId={} candidateUserId={}",
                    event.offerId(),
                    event.applicationId(),
                    event.candidateUserId());
        } catch (MessagingException | MailException ex) {
            logFailure(event, ex);
        } catch (RuntimeException ex) {
            logFailure(event, ex);
        }
    }

    private static void logFailure(OfferSentNotificationEvent event, Exception ex) {
        log.error(
                "Failed to send candidate offer email for offerId={} applicationId={} cause={}",
                event.offerId(),
                event.applicationId(),
                ex.getClass().getSimpleName());
    }
}
