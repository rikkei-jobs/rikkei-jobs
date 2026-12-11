package com.rikkei.jobs.common.security;

import java.util.List;
import java.util.Objects;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/**
 * Configuration properties for unauthenticated public job-search rate limiting. Reuses the trusted
 * proxy settings passed by Docker Compose while remaining strictly decoupled from auth limits.
 */
@Configuration
@ConfigurationProperties(prefix = "app.public-api.rate-limit")
public class PublicRateLimitProperties {

    private boolean enabled = true;
    private int windowSeconds = 60;
    private int maxRequestsPerIp = 120;
    private boolean trustProxyHeaders = false;
    private List<String> trustedProxies = List.of();

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public int getWindowSeconds() {
        return windowSeconds;
    }

    public void setWindowSeconds(int windowSeconds) {
        this.windowSeconds = windowSeconds;
    }

    public int getMaxRequestsPerIp() {
        return maxRequestsPerIp;
    }

    public void setMaxRequestsPerIp(int maxRequestsPerIp) {
        this.maxRequestsPerIp = maxRequestsPerIp;
    }

    public boolean isTrustProxyHeaders() {
        return trustProxyHeaders;
    }

    public void setTrustProxyHeaders(boolean trustProxyHeaders) {
        this.trustProxyHeaders = trustProxyHeaders;
    }

    public List<String> getTrustedProxies() {
        return trustedProxies;
    }

    public void setTrustedProxies(List<String> trustedProxies) {
        if (trustedProxies == null) {
            this.trustedProxies = List.of();
        } else {
            this.trustedProxies =
                    trustedProxies.stream()
                            .filter(Objects::nonNull)
                            .map(value -> value.trim())
                            .filter(entry -> !entry.isEmpty())
                            .toList();
        }
    }
}
