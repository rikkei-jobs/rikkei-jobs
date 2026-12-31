package com.rikkei.jobs.recruitment.integration;

import com.rikkei.jobs.recruitment.service.impl.IcsCalendarBuilder;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.util.HtmlUtils;

/**
 * Notification listener and reminder sender for UT-06 interview scheduling: sends post-commit
 * confirmation emails with {@code .ics} attachments to both candidate and interviewer, post-commit
 * reschedule cancellation notices, and 24h/1h reminder emails outside transactions.
 */
@Component
public class InterviewNotificationListener {

    private static final Logger log = LoggerFactory.getLogger(InterviewNotificationListener.class);

    public static final String CANDIDATE_INTERVIEWS_PATH = "/candidate/interviews";
    public static final String HR_INTERVIEWS_PATH = "/hr/interviews";
    private static final String INTERVIEWER_LABEL = "Người phỏng vấn / HR";
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE_TIME_FMT =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
    private static final DateTimeFormatter TIME_ONLY_FMT = DateTimeFormatter.ofPattern("HH:mm");

    private final JavaMailSender mailSender;
    private final String mailFrom;
    private final String frontendUrl;

    public InterviewNotificationListener(
            JavaMailSender mailSender,
            @Value("${app.mail.from:no-reply@rikkeijobs.local}") String mailFrom,
            @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl) {
        this.mailSender = mailSender;
        this.mailFrom = mailFrom;
        this.frontendUrl = frontendUrl;
    }

    @Async("notificationTaskExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleInterviewConfirmed(InterviewConfirmedNotificationEvent event) {
        if (event == null) {
            return;
        }
        String candidateName = nonBlankOrDefault(event.candidateName(), "Ứng viên");
        String jobTitle = nonBlankOrDefault(event.jobTitle(), "Vị trí tuyển dụng");
        String companyName = nonBlankOrDefault(event.companyName(), "Doanh nghiệp");
        String roundName = nonBlankOrDefault(event.roundName(), "Phỏng vấn");
        String meetUrl = event.meetUrl() != null ? event.meetUrl().trim() : "";
        String timeText = formatVietnamRange(event.startAt(), event.endAt());
        String summary = String.format("%s - %s (%s)", roundName, jobTitle, companyName);

        String icsContent =
                IcsCalendarBuilder.buildInterviewInvite(
                        event.scheduleId(),
                        summary,
                        "Phòng họp trực tuyến Rikkei Meet: " + meetUrl,
                        meetUrl,
                        event.startAt(),
                        event.endAt(),
                        mailFrom,
                        candidateName,
                        event.candidateEmail(),
                        INTERVIEWER_LABEL,
                        event.interviewerEmail(),
                        event.createdAt());

        String candidateUrl =
                HrNotificationListener.normalizeBaseUrl(frontendUrl) + CANDIDATE_INTERVIEWS_PATH;
        String hrUrl = HrNotificationListener.normalizeBaseUrl(frontendUrl) + HR_INTERVIEWS_PATH;
        String subject =
                HrNotificationListener.sanitizeHeader(
                        "Rikkei Jobs - Xác nhận lịch phỏng vấn: " + roundName + " - " + jobTitle);

        if (isNonBlank(event.candidateEmail())) {
            dispatchConfirmedEmail(
                    event.candidateEmail(),
                    candidateName,
                    candidateName,
                    jobTitle,
                    companyName,
                    roundName,
                    timeText,
                    meetUrl,
                    candidateUrl,
                    "Xem lịch phỏng vấn",
                    subject,
                    icsContent,
                    event.scheduleId(),
                    "candidate");
        }
        if (isNonBlank(event.interviewerEmail())) {
            dispatchConfirmedEmail(
                    event.interviewerEmail(),
                    INTERVIEWER_LABEL,
                    candidateName,
                    jobTitle,
                    companyName,
                    roundName,
                    timeText,
                    meetUrl,
                    hrUrl,
                    "Mở lịch phỏng vấn HR",
                    subject,
                    icsContent,
                    event.scheduleId(),
                    "interviewer");
        }
    }

    @Async("notificationTaskExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleInterviewRescheduled(InterviewRescheduledNotificationEvent event) {
        if (event == null) {
            return;
        }
        String candidateName = nonBlankOrDefault(event.candidateName(), "Ứng viên");
        String jobTitle = nonBlankOrDefault(event.jobTitle(), "Vị trí tuyển dụng");
        String companyName = nonBlankOrDefault(event.companyName(), "Doanh nghiệp");
        String roundName = nonBlankOrDefault(event.roundName(), "Phỏng vấn");
        String prevTimeText = formatVietnamRange(event.previousStartAt(), event.previousEndAt());
        String candidateUrl =
                HrNotificationListener.normalizeBaseUrl(frontendUrl) + CANDIDATE_INTERVIEWS_PATH;
        String hrUrl = HrNotificationListener.normalizeBaseUrl(frontendUrl) + HR_INTERVIEWS_PATH;
        String subject =
                HrNotificationListener.sanitizeHeader(
                        "Rikkei Jobs - Thay đổi lịch phỏng vấn: " + roundName + " - " + jobTitle);

        if (isNonBlank(event.candidateEmail())) {
            dispatchRescheduleEmail(
                    event.candidateEmail(),
                    candidateName,
                    candidateName,
                    jobTitle,
                    companyName,
                    roundName,
                    prevTimeText,
                    candidateUrl,
                    "Chọn khung giờ mới",
                    true,
                    subject,
                    event.cancelledScheduleId(),
                    "candidate");
        }
        if (isNonBlank(event.interviewerEmail())) {
            dispatchRescheduleEmail(
                    event.interviewerEmail(),
                    INTERVIEWER_LABEL,
                    candidateName,
                    jobTitle,
                    companyName,
                    roundName,
                    prevTimeText,
                    hrUrl,
                    "Xem lịch phỏng vấn HR",
                    false,
                    subject,
                    event.cancelledScheduleId(),
                    "interviewer");
        }
    }

    @Async("notificationTaskExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleInterviewExpired(InterviewExpiredNotificationEvent event) {
        if (event == null) {
            return;
        }
        String candidateName = nonBlankOrDefault(event.candidateName(), "Ứng viên");
        String roundName = nonBlankOrDefault(event.roundName(), "Phỏng vấn");
        String jobTitle = nonBlankOrDefault(event.jobTitle(), "Vị trí tuyển dụng");
        String companyName = nonBlankOrDefault(event.companyName(), "Doanh nghiệp");
        String baseUrl = HrNotificationListener.normalizeBaseUrl(frontendUrl);
        String subject =
                HrNotificationListener.sanitizeHeader(
                        "Rikkei Jobs - "
                                + (event.noShow()
                                        ? "Lịch phỏng vấn đã quá giờ: "
                                        : "Lời mời phỏng vấn đã hết hạn: ")
                                + roundName
                                + " - "
                                + jobTitle);
        String summary =
                (event.noShow()
                                ? "Buổi phỏng vấn đã qua mà chưa có kết quả, lịch được đánh dấu không tham gia"
                                : "Tất cả khung giờ đề xuất đã kết thúc mà chưa có khung giờ nào được chọn")
                        + " cho vòng \""
                        + roundName
                        + "\", vị trí \""
                        + jobTitle
                        + "\" tại "
                        + companyName
                        + ". Nhà tuyển dụng có thể đề xuất khung giờ mới.";
        if (event.noShow()) {
            summary += " Thời gian: " + formatVietnamRange(event.startAt(), event.endAt()) + ".";
        }

        if (isNonBlank(event.candidateEmail())) {
            dispatchExpiredEmail(
                    event.candidateEmail(),
                    candidateName,
                    summary,
                    baseUrl + CANDIDATE_INTERVIEWS_PATH,
                    subject,
                    event.roundId(),
                    "candidate");
        }
        if (isNonBlank(event.interviewerEmail())) {
            dispatchExpiredEmail(
                    event.interviewerEmail(),
                    INTERVIEWER_LABEL,
                    summary + " Ứng viên: " + candidateName + ".",
                    baseUrl + HR_INTERVIEWS_PATH,
                    subject,
                    event.roundId(),
                    "interviewer");
        }
    }

    private void dispatchExpiredEmail(
            String toEmail,
            String recipientName,
            String summary,
            String ctaUrl,
            String subject,
            Long roundId,
            String audience) {
        String plainText =
                "Xin chào "
                        + recipientName
                        + ",\n\n"
                        + summary
                        + "\nXem chi tiết tại: "
                        + ctaUrl
                        + "\n\nTrân trọng,\nĐội ngũ Rikkei Jobs";
        String htmlBody =
                wrapCard(
                        "Rikkei Jobs - Lịch phỏng vấn",
                        recipientName,
                        "<p style=\"color: "
                                + HrNotificationListener.TEXT_PRIMARY_HEX
                                + ";\">"
                                + HtmlUtils.htmlEscape(summary)
                                + "</p>"
                                + buildCtaButton(ctaUrl, "Xem lịch phỏng vấn"));
        sendEmail(toEmail, subject, plainText, htmlBody, null, roundId, audience);
    }

    /** Sends 24h/1h reminder emails outside any database transaction. */
    public void sendInterviewReminder(InterviewReminderNotificationEvent event) {
        if (event == null) {
            return;
        }
        String candidateName = nonBlankOrDefault(event.candidateName(), "Ứng viên");
        String jobTitle = nonBlankOrDefault(event.jobTitle(), "Vị trí tuyển dụng");
        String companyName = nonBlankOrDefault(event.companyName(), "Doanh nghiệp");
        String roundName = nonBlankOrDefault(event.roundName(), "Phỏng vấn");
        String meetUrl = event.meetUrl() != null ? event.meetUrl().trim() : "";
        String milestone = nonBlankOrDefault(event.milestoneLabel(), "Sắp diễn ra");
        String timeText = formatVietnamRange(event.startAt(), event.endAt());
        String candidateUrl =
                HrNotificationListener.normalizeBaseUrl(frontendUrl) + CANDIDATE_INTERVIEWS_PATH;
        String hrUrl = HrNotificationListener.normalizeBaseUrl(frontendUrl) + HR_INTERVIEWS_PATH;
        String subject =
                HrNotificationListener.sanitizeHeader(
                        "Rikkei Jobs - Nhắc lịch phỏng vấn (" + milestone + "): " + roundName);

        if (isNonBlank(event.candidateEmail())) {
            dispatchReminderEmail(
                    event.candidateEmail(),
                    candidateName,
                    candidateName,
                    jobTitle,
                    companyName,
                    roundName,
                    timeText,
                    meetUrl,
                    milestone,
                    candidateUrl,
                    "Xem chi tiết lịch phỏng vấn",
                    subject,
                    event.scheduleId(),
                    "candidate");
        }
        if (isNonBlank(event.interviewerEmail())) {
            dispatchReminderEmail(
                    event.interviewerEmail(),
                    INTERVIEWER_LABEL,
                    candidateName,
                    jobTitle,
                    companyName,
                    roundName,
                    timeText,
                    meetUrl,
                    milestone,
                    hrUrl,
                    "Mở lịch phỏng vấn HR",
                    subject,
                    event.scheduleId(),
                    "interviewer");
        }
    }

    private void dispatchConfirmedEmail(
            String toEmail,
            String recipientName,
            String candidateName,
            String jobTitle,
            String companyName,
            String roundName,
            String timeText,
            String meetUrl,
            String ctaUrl,
            String ctaLabel,
            String subject,
            String icsContent,
            Long scheduleId,
            String audience) {
        String plainText =
                "Xin chào "
                        + recipientName
                        + ",\n\n"
                        + "Lịch phỏng vấn vòng \""
                        + roundName
                        + "\" cho vị trí \""
                        + jobTitle
                        + "\" tại "
                        + companyName
                        + " đã được xác nhận.\n"
                        + "- Ứng viên: "
                        + candidateName
                        + "\n"
                        + "- Thời gian: "
                        + timeText
                        + "\n"
                        + "- Phòng họp Rikkei Meet: "
                        + meetUrl
                        + "\n\n"
                        + "Tệp lịch .ics được đính kèm để bạn thêm trực tiếp vào lịch cá nhân.\n"
                        + "Xem chi tiết tại: "
                        + ctaUrl
                        + "\n\n"
                        + "Trân trọng,\n"
                        + "Đội ngũ Rikkei Jobs";

        String htmlBody =
                wrapCard(
                        "Rikkei Jobs - Xác nhận lịch phỏng vấn",
                        recipientName,
                        "<p style=\"color: "
                                + HrNotificationListener.TEXT_PRIMARY_HEX
                                + ";\">Buổi phỏng vấn vòng <strong>"
                                + HtmlUtils.htmlEscape(roundName)
                                + "</strong> cho vị trí <strong>"
                                + HtmlUtils.htmlEscape(jobTitle)
                                + "</strong> tại <strong>"
                                + HtmlUtils.htmlEscape(companyName)
                                + "</strong> đã được xác nhận.</p>"
                                + buildDetailBox(
                                        "<p style=\"margin: 4px 0;\"><strong>Ứng viên:</strong> "
                                                + HtmlUtils.htmlEscape(candidateName)
                                                + "</p>"
                                                + "<p style=\"margin: 4px 0;\"><strong>Thời gian:</strong> "
                                                + HtmlUtils.htmlEscape(timeText)
                                                + "</p>"
                                                + "<p style=\"margin: 4px 0;\"><strong>Phòng họp Rikkei Meet:</strong> <a href=\""
                                                + HtmlUtils.htmlEscape(meetUrl)
                                                + "\">"
                                                + HtmlUtils.htmlEscape(meetUrl)
                                                + "</a></p>")
                                + "<p style=\"color: "
                                + HrNotificationListener.TEXT_PRIMARY_HEX
                                + ";\">Tệp lịch <code>.ics</code> được đính kèm để bạn thêm trực tiếp vào Google Calendar hoặc Outlook.</p>"
                                + buildCtaButton(ctaUrl, ctaLabel));

        sendEmail(toEmail, subject, plainText, htmlBody, icsContent, scheduleId, audience);
    }

    private void dispatchRescheduleEmail(
            String toEmail,
            String recipientName,
            String candidateName,
            String jobTitle,
            String companyName,
            String roundName,
            String previousTimeText,
            String ctaUrl,
            String ctaLabel,
            boolean forCandidate,
            String subject,
            Long scheduleId,
            String audience) {
        String actionHint =
                forCandidate
                        ? "Nhà tuyển dụng đã đề xuất các khung giờ phỏng vấn mới. Vui lòng truy cập hệ thống để chọn lại khung giờ phù hợp."
                        : "Lịch phỏng vấn cũ đã được hủy để chuyển sang các khung giờ đề xuất mới cho ứng viên.";

        String plainText =
                "Xin chào "
                        + recipientName
                        + ",\n\n"
                        + "Lịch phỏng vấn trước đó của vòng \""
                        + roundName
                        + "\" cho vị trí \""
                        + jobTitle
                        + "\" tại "
                        + companyName
                        + (previousTimeText.isEmpty() ? "" : " (" + previousTimeText + ")")
                        + " đã được hủy do yêu cầu đổi lịch.\n"
                        + "- Ứng viên: "
                        + candidateName
                        + "\n\n"
                        + actionHint
                        + "\nTruy cập tại: "
                        + ctaUrl
                        + "\n\n"
                        + "Trân trọng,\n"
                        + "Đội ngũ Rikkei Jobs";

        String prevBlock =
                previousTimeText.isEmpty()
                        ? ""
                        : "<p style=\"margin: 4px 0;\"><strong>Khung giờ đã hủy:</strong> "
                                + HtmlUtils.htmlEscape(previousTimeText)
                                + "</p>";

        String htmlBody =
                wrapCard(
                        "Rikkei Jobs - Thay đổi lịch phỏng vấn",
                        recipientName,
                        "<p style=\"color: "
                                + HrNotificationListener.TEXT_PRIMARY_HEX
                                + ";\">Lịch phỏng vấn trước đó của vòng <strong>"
                                + HtmlUtils.htmlEscape(roundName)
                                + "</strong> cho vị trí <strong>"
                                + HtmlUtils.htmlEscape(jobTitle)
                                + "</strong> tại <strong>"
                                + HtmlUtils.htmlEscape(companyName)
                                + "</strong> đã được hủy để đổi lịch.</p>"
                                + buildDetailBox(
                                        "<p style=\"margin: 4px 0;\"><strong>Ứng viên:</strong> "
                                                + HtmlUtils.htmlEscape(candidateName)
                                                + "</p>"
                                                + prevBlock)
                                + "<p style=\"color: "
                                + HrNotificationListener.TEXT_PRIMARY_HEX
                                + ";\">"
                                + HtmlUtils.htmlEscape(actionHint)
                                + "</p>"
                                + buildCtaButton(ctaUrl, ctaLabel));

        sendEmail(toEmail, subject, plainText, htmlBody, null, scheduleId, audience);
    }

    private void dispatchReminderEmail(
            String toEmail,
            String recipientName,
            String candidateName,
            String jobTitle,
            String companyName,
            String roundName,
            String timeText,
            String meetUrl,
            String milestone,
            String ctaUrl,
            String ctaLabel,
            String subject,
            Long scheduleId,
            String audience) {
        String plainText =
                "Xin chào "
                        + recipientName
                        + ",\n\n"
                        + "Nhắc lịch phỏng vấn ("
                        + milestone
                        + ") cho vòng \""
                        + roundName
                        + "\" vị trí \""
                        + jobTitle
                        + "\" tại "
                        + companyName
                        + ".\n"
                        + "- Ứng viên: "
                        + candidateName
                        + "\n"
                        + "- Thời gian: "
                        + timeText
                        + "\n"
                        + "- Phòng họp Rikkei Meet: "
                        + meetUrl
                        + "\n\n"
                        + "Xem chi tiết tại: "
                        + ctaUrl
                        + "\n\n"
                        + "Trân trọng,\n"
                        + "Đội ngũ Rikkei Jobs";

        String htmlBody =
                wrapCard(
                        "Rikkei Jobs - Nhắc lịch phỏng vấn ("
                                + HtmlUtils.htmlEscape(milestone)
                                + ")",
                        recipientName,
                        "<p style=\"color: "
                                + HrNotificationListener.TEXT_PRIMARY_HEX
                                + ";\">Buổi phỏng vấn vòng <strong>"
                                + HtmlUtils.htmlEscape(roundName)
                                + "</strong> cho vị trí <strong>"
                                + HtmlUtils.htmlEscape(jobTitle)
                                + "</strong> tại <strong>"
                                + HtmlUtils.htmlEscape(companyName)
                                + "</strong> sắp diễn ra.</p>"
                                + buildDetailBox(
                                        "<p style=\"margin: 4px 0;\"><strong>Mốc nhắc:</strong> "
                                                + HtmlUtils.htmlEscape(milestone)
                                                + "</p>"
                                                + "<p style=\"margin: 4px 0;\"><strong>Ứng viên:</strong> "
                                                + HtmlUtils.htmlEscape(candidateName)
                                                + "</p>"
                                                + "<p style=\"margin: 4px 0;\"><strong>Thời gian:</strong> "
                                                + HtmlUtils.htmlEscape(timeText)
                                                + "</p>"
                                                + "<p style=\"margin: 4px 0;\"><strong>Phòng họp Rikkei Meet:</strong> <a href=\""
                                                + HtmlUtils.htmlEscape(meetUrl)
                                                + "\">"
                                                + HtmlUtils.htmlEscape(meetUrl)
                                                + "</a></p>")
                                + buildCtaButton(ctaUrl, ctaLabel));

        sendEmail(toEmail, subject, plainText, htmlBody, null, scheduleId, audience);
    }

    private void sendEmail(
            String toEmail,
            String subject,
            String plainText,
            String htmlBody,
            String icsContent,
            Long scheduleId,
            String audience) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            if (message == null) {
                throw new IllegalStateException("JavaMailSender returned null MimeMessage");
            }
            MimeMessageHelper helper =
                    new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(mailFrom);
            helper.setTo(toEmail.trim());
            helper.setSubject(subject);
            helper.setText(plainText, htmlBody);
            if (isNonBlank(icsContent)) {
                helper.addAttachment(
                        "interview-invite.ics",
                        new ByteArrayResource(icsContent.getBytes(StandardCharsets.UTF_8)),
                        "text/calendar; charset=UTF-8; method=REQUEST");
            }
            mailSender.send(message);
            log.info("Dispatched interview email scheduleId={} audience={}", scheduleId, audience);
        } catch (MessagingException | MailException ex) {
            log.error(
                    "Failed to send interview email scheduleId={} audience={} cause={}",
                    scheduleId,
                    audience,
                    ex.getClass().getSimpleName());
        } catch (RuntimeException ex) {
            log.error(
                    "Failed to send interview email scheduleId={} audience={} cause={}",
                    scheduleId,
                    audience,
                    ex.getClass().getSimpleName());
        }
    }

    static String formatVietnamRange(OffsetDateTime startAt, OffsetDateTime endAt) {
        if (startAt == null) {
            return "";
        }
        ZonedDateTime startVn = startAt.atZoneSameInstant(VIETNAM_ZONE);
        if (endAt == null) {
            return startVn.format(DATE_TIME_FMT) + " (GMT+7)";
        }
        ZonedDateTime endVn = endAt.atZoneSameInstant(VIETNAM_ZONE);
        if (startVn.toLocalDate().equals(endVn.toLocalDate())) {
            return startVn.format(DATE_TIME_FMT) + " – " + endVn.format(TIME_ONLY_FMT) + " (GMT+7)";
        }
        return startVn.format(DATE_TIME_FMT) + " – " + endVn.format(DATE_TIME_FMT) + " (GMT+7)";
    }

    private static String wrapCard(String heading, String recipientName, String innerHtml) {
        return "<div style=\"font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: "
                + HrNotificationListener.SURFACE_CARD_HEX
                + "; color: "
                + HrNotificationListener.TEXT_PRIMARY_HEX
                + ";\">"
                + "<h2 style=\"color: "
                + HrNotificationListener.BRAND_PRIMARY_HEX
                + ";\">"
                + heading
                + "</h2>"
                + "<p style=\"color: "
                + HrNotificationListener.TEXT_PRIMARY_HEX
                + ";\">Xin chào <strong>"
                + HtmlUtils.htmlEscape(recipientName)
                + "</strong>,</p>"
                + innerHtml
                + "<p style=\"color: "
                + HrNotificationListener.TEXT_MUTED_HEX
                + "; font-size: 14px;\">Email này được gửi tự động từ hệ thống tuyển dụng Rikkei Jobs.</p>"
                + "</div>";
    }

    private static String buildDetailBox(String rowsHtml) {
        return "<div style=\"background-color: "
                + CandidateTransitionNotificationListener.SURFACE_NOTE_HEX
                + "; padding: 14px; border-radius: 4px; margin: 16px 0; color: "
                + HrNotificationListener.TEXT_PRIMARY_HEX
                + ";\">"
                + rowsHtml
                + "</div>";
    }

    private static String buildCtaButton(String targetUrl, String label) {
        return "<p style=\"margin: 24px 0;\">"
                + "<a href=\""
                + HtmlUtils.htmlEscape(targetUrl)
                + "\" style=\"background-color: "
                + HrNotificationListener.BRAND_PRIMARY_HEX
                + "; color: "
                + HrNotificationListener.TEXT_INVERSE_HEX
                + "; padding: 12px 24px; text-decoration: none; border-radius: 4px; display: inline-block; font-weight: 600;\">"
                + HtmlUtils.htmlEscape(label)
                + "</a>"
                + "</p>";
    }

    private static String nonBlankOrDefault(String value, String fallback) {
        return value != null && !value.isBlank() ? value.trim() : fallback;
    }

    private static boolean isNonBlank(String value) {
        return value != null && !value.isBlank();
    }
}
