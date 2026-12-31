package com.rikkei.jobs.common.security;

import com.rikkei.jobs.identity.security.JwtAuthFilter;
import com.rikkei.jobs.identity.security.MustChangePasswordFilter;
import jakarta.servlet.DispatcherType;
import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Spring Security Configuration. Restricts access to all business endpoints, requiring
 * authentication. Permits public access only to auth endpoints (login, sso, forgot/reset password),
 * /api/v1/health, Actuator health, error, and OpenAPI documentation. Test endpoints
 * (/api/v1/test/**) are only permitted when the dev profile is active.
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final CustomAuthenticationEntryPoint authenticationEntryPoint;
    private final CustomAccessDeniedHandler accessDeniedHandler;
    private final JwtAuthFilter jwtAuthFilter;
    private final MustChangePasswordFilter mustChangePasswordFilter;
    private final RoutePolicyRegistry routePolicyRegistry;
    private final Environment environment;
    private final String corsAllowedOrigins;

    @org.springframework.beans.factory.annotation.Autowired
    public SecurityConfig(
            CustomAuthenticationEntryPoint authenticationEntryPoint,
            CustomAccessDeniedHandler accessDeniedHandler,
            JwtAuthFilter jwtAuthFilter,
            MustChangePasswordFilter mustChangePasswordFilter,
            RoutePolicyRegistry routePolicyRegistry,
            Environment environment,
            @Value("${CORS_ALLOWED_ORIGINS:}") String corsAllowedOrigins) {
        this.authenticationEntryPoint = authenticationEntryPoint;
        this.accessDeniedHandler = accessDeniedHandler;
        this.jwtAuthFilter = jwtAuthFilter;
        this.mustChangePasswordFilter = mustChangePasswordFilter;
        this.routePolicyRegistry = routePolicyRegistry;
        this.environment = environment;
        this.corsAllowedOrigins = corsAllowedOrigins;
    }

    public SecurityConfig(
            CustomAuthenticationEntryPoint authenticationEntryPoint,
            CustomAccessDeniedHandler accessDeniedHandler,
            Environment environment,
            String corsAllowedOrigins) {
        this(
                authenticationEntryPoint,
                accessDeniedHandler,
                null,
                null,
                new RoutePolicyRegistry(),
                environment,
                corsAllowedOrigins);
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http.csrf(csrf -> csrf.disable())
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(
                        session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(
                        exceptions ->
                                exceptions
                                        .authenticationEntryPoint(authenticationEntryPoint)
                                        .accessDeniedHandler(accessDeniedHandler))
                .authorizeHttpRequests(
                        auth -> {
                            // SSE responses finish with a container ASYNC re-dispatch of a request
                            // that was already authorized. Stateless JWT does not survive it, so
                            // denying here would abort the committed stream. Clients cannot start
                            // an ASYNC dispatch themselves.
                            auth.dispatcherTypeMatchers(DispatcherType.ASYNC).permitAll();
                            boolean isDev = environment.matchesProfiles("dev");
                            for (RoutePolicy policy : routePolicyRegistry.policies()) {
                                if (policy.devOnly() && !isDev) {
                                    continue;
                                }
                                var matcher =
                                        (policy.method() != null && policy.methodScoped())
                                                ? auth.requestMatchers(
                                                        policy.method(), policy.pattern())
                                                : auth.requestMatchers(policy.pattern());
                                switch (policy.accessType()) {
                                    case PUBLIC -> matcher.permitAll();
                                    case AUTHENTICATED_ANY -> matcher.authenticated();
                                    case ROLES ->
                                            matcher.hasAnyRole(
                                                    policy.allowedRoles().toArray(String[]::new));
                                }
                            }
                            auth.anyRequest().denyAll();
                        });

        if (jwtAuthFilter != null) {
            http.addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
            if (mustChangePasswordFilter != null) {
                http.addFilterAfter(mustChangePasswordFilter, JwtAuthFilter.class);
            }
        }

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();

        List<String> origins;
        if (corsAllowedOrigins != null && !corsAllowedOrigins.trim().isEmpty()) {
            origins =
                    Arrays.stream(corsAllowedOrigins.split(","))
                            .map(origin -> origin.trim())
                            .filter(s -> !s.isEmpty())
                            .toList();
        } else {
            if (environment.matchesProfiles("prod")) {
                throw new IllegalStateException(
                        "CORS_ALLOWED_ORIGINS must be set and non-empty in prod profile");
            }
            origins = List.of("http://localhost:3000", "http://127.0.0.1:3000");
        }

        config.setAllowedOrigins(origins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(
                List.of(
                        "Authorization",
                        "Content-Type",
                        "Accept",
                        "X-Requested-With",
                        "Origin",
                        "Access-Control-Request-Method",
                        "Access-Control-Request-Headers",
                        "X-Service-Key"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
