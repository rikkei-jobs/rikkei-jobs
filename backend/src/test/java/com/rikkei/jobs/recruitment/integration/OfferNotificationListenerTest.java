package com.rikkei.jobs.recruitment.integration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import jakarta.mail.Address;
import jakarta.mail.BodyPart;
import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Properties;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

@ExtendWith(MockitoExtension.class)
@DisplayName("OfferNotificationListener Unit Tests (Mail Delivery, Escaping & Zero-PII)")
class OfferNotificationListenerTest {

    private static final String EXPECTED_OFFERS_PATH = "/candidate/offers";

    @Mock private JavaMailSender javaMailSender;

    private OfferNotificationListener listener;
    private Logger listenerLogger;
    private ListAppender<ILoggingEvent> listAppender;

    @BeforeEach
    void setUp() {
        listener =
                new OfferNotificationListener(
                        javaMailSender, "no-reply@rikkeijobs.com", "https://jobs.rikkei.vn/");
        listenerLogger = (Logger) LoggerFactory.getLogger(OfferNotificationListener.class);
        listAppender = new ListAppender<>();
        listAppender.start();
        listenerLogger.addAppender(listAppender);
    }

    @AfterEach
    void tearDown() {
        if (listenerLogger != null && listAppender != null) {
            listenerLogger.detachAppender(listAppender);
            listAppender.stop();
        }
    }

    @Test
    @DisplayName(
            "Sends Vietnamese MimeMessage with /candidate/offers CTA, GMT+7 deadline, and zero PII in logs")
    void shouldSendVietnameseOfferEmailWithoutLoggingPii() throws Exception {
        String candidateEmail = "candidate1@rikkeijobs.test";
        String candidateName = "Nguyễn Văn An";
        when(javaMailSender.createMimeMessage())
                .thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));

        OfferSentNotificationEvent event =
                new OfferSentNotificationEvent(
                        12L,
                        42L,
                        1L,
                        candidateEmail,
                        candidateName,
                        "Java Backend\r\nInjected: Header",
                        "FPT Software",
                        "25.000.000 VND",
                        LocalDate.of(2026, 12, 20),
                        "Tầng 8, Tòa nhà Sông Đà",
                        OffsetDateTime.of(2026, 12, 10, 10, 0, 0, 0, ZoneOffset.UTC));

        listener.handleOfferSent(event);

        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(javaMailSender, times(1)).send(captor.capture());

        MimeMessage mime = captor.getValue();
        Address[] from = mime.getFrom();
        assertEquals(1, from.length);
        assertEquals("no-reply@rikkeijobs.com", from[0].toString());
        assertEquals(candidateEmail, mime.getAllRecipients()[0].toString());
        assertEquals(
                "Rikkei Jobs - Thư mời nhận việc: Java Backend Injected: Header tại FPT Software",
                mime.getSubject());

        String expectedTargetUrl = "https://jobs.rikkei.vn" + EXPECTED_OFFERS_PATH;
        EmailContent content = extractEmailContent(mime);

        assertTrue(content.plainText().contains(expectedTargetUrl));
        assertTrue(content.plainText().contains("25.000.000 VND"));
        assertTrue(content.plainText().contains("20/12/2026"));
        assertTrue(content.plainText().contains("10/12/2026 17:00 (GMT+7)"));

        assertTrue(content.html().contains("href=\"" + expectedTargetUrl + "\""));
        assertFalse(content.html().contains("localhost"));
        assertFalse(content.html().toLowerCase().contains("<img"));
        assertTrue(content.html().contains(HrNotificationListener.BRAND_PRIMARY_HEX));
        assertTrue(content.html().contains(HrNotificationListener.TEXT_PRIMARY_HEX));
        assertTrue(content.html().contains(HrNotificationListener.TEXT_MUTED_HEX));
        assertTrue(content.html().contains(HrNotificationListener.SURFACE_CARD_HEX));
        assertTrue(
                content.html().contains(CandidateTransitionNotificationListener.SURFACE_NOTE_HEX));

        assertFalse(listAppender.list.isEmpty());
        for (ILoggingEvent logEvent : listAppender.list) {
            String msg = logEvent.getFormattedMessage();
            assertFalse(msg.contains(candidateEmail), "Log must not contain candidate email");
            assertFalse(msg.contains(candidateName), "Log must not contain candidate name");
            assertFalse(msg.contains("25.000.000"), "Log must not contain salary");
        }
    }

    @Test
    @DisplayName(
            "HTML-escapes hostile payloads across candidate name, position, salary, and location")
    void shouldEscapeHostileHtmlPayloads() throws Exception {
        when(javaMailSender.createMimeMessage())
                .thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));

        OfferSentNotificationEvent event =
                new OfferSentNotificationEvent(
                        13L,
                        88L,
                        1L,
                        "candidate@rikkei.test",
                        "<b>Candidate</b> & Test",
                        "Java <script>alert(1)</script> Dev",
                        "<img src=x onerror=alert(2)>Corp",
                        "<b>30M</b>",
                        LocalDate.of(2026, 12, 20),
                        "Floor <script>evil()</script>",
                        OffsetDateTime.of(2026, 12, 10, 10, 0, 0, 0, ZoneOffset.UTC));

        listener.handleOfferSent(event);

        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(javaMailSender, times(1)).send(captor.capture());

        EmailContent content = extractEmailContent(captor.getValue());
        assertFalse(content.html().contains("<script>"));
        assertFalse(content.html().contains("<img"));
        assertTrue(content.html().contains("&lt;script&gt;alert(1)&lt;/script&gt;"));
        assertTrue(content.html().contains("&lt;script&gt;evil()&lt;/script&gt;"));
        assertTrue(content.html().contains("&lt;b&gt;Candidate&lt;/b&gt; &amp; Test"));
        assertTrue(content.html().contains("&lt;b&gt;30M&lt;/b&gt;"));
    }

    @Test
    @DisplayName("Skips mail delivery and logs WARN without PII when candidate email is missing")
    void shouldWarnAndSkipWhenCandidateEmailMissing() {
        OfferSentNotificationEvent event =
                new OfferSentNotificationEvent(
                        14L,
                        55L,
                        9L,
                        "   ",
                        "Secret Name",
                        "Backend Engineer",
                        "Acme",
                        "20M",
                        LocalDate.of(2026, 12, 20),
                        "Ha Noi",
                        OffsetDateTime.now(ZoneOffset.UTC));

        listener.handleOfferSent(event);

        verify(javaMailSender, never()).send(any(MimeMessage.class));
        long warnCount = listAppender.list.stream().filter(e -> e.getLevel() == Level.WARN).count();
        assertEquals(1L, warnCount);
        String warnMsg = listAppender.list.get(0).getFormattedMessage();
        assertTrue(warnMsg.contains("offerId=14"));
        assertTrue(warnMsg.contains("applicationId=55"));
        assertTrue(warnMsg.contains("candidateUserId=9"));
        assertFalse(warnMsg.contains("@"));
        assertFalse(warnMsg.contains("Secret Name"));
    }

    @Test
    @DisplayName("Catches MailSendException and null MimeMessage without rethrowing or logging PII")
    void shouldIsolateMailFailuresAndNeverLogPii() {
        String sensitiveEmail = "secret-candidate@rikkei.test";
        String sensitiveName = "Secret Candidate Name";

        when(javaMailSender.createMimeMessage())
                .thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));
        doThrow(new MailSendException("SMTP rejected " + sensitiveEmail))
                .when(javaMailSender)
                .send(any(MimeMessage.class));

        OfferSentNotificationEvent event =
                new OfferSentNotificationEvent(
                        15L,
                        77L,
                        1L,
                        sensitiveEmail,
                        sensitiveName,
                        "Java Dev",
                        "Rikkei",
                        "20M",
                        LocalDate.of(2026, 12, 20),
                        "Ha Noi",
                        OffsetDateTime.now(ZoneOffset.UTC));

        listener.handleOfferSent(event);

        when(javaMailSender.createMimeMessage()).thenReturn(null);
        listener.handleOfferSent(event);

        List<ILoggingEvent> errors =
                listAppender.list.stream().filter(e -> e.getLevel() == Level.ERROR).toList();
        assertEquals(2, errors.size());
        for (ILoggingEvent err : errors) {
            String msg = err.getFormattedMessage();
            assertTrue(msg.contains("offerId=15"));
            assertTrue(msg.contains("applicationId=77"));
            assertFalse(msg.contains(sensitiveEmail));
            assertFalse(msg.contains(sensitiveName));
        }
    }

    private static EmailContent extractEmailContent(MimeMessage message) throws Exception {
        message.saveChanges();
        StringBuilder plain = new StringBuilder();
        StringBuilder html = new StringBuilder();
        collectContent(message, plain, html);
        return new EmailContent(plain.toString(), html.toString());
    }

    private static void collectContent(Part part, StringBuilder plain, StringBuilder html)
            throws Exception {
        Object content = part.getContent();
        if (content instanceof String text) {
            if (part.isMimeType("text/plain")) {
                plain.append(text);
            } else if (part.isMimeType("text/html")) {
                html.append(text);
            }
            return;
        }
        if (content instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                BodyPart bodyPart = multipart.getBodyPart(i);
                collectContent(bodyPart, plain, html);
            }
        }
    }

    private record EmailContent(String plainText, String html) {}
}
