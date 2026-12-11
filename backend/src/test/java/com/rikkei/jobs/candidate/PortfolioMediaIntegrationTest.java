package com.rikkei.jobs.candidate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.candidate.dto.PortfolioProjectRequest;
import com.rikkei.jobs.candidate.dto.PortfolioProjectResponse;
import com.rikkei.jobs.candidate.service.CandidateFileValidator.ValidatedFile;
import com.rikkei.jobs.candidate.service.PortfolioService;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import jakarta.persistence.EntityManager;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Real persistence and authorization coverage for portfolio image management. */
@SpringBootTest
@Testcontainers
@ActiveProfiles("dev")
@Transactional
class PortfolioMediaIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository users;
    @Autowired private JwtService jwt;
    @Autowired private PortfolioService service;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private EntityManager entityManager;

    private MockMvc mvc;
    private Long ownerId;
    private Long projectId;
    private PortfolioProjectResponse project;

    @BeforeEach
    void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        ownerId = users.findByEmail("candidate1@rikkeijobs.test").orElseThrow().getId();
        projectId =
                service.create(
                                ownerId,
                                new PortfolioProjectRequest(
                                        "Image management regression",
                                        null,
                                        null,
                                        null,
                                        null,
                                        null,
                                        null,
                                        null,
                                        true))
                        .id();
        for (int index = 0; index < 3; index++) {
            project =
                    service.addImage(
                            ownerId,
                            projectId,
                            "image.png",
                            new ValidatedFile(new byte[] {1, 2, 3}, "image/png", "PNG", "png"),
                            null);
        }
        entityManager.flush();
        entityManager.clear();
    }

    private RequestPostProcessor bearer(String email) {
        String token =
                jwt.generateToken(users.findByEmail(email + "@rikkeijobs.test").orElseThrow());
        return request -> {
            request.addHeader("Authorization", "Bearer " + token);
            return request;
        };
    }

    private String mediaUrl() {
        return "/api/v1/profiles/me/portfolio/" + projectId + "/media";
    }

    @Test
    void reorderingPersistsAndSelectsTheCover() throws Exception {
        Long first = project.media().get(0).id();
        Long second = project.media().get(1).id();
        Long third = project.media().get(2).id();
        mvc.perform(
                        put(mediaUrl() + "/order")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(List.of(third, first, second).toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.media[0].id").value(third))
                .andExpect(jsonPath("$.media[1].id").value(first))
                .andExpect(jsonPath("$.media[2].sortOrder").value(2));
        entityManager.flush();
        entityManager.clear();
        var saved =
                service.listMine(ownerId).stream()
                        .filter(item -> item.id().equals(projectId))
                        .findFirst()
                        .orElseThrow();
        assertEquals(
                List.of(third, first, second),
                saved.media().stream().map(item -> item.id()).toList());
    }

    @Test
    void deletionRemovesOnlyTheSelectedImageAndBlobAndCompactsOrder() throws Exception {
        var removed = project.media().get(0);
        mvc.perform(delete(mediaUrl() + "/" + removed.id()).with(bearer("candidate1")))
                .andExpect(status().isNoContent());
        entityManager.flush();
        entityManager.clear();
        assertEquals(
                0,
                jdbc.queryForObject(
                        "SELECT count(*) FROM portfolio_media WHERE id = ?",
                        Integer.class,
                        removed.id()));
        Long fileId = Long.valueOf(removed.url().substring("/api/v1/files/".length()));
        assertEquals(
                0,
                jdbc.queryForObject(
                        "SELECT count(*) FROM candidate_files WHERE id = ?",
                        Integer.class,
                        fileId));
        assertEquals(
                2,
                jdbc.queryForObject(
                        "SELECT count(*) FROM portfolio_media WHERE project_id = ?",
                        Integer.class,
                        projectId));
        assertEquals(
                List.of(0, 1),
                jdbc.queryForList(
                        "SELECT sort_order FROM portfolio_media WHERE project_id = ? ORDER BY sort_order",
                        Integer.class,
                        projectId));
        var added =
                service.addImage(
                        ownerId,
                        projectId,
                        "replacement.png",
                        new ValidatedFile(new byte[] {4}, "image/png", "PNG", "png"),
                        null);
        assertEquals(
                List.of(0, 1, 2), added.media().stream().map(item -> item.sortOrder()).toList());
    }

    @Test
    void anotherCandidateCannotDeleteOrReorderImages() throws Exception {
        mvc.perform(
                        delete(mediaUrl() + "/" + project.media().get(0).id())
                                .with(bearer("candidate2")))
                .andExpect(status().isNotFound());
        mvc.perform(
                        put(mediaUrl() + "/order")
                                .with(bearer("candidate2"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("[]"))
                .andExpect(status().isNotFound());
    }

    @Test
    void missingOrForeignImageCannotBeDeletedFromAnOwnedProject() throws Exception {
        var other =
                service.create(
                        ownerId,
                        new PortfolioProjectRequest(
                                "Other project", null, null, null, null, null, null, null, true));
        var otherImage =
                service.addImage(
                                ownerId,
                                other.id(),
                                "other.png",
                                new ValidatedFile(new byte[] {1}, "image/png", "PNG", "png"),
                                null)
                        .media()
                        .get(0);
        mvc.perform(delete(mediaUrl() + "/" + otherImage.id()).with(bearer("candidate1")))
                .andExpect(status().isNotFound());
        mvc.perform(delete(mediaUrl() + "/9223372036854775807").with(bearer("candidate1")))
                .andExpect(status().isNotFound());
    }

    @Test
    void reorderingRejectsMissingDuplicateAndForeignIds() throws Exception {
        Long first = project.media().get(0).id();
        for (String invalid :
                List.of(
                        "[]",
                        List.of(first, first, first).toString(),
                        List.of(first, project.media().get(1).id(), Long.MAX_VALUE).toString())) {
            mvc.perform(
                            put(mediaUrl() + "/order")
                                    .with(bearer("candidate1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(invalid))
                    .andExpect(status().isBadRequest());
        }
        assertEquals(
                0,
                jdbc.queryForObject(
                        "SELECT sort_order FROM portfolio_media WHERE id = ?",
                        Integer.class,
                        first));
    }

    @Test
    void iocImagesCanBeRemovedWithoutDeletingTheVerifiedProject() throws Exception {
        var ioc =
                service.listMine(ownerId).stream()
                        .filter(PortfolioProjectResponse::verified)
                        .findFirst()
                        .orElseThrow();
        var image =
                service.addImage(
                                ownerId,
                                ioc.id(),
                                "ioc.png",
                                new ValidatedFile(new byte[] {1}, "image/png", "PNG", "png"),
                                null)
                        .media()
                        .get(0);
        mvc.perform(
                        delete("/api/v1/profiles/me/portfolio/" + ioc.id() + "/media/" + image.id())
                                .with(bearer("candidate1")))
                .andExpect(status().isNoContent());
        entityManager.flush();
        assertEquals(
                1,
                jdbc.queryForObject(
                        "SELECT count(*) FROM portfolio_projects WHERE id = ? AND source = 'IOC'",
                        Integer.class,
                        ioc.id()));
        assertEquals(
                0,
                jdbc.queryForObject(
                        "SELECT count(*) FROM portfolio_media WHERE id = ?",
                        Integer.class,
                        image.id()));
    }

    @Test
    void imageManagementLeavesEvidenceAttachmentsUntouched() throws Exception {
        Long evidenceId =
                jdbc.queryForObject(
                        "INSERT INTO portfolio_media (project_id, type, url, sort_order) VALUES (?, 'EVIDENCE', 'https://example.com/evidence', 9) RETURNING id",
                        Long.class,
                        projectId);
        entityManager.clear();
        mvc.perform(delete(mediaUrl() + "/" + evidenceId).with(bearer("candidate1")))
                .andExpect(status().isNotFound());
        var order = project.media().reversed().stream().map(item -> item.id()).toList();
        mvc.perform(
                        put(mediaUrl() + "/order")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(order.toString()))
                .andExpect(status().isOk());
        entityManager.flush();
        assertEquals(
                9,
                jdbc.queryForObject(
                        "SELECT sort_order FROM portfolio_media WHERE id = ?",
                        Integer.class,
                        evidenceId));
    }

    @Test
    void unauthenticatedAndHrRequestsAreRejected() throws Exception {
        mvc.perform(delete(mediaUrl() + "/" + project.media().get(0).id()))
                .andExpect(status().isUnauthorized());
        mvc.perform(
                        put(mediaUrl() + "/order")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("[]"))
                .andExpect(status().isUnauthorized());
        mvc.perform(delete(mediaUrl() + "/" + project.media().get(0).id()).with(bearer("hr2")))
                .andExpect(status().isForbidden());
        mvc.perform(
                        put(mediaUrl() + "/order")
                                .with(bearer("hr2"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("[]"))
                .andExpect(status().isForbidden());
    }

    @Test
    void hrDownloadsOnlyImagesOfVisibleProjectsOfPublicProfiles() throws Exception {
        String imageUrl = project.media().get(0).url();
        jdbc.update(
                "UPDATE candidate_profiles SET is_public = TRUE, visibility = 'PUBLIC'"
                        + " WHERE user_id = ?",
                ownerId);

        mvc.perform(get(imageUrl).with(bearer("hr2"))).andExpect(status().isOk());

        jdbc.update("UPDATE portfolio_projects SET visible = FALSE WHERE id = ?", projectId);
        mvc.perform(get(imageUrl).with(bearer("hr2")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mvc.perform(get(imageUrl).with(bearer("candidate1"))).andExpect(status().isOk());

        jdbc.update("UPDATE portfolio_projects SET visible = TRUE WHERE id = ?", projectId);
        jdbc.update(
                "UPDATE candidate_profiles SET is_public = FALSE, visibility = 'PRIVATE'"
                        + " WHERE user_id = ?",
                ownerId);
        mvc.perform(get(imageUrl).with(bearer("hr2"))).andExpect(status().isNotFound());
    }
}
