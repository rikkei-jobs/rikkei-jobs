package com.rikkei.jobs.common.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.rikkei.jobs.identity.MutableClock;
import java.net.InetAddress;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

@DisplayName("PublicRateLimiter Deterministic Clock, Bound & IP Spoofing Unit Tests")
class PublicRateLimiterTest {

    private MutableClock clock;
    private PublicRateLimitProperties properties;
    private PublicRateLimiter rateLimiter;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(Instant.parse("2026-12-01T10:00:00Z"));
        properties = new PublicRateLimitProperties();
        properties.setEnabled(true);
        properties.setWindowSeconds(60);
        properties.setMaxRequestsPerIp(120);
        rateLimiter = new PublicRateLimiter(properties, clock);
    }

    @Test
    @DisplayName("Enforces quota within window and resets deterministically when Clock advances")
    void quotaEnforcementAndWindowResetWithClock() {
        String key = "public:203.0.113.10";

        assertTrue(rateLimiter.consume(key, 3).allowed());
        assertTrue(rateLimiter.consume(key, 3).allowed());
        assertTrue(rateLimiter.consume(key, 3).allowed());

        PublicRateLimiter.RateLimitDecision blocked = rateLimiter.consume(key, 3);
        assertFalse(blocked.allowed());
        assertEquals(60L, blocked.retryAfterSeconds());
        assertEquals(0, blocked.remaining());

        clock.fastForward(Duration.ofSeconds(25));
        PublicRateLimiter.RateLimitDecision stillBlocked = rateLimiter.consume(key, 3);
        assertFalse(stillBlocked.allowed());
        assertEquals(35L, stillBlocked.retryAfterSeconds());

        clock.fastForward(Duration.ofSeconds(35));
        PublicRateLimiter.RateLimitDecision reset = rateLimiter.consume(key, 3);
        assertTrue(reset.allowed());
        assertEquals(2, reset.remaining());
    }

    @Test
    @DisplayName("Default trustProxyHeaders=false never trusts X-Real-IP or X-Forwarded-For")
    void defaultTrustProxyHeadersFalsePreventsSpoofing() {
        assertFalse(properties.isTrustProxyHeaders());
        assertTrue(properties.getTrustedProxies().isEmpty());

        MockHttpServletRequest dockerBridgeRequest = new MockHttpServletRequest();
        dockerBridgeRequest.setRemoteAddr("172.28.0.5");
        dockerBridgeRequest.addHeader("X-Real-IP", "203.0.113.1");
        dockerBridgeRequest.addHeader("X-Forwarded-For", "198.51.100.1");

        assertEquals("172.28.0.5", rateLimiter.resolveClientIp(dockerBridgeRequest));
    }

    @Test
    @DisplayName(
            "When trustProxyHeaders=true with trustedProxies CIDR, honors X-Real-IP only from trusted peers and ignores X-Forwarded-For")
    void trustedProxiesCidrHonorsXRealIpAndIgnoresXForwardedFor() {
        properties.setTrustProxyHeaders(true);
        properties.setTrustedProxies(List.of("172.28.0.0/16", "10.10.10.10", "::1"));

        MockHttpServletRequest trustedCidr = new MockHttpServletRequest();
        trustedCidr.setRemoteAddr("172.28.0.5");
        trustedCidr.addHeader("X-Real-IP", "203.0.113.77");
        trustedCidr.addHeader("X-Forwarded-For", "198.51.100.99");
        assertEquals("203.0.113.77", rateLimiter.resolveClientIp(trustedCidr));

        MockHttpServletRequest trustedExact = new MockHttpServletRequest();
        trustedExact.setRemoteAddr("10.10.10.10");
        trustedExact.addHeader("X-Real-IP", "198.51.100.25");
        assertEquals("198.51.100.25", rateLimiter.resolveClientIp(trustedExact));

        MockHttpServletRequest untrustedPeer = new MockHttpServletRequest();
        untrustedPeer.setRemoteAddr("10.0.0.5");
        untrustedPeer.addHeader("X-Real-IP", "203.0.113.77");
        assertEquals("10.0.0.5", rateLimiter.resolveClientIp(untrustedPeer));

        MockHttpServletRequest commaHeader = new MockHttpServletRequest();
        commaHeader.setRemoteAddr("172.28.0.5");
        commaHeader.addHeader("X-Real-IP", "203.0.113.77, 10.0.0.1");
        assertEquals("172.28.0.5", rateLimiter.resolveClientIp(commaHeader));

        MockHttpServletRequest multiHeader = new MockHttpServletRequest();
        multiHeader.setRemoteAddr("172.28.0.5");
        multiHeader.addHeader("X-Real-IP", "203.0.113.77");
        multiHeader.addHeader("X-Real-IP", "198.51.100.10");
        assertEquals("172.28.0.5", rateLimiter.resolveClientIp(multiHeader));

        MockHttpServletRequest newlineHeader = new MockHttpServletRequest();
        newlineHeader.setRemoteAddr("172.28.0.5");
        newlineHeader.addHeader("X-Real-IP", "203.0.113.77\n");
        assertEquals("172.28.0.5", rateLimiter.resolveClientIp(newlineHeader));
    }

    @Test
    @DisplayName("Canonicalizes equivalent IPv6 representations into the same bucket")
    void ipv6CanonicalizationSharesBucket() {
        properties.setTrustProxyHeaders(true);
        properties.setTrustedProxies(List.of("172.28.0.0/16"));

        String expected = InetAddress.ofLiteral("2001:db8::1").getHostAddress();
        MockHttpServletRequest req1 = new MockHttpServletRequest();
        req1.setRemoteAddr("172.28.0.5");
        req1.addHeader("X-Real-IP", "2001:0DB8:0000:0000:0000:0000:0000:0001");

        MockHttpServletRequest req2 = new MockHttpServletRequest();
        req2.setRemoteAddr("172.28.0.5");
        req2.addHeader("X-Real-IP", "2001:db8::1");

        assertEquals(expected, rateLimiter.resolveClientIp(req1));
        assertEquals(expected, rateLimiter.resolveClientIp(req2));
    }

    @Test
    @DisplayName(
            "Caps stored buckets at MAX_BUCKETS, evicts expired entries first then oldest active")
    void maxBucketsBoundAndEviction() {
        for (int i = 0; i < PublicRateLimiter.MAX_BUCKETS; i++) {
            assertTrue(rateLimiter.consume("public:key-" + i, 5).allowed());
        }
        assertEquals(PublicRateLimiter.MAX_BUCKETS, rateLimiter.getBucketCount());

        for (int i = 0; i < 50; i++) {
            assertTrue(rateLimiter.consume("public:new-" + i, 5).allowed());
            assertEquals(PublicRateLimiter.MAX_BUCKETS, rateLimiter.getBucketCount());
        }

        clock.fastForward(Duration.ofSeconds(61));
        assertTrue(rateLimiter.consume("public:fresh", 5).allowed());
        assertEquals(1, rateLimiter.getBucketCount());
    }

    @Test
    @DisplayName("Allows all requests when disabled in properties")
    void disabledRateLimiterAllowsAll() {
        properties.setEnabled(false);
        for (int i = 0; i < 10; i++) {
            assertTrue(rateLimiter.consume("public:127.0.0.1", 1).allowed());
        }
    }
}
