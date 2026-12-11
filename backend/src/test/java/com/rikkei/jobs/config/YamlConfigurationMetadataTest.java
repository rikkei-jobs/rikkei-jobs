package com.rikkei.jobs.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.common.config.ServerCapacityConfig;
import java.io.IOException;
import java.io.InputStream;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.boot.logging.LogLevel;
import org.springframework.boot.logging.LoggerConfiguration;
import org.springframework.boot.logging.LoggingSystem;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.PropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;

@DisplayName("YAML Escaped Logging Keys, LoggingSystem & Metadata Binding Tests (C6)")
class YamlConfigurationMetadataTest {

    private static final List<String> TRACKED_LOGGERS =
            List.of(
                    "org.hibernate.orm.jdbc.error",
                    "com.rikkei.jobs",
                    "org.flywaydb",
                    "org.springframework.security",
                    "org.springframework");

    @Test
    @DisplayName(
            "Escaped dotted logging.level keys bind cleanly via Binder in base, dev, and prod YAML")
    void escapedLoggingKeysBindWithoutBracketsInDevAndProd() throws IOException {
        ConfigurableEnvironment devEnv = loadYamlEnvironment("application-dev.yml");
        Map<String, LogLevel> devLevels =
                Binder.get(devEnv)
                        .bind("logging.level", Bindable.mapOf(String.class, LogLevel.class))
                        .get();

        assertEquals(LogLevel.OFF, devLevels.get("org.hibernate.orm.jdbc.error"));
        assertEquals(LogLevel.DEBUG, devLevels.get("com.rikkei.jobs"));
        assertEquals(LogLevel.INFO, devLevels.get("org.flywaydb"));
        assertEquals(LogLevel.DEBUG, devLevels.get("org.springframework.security"));
        assertFalse(devLevels.containsKey("[org.hibernate.orm.jdbc.error]"));
        assertFalse(devLevels.containsKey("[com.rikkei.jobs]"));

        ConfigurableEnvironment prodEnv = loadYamlEnvironment("application-prod.yml");
        Map<String, LogLevel> prodLevels =
                Binder.get(prodEnv)
                        .bind("logging.level", Bindable.mapOf(String.class, LogLevel.class))
                        .get();

        assertEquals(LogLevel.OFF, prodLevels.get("org.hibernate.orm.jdbc.error"));
        assertEquals(LogLevel.INFO, prodLevels.get("com.rikkei.jobs"));
        assertEquals(LogLevel.WARN, prodLevels.get("org.springframework"));
        assertFalse(prodLevels.containsKey("[org.springframework]"));
    }

    @Test
    @DisplayName(
            "LoggingSystem applies escaped logging.level configuration and @Value metadata properties bind in dev and prod")
    void loggingSystemAndValuePropertiesBindUnderDevAndProd() {
        LoggingSystem loggingSystem = LoggingSystem.get(getClass().getClassLoader());
        Map<String, LogLevel> previousLevels = snapshotConfiguredLevels(loggingSystem);
        try {
            try (ConfigurableApplicationContext devContext =
                    new SpringApplicationBuilder(MinimalValueConfig.class)
                            .web(WebApplicationType.NONE)
                            .profiles("dev")
                            .properties("spring.main.banner-mode=off")
                            .run()) {
                assertLoggerLevel(loggingSystem, "org.hibernate.orm.jdbc.error", LogLevel.OFF);
                assertLoggerLevel(loggingSystem, "com.rikkei.jobs", LogLevel.DEBUG);
                assertLoggerLevel(loggingSystem, "org.flywaydb", LogLevel.INFO);
                assertLoggerLevel(loggingSystem, "org.springframework.security", LogLevel.DEBUG);

                MinimalValueConfig devBean = devContext.getBean(MinimalValueConfig.class);
                assertEquals(
                        "dev-insecure-jwt-secret-key-rikkei-jobs-min-32-chars", devBean.jwtSecret);
                assertEquals("http://localhost:3000", devBean.frontendUrl);
                assertEquals("no-reply@rikkeijobs.local", devBean.mailFrom);
                assertEquals(65000, devBean.keepAliveTimeoutMs);
                assertEquals(5000, devBean.connectionTimeoutMs);
                assertEquals(5000, devBean.queryTimeoutMs);

                ServerCapacityConfig capacityConfig =
                        devContext.getBean(ServerCapacityConfig.class);
                assertNotNull(capacityConfig);
            }

            try (ConfigurableApplicationContext prodContext =
                    new SpringApplicationBuilder(MinimalValueConfig.class)
                            .web(WebApplicationType.NONE)
                            .profiles("prod")
                            .properties(
                                    "spring.main.banner-mode=off",
                                    "SPRING_DATASOURCE_URL=jdbc:postgresql://127.0.0.1:5432/rikkeijobs",
                                    "SPRING_DATASOURCE_USERNAME=prod_user",
                                    "SPRING_DATASOURCE_PASSWORD=ValidStrongPassword#2026",
                                    "EXTERNAL_BASE_URL=https://partner.api.example.com",
                                    "EXTERNAL_SERVICE_KEY=prod-external-service-key-valid-32-chars-long",
                                    "CORS_ALLOWED_ORIGINS=https://rikkeijobs.com",
                                    "JWT_SECRET=super-secure-production-jwt-secret-key-32-bytes-minimum!",
                                    "CLOUDINARY_CLOUD_NAME=prod-rikkei-cloud",
                                    "CLOUDINARY_API_KEY=prod-cloudinary-key-123",
                                    "CLOUDINARY_API_SECRET=prod-cloudinary-secret-xyz-987",
                                    "CLOUDINARY_API_BASE_URL=https://api.cloudinary.com/v1_1",
                                    "CLOUDINARY_DELIVERY_BASE_URL=https://res.cloudinary.com/prod-rikkei-cloud/image/upload",
                                    "APP_FRONTEND_URL=https://rikkeijobs.com",
                                    "APP_MAIL_FROM=no-reply@rikkeijobs.com",
                                    "APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true",
                                    "APP_SECURITY_RATE_LIMIT_TRUSTED_PROXIES=172.28.0.0/16")
                            .run()) {
                assertLoggerLevel(loggingSystem, "org.hibernate.orm.jdbc.error", LogLevel.OFF);
                assertLoggerLevel(loggingSystem, "com.rikkei.jobs", LogLevel.INFO);
                assertLoggerLevel(loggingSystem, "org.springframework", LogLevel.WARN);

                MinimalValueConfig prodBean = prodContext.getBean(MinimalValueConfig.class);
                assertEquals(
                        "super-secure-production-jwt-secret-key-32-bytes-minimum!",
                        prodBean.jwtSecret);
                assertEquals("https://rikkeijobs.com", prodBean.frontendUrl);
                assertEquals("no-reply@rikkeijobs.com", prodBean.mailFrom);
                assertEquals(65000, prodBean.keepAliveTimeoutMs);
                assertEquals(5000, prodBean.connectionTimeoutMs);
                assertEquals(5000, prodBean.queryTimeoutMs);
            }
        } finally {
            for (Map.Entry<String, LogLevel> entry : previousLevels.entrySet()) {
                loggingSystem.setLogLevel(entry.getKey(), entry.getValue());
            }
        }
    }

    @Test
    @DisplayName(
            "additional-spring-configuration-metadata.json declares all 6 custom @Value properties cleanly")
    void additionalConfigurationMetadataDeclaresAllSixValueProperties() throws IOException {
        ClassPathResource metadataResource =
                new ClassPathResource("META-INF/additional-spring-configuration-metadata.json");
        assertTrue(metadataResource.exists());

        ObjectMapper mapper = new ObjectMapper();
        JsonNode root;
        try (InputStream in = metadataResource.getInputStream()) {
            root = mapper.readTree(in);
        }
        JsonNode props = root.get("properties");
        assertNotNull(props);
        assertTrue(props.isArray());

        Map<String, JsonNode> byName = new LinkedHashMap<>();
        for (JsonNode prop : props) {
            byName.put(prop.get("name").asText(), prop);
        }

        assertEquals(6, byName.size());
        assertMetadataEntry(byName, "jwt.secret", "java.lang.String", "");
        assertMetadataEntry(
                byName, "app.frontend-url", "java.lang.String", "http://localhost:3000");
        assertMetadataEntry(
                byName, "app.mail.from", "java.lang.String", "no-reply@rikkeijobs.local");
        assertMetadataEntry(
                byName, "app.server.tomcat.keep-alive-timeout-ms", "java.lang.Integer", "65000");
        assertMetadataEntry(
                byName, "app.server.tomcat.connection-timeout-ms", "java.lang.Integer", "5000");
        assertMetadataEntry(
                byName, "app.server.persistence.query-timeout-ms", "java.lang.Integer", "5000");
    }

    private static void assertMetadataEntry(
            Map<String, JsonNode> byName,
            String name,
            String expectedType,
            String expectedDefault) {
        JsonNode node = byName.get(name);
        assertNotNull(node, "Missing metadata property: " + name);
        assertEquals(expectedType, node.get("type").asText());
        assertFalse(node.get("description").asText().isBlank());
        assertEquals(expectedDefault, node.get("defaultValue").asText());
    }

    private static ConfigurableEnvironment loadYamlEnvironment(String profileYaml)
            throws IOException {
        StandardEnvironment env = new StandardEnvironment();
        YamlPropertySourceLoader loader = new YamlPropertySourceLoader();
        for (PropertySource<?> ps : loader.load("base", new ClassPathResource("application.yml"))) {
            env.getPropertySources().addLast(ps);
        }
        for (PropertySource<?> ps : loader.load("profile", new ClassPathResource(profileYaml))) {
            env.getPropertySources().addFirst(ps);
        }
        return env;
    }

    private static Map<String, LogLevel> snapshotConfiguredLevels(LoggingSystem loggingSystem) {
        Map<String, LogLevel> snapshot = new LinkedHashMap<>();
        for (String logger : TRACKED_LOGGERS) {
            LoggerConfiguration cfg = loggingSystem.getLoggerConfiguration(logger);
            snapshot.put(logger, cfg != null ? cfg.getConfiguredLevel() : null);
        }
        return snapshot;
    }

    private static void assertLoggerLevel(
            LoggingSystem loggingSystem, String loggerName, LogLevel expected) {
        LoggerConfiguration cfg = loggingSystem.getLoggerConfiguration(loggerName);
        assertNotNull(cfg, "Expected LoggerConfiguration for " + loggerName);
        assertEquals(expected, cfg.getConfiguredLevel());
    }

    @Configuration
    @Import(ServerCapacityConfig.class)
    static class MinimalValueConfig {
        final String jwtSecret;
        final String frontendUrl;
        final String mailFrom;
        final int keepAliveTimeoutMs;
        final int connectionTimeoutMs;
        final int queryTimeoutMs;

        MinimalValueConfig(
                @Value("${jwt.secret:}") String jwtSecret,
                @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl,
                @Value("${app.mail.from:no-reply@rikkeijobs.local}") String mailFrom,
                @Value("${app.server.tomcat.keep-alive-timeout-ms:65000}") int keepAliveTimeoutMs,
                @Value("${app.server.tomcat.connection-timeout-ms:5000}") int connectionTimeoutMs,
                @Value("${app.server.persistence.query-timeout-ms:5000}") int queryTimeoutMs) {
            this.jwtSecret = jwtSecret;
            this.frontendUrl = frontendUrl;
            this.mailFrom = mailFrom;
            this.keepAliveTimeoutMs = keepAliveTimeoutMs;
            this.connectionTimeoutMs = connectionTimeoutMs;
            this.queryTimeoutMs = queryTimeoutMs;
        }
    }
}
