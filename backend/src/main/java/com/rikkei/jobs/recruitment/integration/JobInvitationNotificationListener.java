package com.rikkei.jobs.recruitment.integration;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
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
 * Post-commit asynchronous listener delivering HTML + text job invitation emails to candidates via
 * Spring Mail (Mailpit in dev, SMTP in prod). Failures never roll back the committed invitation and
 * never emit candidate PII or invitation message bodies in logs (Rule 15, Rule 16).
 */
@Component
public class JobInvitationNotificationListener {

    private static final Logger log =
            LoggerFactory.getLogger(JobInvitationNotificationListener.class);

    public static final String CANDIDATE_INVITATIONS_PATH = "/candidate/invitations";

    private static final String BRAND_PRIMARY_HEX = "#0D55B8";
    private static final String SURFACE_CARD_HEX = "#FFFFFF";
    private static final String TEXT_PRIMARY_HEX = "#0B1A2C";
    private static final String TEXT_MUTED_HEX = "#475B70";
    private static final String TEXT_INVERSE_HEX = "#FFFFFF";

    private final JavaMailSender mailSender;
    private final String mailFrom;
    private final String frontendUrl;

    public JobInvitationNotificationListener(
            JavaMailSender mailSender,
            @Value("${app.mail.from:no-reply@rikkeijobs.local}") String mailFrom,
            @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl) {
        this.mailSender = mailSender;
        this.mailFrom = mailFrom;
        this.frontendUrl = frontendUrl;
    }

    @Async("notificationTaskExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleJobInvitationSent(JobInvitationSentEvent event) {
        if (event == null || event.candidateEmail() == null || event.candidateEmail().isBlank()) {
            return;
        }

        String jobTitle = event.jobTitle() != null ? event.jobTitle() : "Vị trí tuyển dụng";
        String companyName = event.companyName() != null ? event.companyName() : "Doanh nghiệp";
        String greetingName =
                event.candidateName() != null && !event.candidateName().isBlank()
                        ? event.candidateName().trim()
                        : "Ứng viên";
        String invitationMessage =
                event.message() != null ? event.message().trim() : "Mời bạn ứng tuyển vị trí này.";

        String subject =
                HrNotificationListener.sanitizeHeader(
                        "Rikkei Jobs - Lời mời ứng tuyển: " + jobTitle);
        String targetUrl =
                HrNotificationListener.normalizeBaseUrl(frontendUrl) + CANDIDATE_INVITATIONS_PATH;

        String escapedGreeting = HtmlUtils.htmlEscape(greetingName);
        String escapedJobTitle = HtmlUtils.htmlEscape(jobTitle);
        String escapedCompanyName = HtmlUtils.htmlEscape(companyName);
        String escapedMessage = HtmlUtils.htmlEscape(invitationMessage);
        String escapedTargetUrl = HtmlUtils.htmlEscape(targetUrl);

        String plainText =
                "Xin chào "
                        + greetingName
                        + ",\n\n"
                        + companyName
                        + " đã gửi cho bạn lời mời ứng tuyển cho vị trí \""
                        + jobTitle
                        + "\".\n\n"
                        + "Lời nhắn từ nhà tuyển dụng:\n"
                        + invitationMessage
                        + "\n\nXem chi tiết và phản hồi lời mời tại: "
                        + targetUrl
                        + "\n\nTrân trọng,\nĐội ngũ Rikkei Jobs";

        String htmlBody =
                "<div style=\"font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: "
                        + SURFACE_CARD_HEX
                        + "; color: "
                        + TEXT_PRIMARY_HEX
                        + ";\">"
                        + "<h2 style=\"color: "
                        + BRAND_PRIMARY_HEX
                        + ";\">Rikkei Jobs - Lời mời ứng tuyển</h2>"
                        + "<p style=\"color: "
                        + TEXT_PRIMARY_HEX
                        + ";\">Xin chào <strong>"
                        + escapedGreeting
                        + "</strong>,</p>"
                        + "<p style=\"color: "
                        + TEXT_PRIMARY_HEX
                        + ";\"><strong>"
                        + escapedCompanyName
                        + "</strong> đã gửi lời mời bạn ứng tuyển vào vị trí <strong>"
                        + escapedJobTitle
                        + "</strong>.</p>"
                        + "<blockquote style=\"border-left: 3px solid "
                        + BRAND_PRIMARY_HEX
                        + "; margin: 16px 0; padding: 8px 12px; color: "
                        + TEXT_PRIMARY_HEX
                        + ";\">"
                        + escapedMessage
                        + "</blockquote>"
                        + "<p style=\"margin: 24px 0;\">"
                        + "<a href=\""
                        + escapedTargetUrl
                        + "\" style=\"background-color: "
                        + BRAND_PRIMARY_HEX
                        + "; color: "
                        + TEXT_INVERSE_HEX
                        + "; padding: 12px 24px; text-decoration: none; border-radius: 4px; display: inline-block; font-weight: 600;\">Xem lời mời ứng tuyển</a>"
                        + "</p>"
                        + "<p style=\"color: "
                        + TEXT_MUTED_HEX
                        + "; font-size: 14px;\">Email này được gửi tự động từ hệ thống Rikkei Jobs.</p>"
                        + "</div>";

        try {
            MimeMessage mime = mailSender.createMimeMessage();
            if (mime == null) {
                throw new IllegalStateException("JavaMailSender returned null MimeMessage");
            }
            MimeMessageHelper helper =
                    new MimeMessageHelper(mime, true, StandardCharsets.UTF_8.name());
            helper.setFrom(mailFrom);
            helper.setTo(event.candidateEmail().trim());
            helper.setSubject(subject);
            helper.setText(plainText, htmlBody);
            mailSender.send(mime);
            log.info(
                    "Dispatched job invitation email for invitationId={} jobId={} userId={}",
                    event.invitationId(),
                    event.jobId(),
                    event.candidateUserId());
        } catch (MessagingException | MailException ex) {
            log.error(
                    "Failed to send job invitation email for invitationId={} jobId={} cause={}",
                    event.invitationId(),
                    event.jobId(),
                    ex.getClass().getSimpleName());
        } catch (RuntimeException ex) {
            log.error(
                    "Unexpected failure sending job invitation email for invitationId={} jobId={} cause={}",
                    event.invitationId(),
                    event.jobId(),
                    ex.getClass().getSimpleName());
        }
    }
}
