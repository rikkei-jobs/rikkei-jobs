package com.rikkei.jobs.common.security;

import com.rikkei.jobs.common.exception.RateLimitException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Spring MVC interceptor enforcing per-client-IP rate limiting strictly on {@code
 * /api/v1/public/**} endpoints.
 */
@Component
public class PublicRateLimitInterceptor implements HandlerInterceptor {

    private final PublicRateLimiter rateLimiter;
    private final PublicRateLimitProperties properties;

    public PublicRateLimitInterceptor(
            PublicRateLimiter rateLimiter, PublicRateLimitProperties properties) {
        this.rateLimiter = rateLimiter;
        this.properties = properties;
    }

    @Override
    public boolean preHandle(
            HttpServletRequest request, HttpServletResponse response, Object handler) {
        String method = request.getMethod();
        if (!properties.isEnabled()
                || (!"GET".equalsIgnoreCase(method) && !"HEAD".equalsIgnoreCase(method))) {
            return true;
        }

        int maxRequests = properties.getMaxRequestsPerIp();
        if (maxRequests <= 0) {
            return true;
        }

        String clientIp = rateLimiter.resolveClientIp(request);
        PublicRateLimiter.RateLimitDecision decision =
                rateLimiter.consume("public:" + clientIp, maxRequests);

        if (!decision.allowed()) {
            response.setHeader("Retry-After", String.valueOf(decision.retryAfterSeconds()));
            throw new RateLimitException("Bạn gửi quá nhiều yêu cầu, vui lòng thử lại sau");
        }

        return true;
    }
}
