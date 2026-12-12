package com.rikkei.jobs.common.config;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import io.swagger.v3.oas.annotations.servers.Server;
import java.lang.reflect.Method;
import org.springdoc.core.filters.OpenApiMethodFilter;
import org.springdoc.core.models.GroupedOpenApi;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.web.bind.annotation.RequestMapping;

/**
 * Central OpenAPI 3 configuration for dev documentation at {@code /api/docs}. Uses a relative
 * {@code /} server URL so "Try it out" works identically behind both {@code :8080} and {@code
 * :3000} Nginx reverse proxy.
 *
 * <p>Keeps the default {@code /api/api-docs} contract focused on the 70 core authenticated/infra
 * paths while exposing the unauthenticated Round A2 public job search endpoints under the separate
 * {@code public-jobs} Springdoc group ({@code /api/api-docs/public-jobs}).
 */
@Configuration
@ConditionalOnProperty(
        name = "springdoc.api-docs.enabled",
        havingValue = "true",
        matchIfMissing = true)
@OpenAPIDefinition(
        info =
                @Info(
                        title = "Rikkei Jobs API",
                        version = "v1",
                        description =
                                "Rikkei Jobs Modular Monolith REST API — xác thực JWT, phân quyền 5 vai trò (CANDIDATE, HR, MENTOR, STAFF, ADMIN), hồ sơ doanh nghiệp, hồ sơ năng lực, phân tích khoảng thiếu và gợi ý việc làm AI."),
        servers = @Server(url = "/", description = "Current Origin"))
@SecurityScheme(
        name = "bearerAuth",
        type = SecuritySchemeType.HTTP,
        scheme = "bearer",
        bearerFormat = "JWT",
        description = "JWT Bearer access token")
public class OpenApiConfig {

    private static final String PUBLIC_API_PREFIX = "/api/v1/public";

    @Bean
    public GroupedOpenApi publicJobsOpenApiGroup() {
        return GroupedOpenApi.builder()
                .group("public-jobs")
                .displayName("Public Job Search API")
                .pathsToMatch(PUBLIC_API_PREFIX + "/**")
                .build();
    }

    /**
     * Excludes {@code /api/v1/public/**} methods from the default {@code /api/api-docs} resource
     * without affecting {@link #publicJobsOpenApiGroup()} (Springdoc applies {@link
     * OpenApiMethodFilter} beans only to the default ungrouped resource, whereas {@code
     * GroupedOpenApi} only inherits {@code GlobalOpenApiMethodFilter} beans).
     */
    @Bean
    public OpenApiMethodFilter excludePublicJobsFromDefaultSpec() {
        return method -> !isPublicApiMethod(method);
    }

    private static boolean isPublicApiMethod(Method method) {
        RequestMapping classMapping =
                AnnotatedElementUtils.findMergedAnnotation(
                        method.getDeclaringClass(), RequestMapping.class);
        if (classMapping != null && hasPublicApiPrefix(classMapping)) {
            return true;
        }
        RequestMapping methodMapping =
                AnnotatedElementUtils.findMergedAnnotation(method, RequestMapping.class);
        return methodMapping != null && hasPublicApiPrefix(methodMapping);
    }

    private static boolean hasPublicApiPrefix(RequestMapping mapping) {
        for (String path : mapping.path()) {
            if (path.startsWith(PUBLIC_API_PREFIX)) {
                return true;
            }
        }
        for (String path : mapping.value()) {
            if (path.startsWith(PUBLIC_API_PREFIX)) {
                return true;
            }
        }
        return false;
    }
}
