package com.rikkei.jobs.common.security;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Registers {@link PublicRateLimitInterceptor} exclusively for {@code /api/v1/public/**}. */
@Configuration
public class PublicRateLimitWebConfig implements WebMvcConfigurer {

    private final PublicRateLimitInterceptor publicRateLimitInterceptor;

    public PublicRateLimitWebConfig(PublicRateLimitInterceptor publicRateLimitInterceptor) {
        this.publicRateLimitInterceptor = publicRateLimitInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(publicRateLimitInterceptor).addPathPatterns("/api/v1/public/**");
    }
}
