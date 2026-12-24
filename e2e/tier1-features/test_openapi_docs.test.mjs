// Tier 1: Feature Coverage — OpenAPI /api/docs, Swagger UI Assets & Legacy Routes
// Verifies /api/docs redirect and HTML rendering, Swagger UI CSS/JS/PNG/config assets on :8080 and :3000,
// full OpenAPI 179-path / 209-operation contract (plus 4-path / 4-operation public-jobs group), @Hidden exclusion of TestErrorController, and hr1 allow-list

import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import {
  BACKEND_BASE_URL,
  FRONTEND_BASE_URL,
  isReachable,
} from "../config.mjs";
import { http } from "../helpers/http-client.mjs";
import {
  DEV_SEED_PASSWORD,
  authHeaders,
  loginUser,
  assertNoSniffHeader,
  assertUnifiedErrorResponse,
} from "../helpers/company-fixtures.mjs";

const EXPECTED_OPERATIONS = new Map([
  ["/api/v1/admin/ai-config", ["get", "put"]],
  ["/api/v1/admin/ai-logs", ["get"]],
  ["/api/v1/admin/ai-usage/summary", ["get"]],
  ["/api/v1/auth/sso", ["post"]],
  ["/api/v1/auth/login", ["post"]],
  ["/api/v1/auth/change-password", ["post"]],
  ["/api/v1/auth/forgot-password", ["post"]],
  ["/api/v1/auth/reset-password", ["post"]],
  ["/api/v1/auth/me", ["get"]],
  ["/api/v1/health", ["get"]],
  ["/api/v1/staff/companies", ["get", "post"]],
  ["/api/v1/staff/companies/{id}", ["get"]],
  ["/api/v1/staff/companies/{id}/jobs", ["get"]],
  ["/api/v1/staff/companies/{id}/hr-accounts", ["post"]],
  ["/api/v1/staff/companies/{companyId}/history", ["get"]],
  ["/api/v1/staff/companies/{companyId}/lock", ["post"]],
  ["/api/v1/staff/companies/{companyId}/unlock", ["post"]],
  ["/api/v1/staff/jobs", ["get"]],
  ["/api/v1/staff/jobs/{jobId}", ["get"]],
  ["/api/v1/staff/jobs/{jobId}/approve", ["post"]],
  ["/api/v1/staff/jobs/{jobId}/close", ["post"]],
  ["/api/v1/staff/jobs/{jobId}/reject", ["post"]],
  ["/api/v1/staff/hr-accounts/{id}/lock", ["post"]],
  ["/api/v1/staff/hr-accounts/{id}/unlock", ["post"]],
  ["/api/v1/companies/me", ["get", "put"]],
  ["/api/v1/companies/me/jobs", ["get"]],
  ["/api/v1/companies/me/jobs/summary", ["get"]],
  ["/api/v1/companies/me/interns", ["get"]],
  ["/api/v1/companies/me/interns/{userId}", ["get"]],
  ["/api/v1/companies/me/logo", ["post"]],
  ["/api/v1/companies/me/interviews", ["get"]],
  ["/api/v1/companies/{id}", ["get"]],
  ["/api/v1/skills", ["get"]],
  ["/api/v1/jobs", ["post"]],
  ["/api/v1/jobs/{jobId}", ["get", "put"]],
  ["/api/v1/jobs/{jobId}/skills", ["put"]],
  ["/api/v1/jobs/{jobId}/submit", ["post"]],
  ["/api/v1/jobs/{jobId}/close", ["post"]],
  ["/api/v1/jobs/{id}/match/me", ["get"]],
  ["/api/v1/jobs/{id}/match/{userId}", ["get"]],
  ["/api/v1/jobs/{id}/candidates", ["get"]],
  ["/api/v1/jobs/{id}/shortlist", ["get"]],
  ["/api/v1/jobs/{id}/shortlist/{userId}", ["post", "delete"]],
  ["/api/v1/jobs/{id}/invite/{userId}", ["post"]],
  ["/api/v1/evaluations", ["post"]],
  ["/api/v1/evaluations/{id}", ["get", "put"]],
  ["/api/v1/evaluations/{id}/submit", ["post"]],
  ["/api/v1/evaluation-templates", ["get"]],
  ["/api/v1/integrations/pm/evaluation-links", ["post"]],
  ["/api/v1/evaluate/{token}", ["get"]],
  ["/api/v1/profiles/{userId}/evaluations", ["get"]],
  ["/api/v1/profiles/me/skills", ["get"]],
  ["/api/v1/profiles/me/skills/recompute", ["post"]],
  ["/api/v1/profiles/me", ["get", "put"]],
  ["/api/v1/profiles/me/educations", ["get", "post"]],
  ["/api/v1/profiles/me/educations/{id}", ["delete", "put"]],
  ["/api/v1/profiles/me/certificates", ["get", "post"]],
  ["/api/v1/profiles/me/certificates/{id}", ["delete", "put"]],
  ["/api/v1/profiles/me/self-skills", ["put"]],
  ["/api/v1/profiles/me/visibility", ["get"]],
  ["/api/v1/profiles/me/publish", ["post"]],
  ["/api/v1/profiles/me/withdraw", ["post"]],
  ["/api/v1/profiles/me/review-history", ["get"]],
  ["/api/v1/staff/profile-reviews", ["get"]],
  ["/api/v1/staff/profiles/{userId}/approve", ["post"]],
  ["/api/v1/staff/profiles/{userId}/reject", ["post"]],
  ["/api/v1/staff/profiles/{userId}/preview", ["get"]],
  ["/api/v1/staff/profiles/{userId}/self-declared", ["put"]],
  ["/api/v1/files", ["post"]],
  ["/api/v1/files/{id}", ["get"]],
  ["/api/v1/profiles/me/portfolio", ["get", "post"]],
  ["/api/v1/profiles/me/portfolio/order", ["put"]],
  ["/api/v1/profiles/me/portfolio/{id}", ["delete", "put"]],
  ["/api/v1/profiles/me/portfolio/{id}/media", ["post"]],
  ["/api/v1/profiles/me/portfolio/{id}/media/order", ["put"]],
  ["/api/v1/profiles/me/portfolio/{id}/media/{mediaId}", ["delete"]],
  ["/api/v1/profiles/{userId}/portfolio", ["get"]],
  ["/api/v1/profiles/{userId}/skills", ["get"]],
  ["/api/v1/target-positions", ["get"]],
  ["/api/v1/me/target", ["get", "put"]],
  ["/api/v1/me/gap-analysis", ["get"]],
  ["/api/v1/me/job-recommendations", ["get"]],
  ["/api/v1/me/course-suggestions", ["get"]],
  ["/api/v1/me/enrollments", ["get", "post"]],
  ["/api/v1/me/enrollments/refresh", ["post"]],
  ["/api/v1/me/learning-path", ["get", "post"]],
  ["/api/v1/profiles/me/internships", ["get"]],
  ["/api/v1/profiles/{userId}/internships", ["get"]],
  ["/api/v1/profiles/{userId}/internships/{id}", ["get"]],
  ["/api/v1/staff/internship-demands", ["get"]],
  ["/api/v1/staff/internship-placements", ["post"]],
  ["/api/v1/staff/internship-placements/{id}/cancel", ["post"]],
  ["/api/v1/jobs/{id}/apply", ["post"]],
  ["/api/v1/me/applications", ["get"]],
  ["/api/v1/me/applications/{id}", ["get"]],
  ["/api/v1/me/applications/{id}/withdraw", ["post"]],
  ["/api/v1/me/applications/{id}/cv-snapshot", ["get"]],
  ["/api/v1/hr/jobs/{jobId}/applications", ["get"]],
  ["/api/v1/hr/jobs/{jobId}/applications/{applicationId}", ["get"]],
  ["/api/v1/hr/jobs/{jobId}/applications/{applicationId}/cv-snapshot", ["get"]],
  ["/api/v1/hr/jobs", ["get"]],
  ["/api/v1/jobs/{id}/board", ["get"]],
  ["/api/v1/applications/{id}", ["get"]],
  ["/api/v1/applications/{id}/cv-snapshot", ["get"]],
  ["/api/v1/applications/{id}/transition", ["post"]],
  ["/api/v1/applications/{id}/rounds", ["post"]],
  ["/api/v1/applications/{id}/rounds/{roundId}", ["put"]],
  ["/api/v1/applications/{id}/offer", ["post"]],
  ["/api/v1/applications/{id}/offer/confirm-onboard", ["post"]],
  ["/api/v1/me/offers", ["get"]],
  ["/api/v1/me/offers/{id}", ["get"]],
  ["/api/v1/me/offers/{id}/accept", ["post"]],
  ["/api/v1/me/offers/{id}/decline", ["post"]],
  ["/api/v1/me/employment-records", ["get"]],
  ["/api/v1/me/interviews", ["get"]],
  ["/api/v1/me/interviews/{roundId}/pick", ["post"]],
  ["/api/v1/me/invitations", ["get"]],
  ["/api/v1/me/invitations/{id}/decline", ["post"]],
  ["/api/v1/rounds/{roundId}/slots", ["post"]],
  ["/api/v1/rounds/{roundId}/reschedule", ["post"]],
  ["/api/v1/staff/applications", ["get"]],
  ["/api/v1/mentor/evaluation-tasks", ["get"]],
  ["/api/v1/mentor/evaluation-tasks/candidate-summary", ["get"]],
  ["/api/v1/staff/sync/{userId}", ["post"]],
  ["/api/v1/staff/sync-runs", ["get"]],
  ["/api/v1/staff/external-records/{id}/override", ["put"]],
  ["/api/v1/staff/external-records", ["get"]],
  ["/api/v1/staff/sync/candidates", ["get"]],
  ["/api/v1/me/self-assessment/template", ["get"]],
  ["/api/v1/me/self-assessments", ["post"]],
  ["/api/v1/me/skill-comparison", ["get"]],
  ["/api/v1/cvs", ["get", "post"]],
  ["/api/v1/cvs/{id}", ["get", "put", "delete"]],
  ["/api/v1/cvs/{id}/sections", ["put"]],
  ["/api/v1/cvs/{id}/preview", ["get"]],
  ["/api/v1/cvs/{id}/catalog", ["get"]],
  ["/api/v1/cvs/{id}/pdf", ["get"]],
  ["/api/v1/cvs/{id}/ai-write", ["post"]],
  ["/api/v1/cvs/{id}/ai-drafts", ["get"]],
  ["/api/v1/ai-drafts/{id}/accept", ["post"]],
  ["/api/v1/ai-drafts/{id}/discard", ["post"]],
  ["/api/v1/me/interview-practices", ["get", "post"]],
  ["/api/v1/me/interview-practices/{id}", ["get"]],
  ["/api/v1/me/interview-practices/{id}/questions/{qid}/answer", ["post"]],
  ["/api/v1/me/interview-practices/{id}/finish", ["post"]],
  ["/api/v1/me/conversations", ["get", "post"]],
  ["/api/v1/me/conversations/{id}/messages", ["get", "post"]],
  ["/api/v1/me/conversations/{id}/messages/stream", ["post"]],
  ["/api/v1/candidates", ["get"]],
  ["/api/v1/candidates/{userId}", ["get"]],
  ["/api/v1/candidates/{userId}/contact-requests", ["post"]],
  ["/api/v1/candidates/{userId}/contact", ["get"]],
  ["/api/v1/me/contact-access-logs", ["get"]],
  ["/api/v1/staff/contact-requests", ["get"]],
  ["/api/v1/staff/contact-requests/{id}/approve", ["post"]],
  ["/api/v1/staff/contact-requests/{id}/reject", ["post"]],
  ["/api/v1/staff/contact-access-logs", ["get"]],
  ["/api/v1/reports/recruitment", ["get"]],
  ["/api/v1/reports/recruitment/export", ["get"]],
  ["/api/v1/staff/upskilling", ["get"]],
  ["/api/v1/staff/upskilling/summary", ["get"]],
  ["/api/v1/staff/upskilling/export", ["get"]],
  ["/api/v1/staff/upskilling/{candidateId}/learning-path", ["get"]],
  ["/api/v1/admin/skills", ["get", "post"]],
  ["/api/v1/admin/skills/{id}", ["put", "delete"]],
  ["/api/v1/admin/skills/{id}/active", ["patch"]],
  ["/api/v1/admin/score-weights", ["get", "put"]],
  ["/api/v1/admin/evaluation-templates", ["get", "post"]],
  ["/api/v1/admin/evaluation-templates/{id}", ["get", "put", "delete"]],
  ["/api/v1/admin/profiles/{userId}", ["put"]],
  ["/api/v1/admin/evidences/{id}", ["put"]],
  ["/api/v1/me/data-reports", ["get", "post"]],
  ["/api/v1/admin/data-reports", ["get"]],
  ["/api/v1/admin/data-reports/{id}", ["put"]],
  ["/api/v1/admin/change-logs", ["get"]],
  ["/api/v1/profiles/me/competency", ["get"]],
  ["/api/v1/profiles/{userId}/competency", ["get"]],
  ["/api/v1/profiles/{userId}/badges", ["get"]],
  ["/api/v1/admin/users/{id}/skills/{skillId}/score", ["put", "delete"]],
]);

const PUBLIC_OPERATIONS = new Set([
  "post /api/v1/auth/sso",
  "post /api/v1/auth/login",
  "post /api/v1/auth/forgot-password",
  "post /api/v1/auth/reset-password",
  "get /api/v1/health",
  "get /api/v1/evaluate/{token}",
]);

const SERVICE_KEY_OPERATIONS = new Set([
  "post /api/v1/integrations/pm/evaluation-links",
]);

const HTTP_METHODS = ["get", "post", "put", "patch", "delete"];

const REQUIRED_CSP_DIRECTIVES = [
  "script-src",
  "style-src",
  "img-src",
  "connect-src",
];
const OPTIONAL_ELEM_CSP_DIRECTIVES = ["script-src-elem", "style-src-elem"];

function parseCspDirectives(policy) {
  const directives = new Map();
  for (const rawDirective of policy.split(";")) {
    const trimmed = rawDirective.trim();
    if (!trimmed) continue;
    const parts = trimmed.toLowerCase().split(/\s+/);
    const name = parts[0];
    // Per W3C CSP spec, the first occurrence of a duplicate directive wins
    if (!directives.has(name)) {
      directives.set(name, parts.slice(1));
    }
  }
  return directives;
}

function assertEffectiveCspAllowsSelf(
  effectiveTokens,
  directiveName,
  contextLabel,
  csp,
) {
  if (!effectiveTokens) return;
  assert.ok(
    !effectiveTokens.includes("'none'"),
    `${contextLabel} CSP must not block ${directiveName} with 'none': ${csp}`,
  );
  if (directiveName === "script-src" || directiveName === "script-src-elem") {
    assert.ok(
      !effectiveTokens.includes("'strict-dynamic'"),
      `${contextLabel} CSP must not use 'strict-dynamic' on ${directiveName} without nonces: ${csp}`,
    );
  }
  const allowsSelf =
    effectiveTokens.includes("'self'") || effectiveTokens.includes("*");
  assert.ok(
    allowsSelf,
    `${contextLabel} CSP ${directiveName} must allow 'self' or '*': ${csp}`,
  );
}

function assertNoBlockingCsp(headers, contextLabel) {
  const csp = headers.get("content-security-policy");
  if (!csp || !csp.trim()) return;

  // Fetch Headers.get joins multiple CSP headers with commas; every policy must permit Swagger UI
  const policies = csp
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  for (const policy of policies) {
    const directives = parseCspDirectives(policy);
    const defaultTokens = directives.get("default-src");

    for (const directive of REQUIRED_CSP_DIRECTIVES) {
      const effectiveTokens = directives.get(directive) ?? defaultTokens;
      assertEffectiveCspAllowsSelf(
        effectiveTokens,
        directive,
        contextLabel,
        csp,
      );
    }

    for (const elemDirective of OPTIONAL_ELEM_CSP_DIRECTIVES) {
      if (directives.has(elemDirective)) {
        assertEffectiveCspAllowsSelf(
          directives.get(elemDirective),
          elemDirective,
          contextLabel,
          csp,
        );
      }
    }
  }
}

function extractRelativeSwaggerAssets(indexHtml) {
  const refs = new Set();
  const attrRegex = /(?:href|src)=["'](\.\/[^"']+)["']/gi;
  for (const match of indexHtml.matchAll(attrRegex)) {
    const cleanRef = match[1].replace(/^\.\//, "");
    refs.add(`/api/swagger-ui/${cleanRef}`);
  }
  return [...refs];
}

describe("Tier 1: OpenAPI /api/docs & Swagger UI Verification", () => {
  let backendOnline = false;
  let frontendOnline = false;

  before(async () => {
    backendOnline = await isReachable(`${BACKEND_BASE_URL}/api/v1/health`);
    frontendOnline = await isReachable(FRONTEND_BASE_URL);
  });

  it("TC-T1-DOCS-01: Should redirect /api/docs -> /api/swagger-ui/index.html and render Swagger UI on :8080 and :3000 without CSP block", async () => {
    assert.ok(backendOnline, "Backend service must be reachable");
    assert.ok(frontendOnline, "Frontend Nginx proxy must be reachable");

    for (const [label, baseUrl] of [
      ["backend :8080", BACKEND_BASE_URL],
      ["frontend :3000", FRONTEND_BASE_URL],
    ]) {
      const redirectRes = await http.get(`${baseUrl}/api/docs`, {
        redirect: "manual",
      });
      assert.strictEqual(
        redirectRes.status,
        302,
        `${label} GET /api/docs must return 302, got ${redirectRes.status}`,
      );
      const location = redirectRes.headers.get("location") || "";
      assert.ok(
        location.endsWith("/api/swagger-ui/index.html"),
        `${label} Location must end with /api/swagger-ui/index.html, got "${location}"`,
      );

      const pageRes = await http.get(`${baseUrl}/api/docs`);
      assert.strictEqual(
        pageRes.status,
        200,
        `${label} followed /api/docs must return 200, got ${pageRes.status}`,
      );
      const contentType = (
        pageRes.headers.get("content-type") || ""
      ).toLowerCase();
      assert.ok(
        contentType.includes("text/html"),
        `${label} expected text/html, got "${contentType}"`,
      );
      assert.ok(
        pageRes.rawText.includes('id="swagger-ui"'),
        `${label} HTML must contain #swagger-ui root`,
      );
      assert.ok(
        pageRes.rawText.includes("<title>Swagger UI</title>"),
        `${label} HTML must contain Swagger UI title`,
      );
      assertNoBlockingCsp(pageRes.headers, label);
      assertNoSniffHeader(pageRes.headers);
    }
  });

  it("TC-T1-DOCS-02: Should serve all Swagger UI CSS/JS/PNG assets and swagger-config cleanly on :8080 and :3000", async () => {
    assert.ok(backendOnline, "Backend service must be reachable");
    assert.ok(frontendOnline, "Frontend Nginx proxy must be reachable");

    const expectedAssets = [
      { path: "/api/swagger-ui/swagger-ui.css", mimeFragment: "text/css" },
      { path: "/api/swagger-ui/index.css", mimeFragment: "text/css" },
      {
        path: "/api/swagger-ui/swagger-ui-bundle.js",
        mimeFragment: "javascript",
      },
      {
        path: "/api/swagger-ui/swagger-ui-standalone-preset.js",
        mimeFragment: "javascript",
      },
      {
        path: "/api/swagger-ui/swagger-initializer.js",
        mimeFragment: "javascript",
      },
      { path: "/api/swagger-ui/favicon-32x32.png", mimeFragment: "image/png" },
      { path: "/api/swagger-ui/favicon-16x16.png", mimeFragment: "image/png" },
    ];

    for (const [label, baseUrl] of [
      ["backend :8080", BACKEND_BASE_URL],
      ["frontend :3000", FRONTEND_BASE_URL],
    ]) {
      const indexRes = await http.get(`${baseUrl}/api/swagger-ui/index.html`);
      assert.strictEqual(indexRes.status, 200, `${label} index.html failed`);
      const discoveredPaths = extractRelativeSwaggerAssets(indexRes.rawText);
      assert.ok(
        discoveredPaths.length >= 4,
        `${label} expected discovered asset links from index.html`,
      );

      for (const asset of expectedAssets) {
        const res = await http.getBuffer(`${baseUrl}${asset.path}`, {
          timeoutMs: 8000,
        });
        assert.strictEqual(
          res.status,
          200,
          `${label} ${asset.path} must return 200, got ${res.status}`,
        );
        const contentType = (
          res.headers.get("content-type") || ""
        ).toLowerCase();
        assert.ok(
          contentType.includes(asset.mimeFragment),
          `${label} ${asset.path} expected Content-Type containing "${asset.mimeFragment}", got "${contentType}"`,
        );
        assert.ok(
          res.rawBuffer.byteLength > 0,
          `${label} ${asset.path} must not be empty`,
        );
        assertNoBlockingCsp(res.headers, `${label} ${asset.path}`);
        assertNoSniffHeader(res.headers);

        if (asset.path.endsWith("swagger-initializer.js")) {
          assert.ok(
            res.rawText.includes("/api/api-docs/swagger-config"),
            `${label} swagger-initializer.js must reference /api/api-docs/swagger-config`,
          );
        }
      }

      for (const discoveredPath of discoveredPaths) {
        const res = await http.getBuffer(`${baseUrl}${discoveredPath}`, {
          timeoutMs: 8000,
        });
        assert.strictEqual(
          res.status,
          200,
          `${label} discovered asset ${discoveredPath} must return 200, got ${res.status}`,
        );
        assert.ok(
          res.rawBuffer.byteLength > 0,
          `${label} discovered asset ${discoveredPath} must not be empty`,
        );
      }

      const configRes = await http.get(
        `${baseUrl}/api/api-docs/swagger-config`,
      );
      assert.strictEqual(
        configRes.status,
        200,
        `${label} swagger-config must return 200, got ${configRes.status}`,
      );
      assert.strictEqual(
        configRes.body?.url,
        "/api/api-docs",
        `${label} swagger-config url must be /api/api-docs`,
      );
    }
  });

  it("TC-T1-DOCS-03: Should expose identical OpenAPI 3 contract with bearerAuth and all 179 paths / 209 operations across :8080 and :3000", async () => {
    assert.ok(backendOnline, "Backend service must be reachable");
    assert.ok(frontendOnline, "Frontend Nginx proxy must be reachable");

    const [backendApiRes, backendLegacyRes, frontendProxyRes] =
      await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/api-docs`, { timeoutMs: 8000 }),
        http.get(`${BACKEND_BASE_URL}/api-docs`, { timeoutMs: 8000 }),
        http.get(`${FRONTEND_BASE_URL}/api/api-docs`, { timeoutMs: 8000 }),
      ]);

    for (const [label, res] of [
      [":8080/api/api-docs", backendApiRes],
      [":8080/api-docs", backendLegacyRes],
      [":3000/api/api-docs", frontendProxyRes],
    ]) {
      assert.strictEqual(
        res.status,
        200,
        `${label} must return 200, got ${res.status}`,
      );
      assert.ok(
        (res.headers.get("content-type") || "")
          .toLowerCase()
          .includes("application/json"),
        `${label} must return JSON`,
      );
      assert.strictEqual(
        res.body?.servers?.[0]?.url,
        "/",
        `${label} servers[0].url must be '/'`,
      );
      const bearer = res.body?.components?.securitySchemes?.bearerAuth;
      assert.ok(bearer, `${label} must define bearerAuth`);
      assert.strictEqual(bearer.type, "http");
      assert.strictEqual(bearer.scheme, "bearer");
      assert.strictEqual(bearer.bearerFormat, "JWT");
    }

    assert.deepStrictEqual(
      backendApiRes.body.paths,
      backendLegacyRes.body.paths,
      "/api/api-docs and /api-docs paths must match",
    );
    assert.deepStrictEqual(
      backendApiRes.body.paths,
      frontendProxyRes.body.paths,
      ":8080 and :3000 OpenAPI paths must match",
    );

    const paths = backendApiRes.body.paths || {};
    const actualPathKeys = Object.keys(paths).sort();
    const expectedPathKeys = [...EXPECTED_OPERATIONS.keys()].sort();
    assert.deepStrictEqual(
      actualPathKeys,
      expectedPathKeys,
      `OpenAPI paths must match all ${EXPECTED_OPERATIONS.size} merged module endpoints`,
    );

    let totalOperations = 0;
    const rootSecurity = backendApiRes.body.security || [];
    const hasRootBearer = rootSecurity.some((item) =>
      Object.prototype.hasOwnProperty.call(item, "bearerAuth"),
    );

    for (const [pathKey, expectedMethods] of EXPECTED_OPERATIONS.entries()) {
      const pathItem = paths[pathKey] || {};
      const actualMethods = Object.keys(pathItem)
        .filter((m) => HTTP_METHODS.includes(m))
        .sort();
      assert.deepStrictEqual(
        actualMethods,
        [...expectedMethods].sort(),
        `Methods mismatch for ${pathKey}`,
      );
      totalOperations += actualMethods.length;

      for (const method of actualMethods) {
        const op = pathItem[method];
        const opKey = `${method} ${pathKey}`;
        if (!PUBLIC_OPERATIONS.has(opKey)) {
          if (!SERVICE_KEY_OPERATIONS.has(opKey)) {
            const opSecurity = op.security || [];
            const hasOpBearer =
              hasRootBearer ||
              opSecurity.some((item) =>
                Object.prototype.hasOwnProperty.call(item, "bearerAuth"),
              );
            assert.ok(
              hasOpBearer,
              `Protected operation ${opKey} must declare bearerAuth security`,
            );
          }
          assert.ok(
            op.responses?.["401"],
            `Protected operation ${opKey} must document 401 response`,
          );
          if (pathKey.startsWith("/api/v1/admin/ai-")) {
            assert.ok(
              op.responses?.["403"],
              `ADMIN operation ${opKey} must document 403 response`,
            );
          }
        }
      }
    }

    const expectedOperationCount = [...EXPECTED_OPERATIONS.values()].reduce(
      (total, methods) => total + methods.length,
      0,
    );
    assert.strictEqual(
      EXPECTED_OPERATIONS.size,
      179,
      `Expected 179 paths in EXPECTED_OPERATIONS, got ${EXPECTED_OPERATIONS.size}`,
    );
    assert.strictEqual(
      expectedOperationCount,
      209,
      `Expected 209 operations in EXPECTED_OPERATIONS, got ${expectedOperationCount}`,
    );
    assert.strictEqual(
      totalOperations,
      expectedOperationCount,
      `Expected ${expectedOperationCount} OpenAPI operations, got ${totalOperations}`,
    );

    const getCompanyByIdOp = paths["/api/v1/companies/{id}"]?.get;
    assert.ok(
      getCompanyByIdOp,
      "GET /api/v1/companies/{id} must exist in OpenAPI",
    );
    for (const statusCode of ["200", "400", "401", "403", "404"]) {
      assert.ok(
        getCompanyByIdOp.responses?.[statusCode],
        `GET /api/v1/companies/{id} must document ${statusCode}`,
      );
    }

    const healthOp = paths["/api/v1/health"]?.get;
    assert.ok(
      healthOp?.responses?.["200"] && healthOp?.responses?.["503"],
      "GET /api/v1/health must document 200 and 503",
    );

    const myInternshipsGet = paths["/api/v1/profiles/me/internships"]?.get;
    assert.ok(
      myInternshipsGet,
      "GET /api/v1/profiles/me/internships must exist in OpenAPI",
    );
    const myInternships200 =
      myInternshipsGet.responses?.["200"]?.content?.["application/json"] ??
      myInternshipsGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      myInternships200?.schema?.type,
      "array",
      "GET /api/v1/profiles/me/internships 200 must return an array",
    );
    assert.strictEqual(
      myInternships200?.schema?.items?.$ref,
      "#/components/schemas/InternshipResponse",
    );
    for (const statusCode of ["401", "403", "503"]) {
      const resp = myInternshipsGet.responses?.[statusCode];
      assert.ok(
        resp,
        `GET /api/v1/profiles/me/internships must document ${statusCode}`,
      );
      const errContent =
        resp.content?.["application/json"] ?? resp.content?.["*/*"];
      assert.strictEqual(
        errContent?.schema?.$ref,
        "#/components/schemas/ErrorResponse",
      );
    }

    const userInternshipsGet =
      paths["/api/v1/profiles/{userId}/internships"]?.get;
    assert.ok(
      userInternshipsGet,
      "GET /api/v1/profiles/{userId}/internships must exist in OpenAPI",
    );
    const userInternships200 =
      userInternshipsGet.responses?.["200"]?.content?.["application/json"] ??
      userInternshipsGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      userInternships200?.schema?.type,
      "array",
      "GET /api/v1/profiles/{userId}/internships 200 must return an array",
    );
    assert.strictEqual(
      userInternships200?.schema?.items?.$ref,
      "#/components/schemas/InternshipResponse",
    );
    for (const statusCode of ["400", "401", "403", "404"]) {
      const resp = userInternshipsGet.responses?.[statusCode];
      assert.ok(
        resp,
        `GET /api/v1/profiles/{userId}/internships must document ${statusCode}`,
      );
      const errContent =
        resp.content?.["application/json"] ?? resp.content?.["*/*"];
      assert.strictEqual(
        errContent?.schema?.$ref,
        "#/components/schemas/ErrorResponse",
      );
    }

    const assertErrorResponsesAnd403 = (
      operation,
      opLabel,
      expectedRole,
      errorCodes,
    ) => {
      assert.ok(operation, `${opLabel} must exist in OpenAPI`);
      for (const code of errorCodes) {
        const resp = operation.responses?.[code];
        assert.ok(resp, `${opLabel} must document ${code}`);
        const errContent =
          resp.content?.["application/json"] ?? resp.content?.["*/*"];
        assert.strictEqual(
          errContent?.schema?.$ref,
          "#/components/schemas/ErrorResponse",
          `${opLabel} ${code} must reference ErrorResponse`,
        );
      }
      const desc403 = operation.responses?.["403"]?.description || "";
      assert.ok(
        desc403.includes(expectedRole),
        `${opLabel} 403 description must mention ${expectedRole}`,
      );
      assert.ok(
        desc403.includes("MUST_CHANGE_PASSWORD"),
        `${opLabel} 403 description must mention MUST_CHANGE_PASSWORD`,
      );
    };

    const applyPost = paths["/api/v1/jobs/{id}/apply"]?.post;
    assertErrorResponsesAnd403(
      applyPost,
      "POST /api/v1/jobs/{id}/apply",
      "CANDIDATE",
      ["400", "401", "403", "404", "409", "503"],
    );
    assert.ok(
      applyPost.responses?.["201"],
      "POST /api/v1/jobs/{id}/apply must document 201",
    );
    const apply201Content =
      applyPost.responses["201"].content?.["application/json"] ??
      applyPost.responses["201"].content?.["*/*"];
    assert.strictEqual(
      apply201Content?.schema?.$ref,
      "#/components/schemas/ApplicationDetailResponse",
    );

    const myAppsGet = paths["/api/v1/me/applications"]?.get;
    assertErrorResponsesAnd403(
      myAppsGet,
      "GET /api/v1/me/applications",
      "CANDIDATE",
      ["400", "401", "403"],
    );
    assert.ok(
      myAppsGet.responses?.["200"],
      "GET /api/v1/me/applications must document 200",
    );

    const myAppDetailGet = paths["/api/v1/me/applications/{id}"]?.get;
    assertErrorResponsesAnd403(
      myAppDetailGet,
      "GET /api/v1/me/applications/{id}",
      "CANDIDATE",
      ["400", "401", "403", "404"],
    );
    const myAppDetail200 =
      myAppDetailGet.responses?.["200"]?.content?.["application/json"] ??
      myAppDetailGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      myAppDetail200?.schema?.$ref,
      "#/components/schemas/ApplicationDetailResponse",
    );

    const withdrawPost = paths["/api/v1/me/applications/{id}/withdraw"]?.post;
    assertErrorResponsesAnd403(
      withdrawPost,
      "POST /api/v1/me/applications/{id}/withdraw",
      "CANDIDATE",
      ["400", "401", "403", "404", "409"],
    );
    const withdraw200 =
      withdrawPost.responses?.["200"]?.content?.["application/json"] ??
      withdrawPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      withdraw200?.schema?.$ref,
      "#/components/schemas/ApplicationDetailResponse",
    );

    const mySnapshotGet =
      paths["/api/v1/me/applications/{id}/cv-snapshot"]?.get;
    assertErrorResponsesAnd403(
      mySnapshotGet,
      "GET /api/v1/me/applications/{id}/cv-snapshot",
      "CANDIDATE",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      mySnapshotGet.responses?.["200"]?.content?.["application/pdf"],
      "GET /api/v1/me/applications/{id}/cv-snapshot must document application/pdf",
    );

    const hrAppsGet = paths["/api/v1/hr/jobs/{jobId}/applications"]?.get;
    assertErrorResponsesAnd403(
      hrAppsGet,
      "GET /api/v1/hr/jobs/{jobId}/applications",
      "HR",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      hrAppsGet.responses?.["200"],
      "GET /api/v1/hr/jobs/{jobId}/applications must document 200",
    );

    const hrAppDetailGet =
      paths["/api/v1/hr/jobs/{jobId}/applications/{applicationId}"]?.get;
    assertErrorResponsesAnd403(
      hrAppDetailGet,
      "GET /api/v1/hr/jobs/{jobId}/applications/{applicationId}",
      "HR",
      ["400", "401", "403", "404"],
    );
    const hrAppDetail200 =
      hrAppDetailGet.responses?.["200"]?.content?.["application/json"] ??
      hrAppDetailGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      hrAppDetail200?.schema?.$ref,
      "#/components/schemas/ApplicationDetailResponse",
    );

    const hrSnapshotGet =
      paths["/api/v1/hr/jobs/{jobId}/applications/{applicationId}/cv-snapshot"]
        ?.get;
    assertErrorResponsesAnd403(
      hrSnapshotGet,
      "GET /api/v1/hr/jobs/{jobId}/applications/{applicationId}/cv-snapshot",
      "HR",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      hrSnapshotGet.responses?.["200"]?.content?.["application/pdf"],
      "GET /api/v1/hr/jobs/{jobId}/applications/{applicationId}/cv-snapshot must document application/pdf",
    );

    const schemas = backendApiRes.body?.components?.schemas || {};
    for (const schemaName of [
      "ApplicationDetailResponse",
      "ApplicationSummaryResponse",
      "HrApplicationSummaryResponse",
      "ApplicationStatusHistoryResponse",
      "ApplyJobRequest",
      "WithdrawApplicationRequest",
    ]) {
      assert.ok(
        schemas[schemaName],
        `OpenAPI components.schemas must include ${schemaName}`,
      );
    }
    assert.strictEqual(
      schemas.ApplicationDetailResponse?.properties?.cvSnapshotUrl?.example,
      "/api/v1/me/applications/1/cv-snapshot",
      "ApplicationDetailResponse.cvSnapshotUrl.example must match /api/v1/me/applications/1/cv-snapshot",
    );

    const hrJobsGet = paths["/api/v1/hr/jobs"]?.get;
    assertErrorResponsesAnd403(hrJobsGet, "GET /api/v1/hr/jobs", "HR", [
      "400",
      "401",
      "403",
      "404",
    ]);
    assert.ok(
      hrJobsGet.responses?.["200"],
      "GET /api/v1/hr/jobs must document 200",
    );
    assert.ok(
      (hrJobsGet.description || "").includes("DN-04"),
      "GET /api/v1/hr/jobs description must note DN-04 expansion",
    );

    const appDetailGet = paths["/api/v1/applications/{id}"]?.get;
    assertErrorResponsesAnd403(
      appDetailGet,
      "GET /api/v1/applications/{id}",
      "HR",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      (appDetailGet.responses?.["403"]?.description || "").includes("STAFF"),
      "GET /api/v1/applications/{id} 403 description must mention STAFF",
    );
    const appDetail200 =
      appDetailGet.responses?.["200"]?.content?.["application/json"] ??
      appDetailGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      appDetail200?.schema?.$ref,
      "#/components/schemas/ApplicationProcessDetailResponse",
    );

    const appSnapshotGet = paths["/api/v1/applications/{id}/cv-snapshot"]?.get;
    assertErrorResponsesAnd403(
      appSnapshotGet,
      "GET /api/v1/applications/{id}/cv-snapshot",
      "HR",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      (appSnapshotGet.responses?.["403"]?.description || "").includes("STAFF"),
      "GET /api/v1/applications/{id}/cv-snapshot 403 description must mention STAFF",
    );
    assert.ok(
      appSnapshotGet.responses?.["200"]?.content?.["application/pdf"],
      "GET /api/v1/applications/{id}/cv-snapshot must document application/pdf",
    );

    const transitionPost = paths["/api/v1/applications/{id}/transition"]?.post;
    assertErrorResponsesAnd403(
      transitionPost,
      "POST /api/v1/applications/{id}/transition",
      "HR",
      ["400", "401", "403", "404", "409"],
    );
    const transition200 =
      transitionPost.responses?.["200"]?.content?.["application/json"] ??
      transitionPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      transition200?.schema?.$ref,
      "#/components/schemas/ApplicationProcessDetailResponse",
    );

    const addRoundPost = paths["/api/v1/applications/{id}/rounds"]?.post;
    assertErrorResponsesAnd403(
      addRoundPost,
      "POST /api/v1/applications/{id}/rounds",
      "HR",
      ["400", "401", "403", "404", "409"],
    );
    const addRound201 =
      addRoundPost.responses?.["201"]?.content?.["application/json"] ??
      addRoundPost.responses?.["201"]?.content?.["*/*"];
    assert.strictEqual(
      addRound201?.schema?.$ref,
      "#/components/schemas/InterviewRoundResponse",
    );

    const updateRoundPut =
      paths["/api/v1/applications/{id}/rounds/{roundId}"]?.put;
    assertErrorResponsesAnd403(
      updateRoundPut,
      "PUT /api/v1/applications/{id}/rounds/{roundId}",
      "HR",
      ["400", "401", "403", "404", "409"],
    );
    const updateRound200 =
      updateRoundPut.responses?.["200"]?.content?.["application/json"] ??
      updateRoundPut.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      updateRound200?.schema?.$ref,
      "#/components/schemas/InterviewRoundResponse",
    );

    const staffAppsGet = paths["/api/v1/staff/applications"]?.get;
    assertErrorResponsesAnd403(
      staffAppsGet,
      "GET /api/v1/staff/applications",
      "STAFF",
      ["400", "401", "403"],
    );
    assert.ok(
      staffAppsGet.responses?.["200"],
      "GET /api/v1/staff/applications must document 200",
    );

    for (const ut02SchemaName of [
      "HrJobSummaryDto",
      "ApplicationProcessDetailResponse",
      "InterviewRoundResponse",
      "StaffApplicationSummaryResponse",
      "TransitionApplicationRequest",
      "CreateInterviewRoundRequest",
      "UpdateInterviewRoundRequest",
    ]) {
      assert.ok(
        schemas[ut02SchemaName],
        `OpenAPI components.schemas must include ${ut02SchemaName}`,
      );
    }
    assert.ok(
      schemas.HrJobSummaryDto?.properties?.expired,
      "OpenAPI HrJobSummaryDto schema must expose expired boolean",
    );
    assert.ok(
      Array.isArray(schemas.UpdateInterviewRoundRequest?.required) &&
        schemas.UpdateInterviewRoundRequest.required.includes("version"),
      "OpenAPI UpdateInterviewRoundRequest schema must require version",
    );

    // DG-04 Mentor Evaluation endpoints & real error codes (no phantom INVALID_CONTEXT / BATCH_ID_NOT_ALLOWED)
    const evalDetailGet = paths["/api/v1/evaluations/{id}"]?.get;
    assert.ok(
      evalDetailGet,
      "GET /api/v1/evaluations/{id} must exist in OpenAPI",
    );
    for (const statusCode of ["200", "401", "403", "404"]) {
      assert.ok(
        evalDetailGet.responses?.[statusCode],
        `GET /api/v1/evaluations/{id} must document ${statusCode}`,
      );
    }
    const evalDetail200 =
      evalDetailGet.responses?.["200"]?.content?.["application/json"] ??
      evalDetailGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      evalDetail200?.schema?.$ref,
      "#/components/schemas/EvaluationResponse",
    );

    const mentorTasksGet = paths["/api/v1/mentor/evaluation-tasks"]?.get;
    assertErrorResponsesAnd403(
      mentorTasksGet,
      "GET /api/v1/mentor/evaluation-tasks",
      "MENTOR",
      ["400", "401", "403"],
    );
    const mentorTasks200 =
      mentorTasksGet.responses?.["200"]?.content?.["application/json"] ??
      mentorTasksGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      mentorTasks200?.schema?.$ref,
      "#/components/schemas/MentorEvaluationTasksResponse",
    );

    const mentorSummaryGet =
      paths["/api/v1/mentor/evaluation-tasks/candidate-summary"]?.get;
    assertErrorResponsesAnd403(
      mentorSummaryGet,
      "GET /api/v1/mentor/evaluation-tasks/candidate-summary",
      "MENTOR",
      ["400", "401", "403", "404"],
    );
    const mentorSummary200 =
      mentorSummaryGet.responses?.["200"]?.content?.["application/json"] ??
      mentorSummaryGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      mentorSummary200?.schema?.$ref,
      "#/components/schemas/MentorCandidateSummaryResponse",
    );

    assert.ok(
      !backendApiRes.rawText.includes("INVALID_CONTEXT"),
      "OpenAPI spec must not document phantom INVALID_CONTEXT",
    );
    assert.ok(
      !backendApiRes.rawText.includes("BATCH_ID_NOT_ALLOWED"),
      "OpenAPI spec must not document phantom BATCH_ID_NOT_ALLOWED",
    );

    const staffSyncPost = paths["/api/v1/staff/sync/{userId}"]?.post;
    assertErrorResponsesAnd403(
      staffSyncPost,
      "POST /api/v1/staff/sync/{userId}",
      "STAFF",
      ["400", "401", "403", "404", "503"],
    );
    const staffSync200 =
      staffSyncPost.responses?.["200"]?.content?.["application/json"] ??
      staffSyncPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      staffSync200?.schema?.$ref,
      "#/components/schemas/SyncRunResponse",
    );

    const staffSyncRunsGet = paths["/api/v1/staff/sync-runs"]?.get;
    assertErrorResponsesAnd403(
      staffSyncRunsGet,
      "GET /api/v1/staff/sync-runs",
      "STAFF",
      ["400", "401", "403"],
    );
    assert.ok(
      staffSyncRunsGet.responses?.["200"],
      "GET /api/v1/staff/sync-runs must document 200",
    );

    const staffOverridePut =
      paths["/api/v1/staff/external-records/{id}/override"]?.put;
    assertErrorResponsesAnd403(
      staffOverridePut,
      "PUT /api/v1/staff/external-records/{id}/override",
      "STAFF",
      ["400", "401", "403", "404"],
    );
    const staffOverride200 =
      staffOverridePut.responses?.["200"]?.content?.["application/json"] ??
      staffOverridePut.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      staffOverride200?.schema?.$ref,
      "#/components/schemas/ExternalRecordResponse",
    );

    const staffExternalRecordsGet =
      paths["/api/v1/staff/external-records"]?.get;
    assertErrorResponsesAnd403(
      staffExternalRecordsGet,
      "GET /api/v1/staff/external-records",
      "STAFF",
      ["400", "401", "403"],
    );
    assert.ok(
      staffExternalRecordsGet.responses?.["200"],
      "GET /api/v1/staff/external-records must document 200",
    );

    const staffSyncCandidatesGet = paths["/api/v1/staff/sync/candidates"]?.get;
    assertErrorResponsesAnd403(
      staffSyncCandidatesGet,
      "GET /api/v1/staff/sync/candidates",
      "STAFF",
      ["400", "401", "403"],
    );
    assert.ok(
      staffSyncCandidatesGet.responses?.["200"],
      "GET /api/v1/staff/sync/candidates must document 200",
    );

    for (const nt05SchemaName of [
      "SyncRunResponse",
      "SyncCounts",
      "SourceSyncCounts",
      "ExternalRecordResponse",
      "ManualOverrideDto",
      "ManualOverrideRequest",
      "CandidateSyncSummaryDto",
    ]) {
      assert.ok(
        schemas[nt05SchemaName],
        `OpenAPI components.schemas must include ${nt05SchemaName}`,
      );
    }

    // Spot-check HS-05 Profile Visibility & Staff Review endpoints & schemas
    const visibilityGet = paths["/api/v1/profiles/me/visibility"]?.get;
    assertErrorResponsesAnd403(
      visibilityGet,
      "GET /api/v1/profiles/me/visibility",
      "CANDIDATE",
      ["401", "403"],
    );
    const visibility200 =
      visibilityGet.responses?.["200"]?.content?.["application/json"] ??
      visibilityGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      visibility200?.schema?.$ref,
      "#/components/schemas/ProfileVisibilityResponse",
    );

    const publishPost = paths["/api/v1/profiles/me/publish"]?.post;
    assertErrorResponsesAnd403(
      publishPost,
      "POST /api/v1/profiles/me/publish",
      "CANDIDATE",
      ["400", "401", "403", "409"],
    );
    const publish200 =
      publishPost.responses?.["200"]?.content?.["application/json"] ??
      publishPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      publish200?.schema?.$ref,
      "#/components/schemas/ProfileVisibilityResponse",
    );

    const profileWithdrawPost = paths["/api/v1/profiles/me/withdraw"]?.post;
    assertErrorResponsesAnd403(
      profileWithdrawPost,
      "POST /api/v1/profiles/me/withdraw",
      "CANDIDATE",
      ["401", "403", "409"],
    );
    const profileWithdraw200 =
      profileWithdrawPost.responses?.["200"]?.content?.["application/json"] ??
      profileWithdrawPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      profileWithdraw200?.schema?.$ref,
      "#/components/schemas/ProfileVisibilityResponse",
    );

    const reviewHistoryGet = paths["/api/v1/profiles/me/review-history"]?.get;
    assertErrorResponsesAnd403(
      reviewHistoryGet,
      "GET /api/v1/profiles/me/review-history",
      "CANDIDATE",
      ["400", "401", "403"],
    );
    assert.ok(
      reviewHistoryGet.responses?.["200"],
      "GET /api/v1/profiles/me/review-history must document 200",
    );

    const staffReviewsGet = paths["/api/v1/staff/profile-reviews"]?.get;
    assertErrorResponsesAnd403(
      staffReviewsGet,
      "GET /api/v1/staff/profile-reviews",
      "STAFF",
      ["400", "401", "403"],
    );
    assert.ok(
      staffReviewsGet.responses?.["200"],
      "GET /api/v1/staff/profile-reviews must document 200",
    );

    const staffApprovePost =
      paths["/api/v1/staff/profiles/{userId}/approve"]?.post;
    assertErrorResponsesAnd403(
      staffApprovePost,
      "POST /api/v1/staff/profiles/{userId}/approve",
      "STAFF",
      ["400", "401", "403", "404", "409"],
    );
    const staffApprove200 =
      staffApprovePost.responses?.["200"]?.content?.["application/json"] ??
      staffApprovePost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      staffApprove200?.schema?.$ref,
      "#/components/schemas/ProfileVisibilityResponse",
    );

    const staffRejectPost =
      paths["/api/v1/staff/profiles/{userId}/reject"]?.post;
    assertErrorResponsesAnd403(
      staffRejectPost,
      "POST /api/v1/staff/profiles/{userId}/reject",
      "STAFF",
      ["400", "401", "403", "404", "409"],
    );
    const staffReject200 =
      staffRejectPost.responses?.["200"]?.content?.["application/json"] ??
      staffRejectPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      staffReject200?.schema?.$ref,
      "#/components/schemas/ProfileVisibilityResponse",
    );

    for (const hs05SchemaName of [
      "ProfileVisibilityResponse",
      "ProfileReviewResponse",
      "PendingProfileReviewResponse",
      "PublishProfileRequest",
      "RejectProfileRequest",
    ]) {
      assert.ok(
        schemas[hs05SchemaName],
        `OpenAPI components.schemas must include ${hs05SchemaName}`,
      );
    }

    // Spot-check HS-06 Staff Profile Review endpoints & UT-03 masked schemas
    const reviewParamNames = (staffReviewsGet.parameters || []).map((p) => p.name);
    for (const expectedParam of ["q", "classCode", "courseName"]) {
      assert.ok(
        reviewParamNames.includes(expectedParam),
        `GET /api/v1/staff/profile-reviews must document ${expectedParam} parameter`,
      );
    }

    const staffPreviewGet =
      paths["/api/v1/staff/profiles/{userId}/preview"]?.get;
    assertErrorResponsesAnd403(
      staffPreviewGet,
      "GET /api/v1/staff/profiles/{userId}/preview",
      "STAFF",
      ["400", "401", "403", "404"],
    );
    const staffPreview200 =
      staffPreviewGet.responses?.["200"]?.content?.["application/json"] ??
      staffPreviewGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      staffPreview200?.schema?.$ref,
      "#/components/schemas/StaffProfilePreviewResponse",
    );

    const staffSelfDeclaredPut =
      paths["/api/v1/staff/profiles/{userId}/self-declared"]?.put;
    assertErrorResponsesAnd403(
      staffSelfDeclaredPut,
      "PUT /api/v1/staff/profiles/{userId}/self-declared",
      "STAFF",
      ["400", "401", "403", "404", "409"],
    );
    const staffSelfDeclared200 =
      staffSelfDeclaredPut.responses?.["200"]?.content?.["application/json"] ??
      staffSelfDeclaredPut.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      staffSelfDeclared200?.schema?.$ref,
      "#/components/schemas/StaffProfilePreviewResponse",
    );

    for (const hs06SchemaName of [
      "StaffProfilePreviewResponse",
      "StaffSelfDeclaredEditRequest",
      "ProfileEditResponse",
    ]) {
      assert.ok(
        schemas[hs06SchemaName],
        `OpenAPI components.schemas must include ${hs06SchemaName}`,
      );
    }
    const previewProps = schemas.StaffProfilePreviewResponse?.properties || {};
    const queueProps = schemas.PendingProfileReviewResponse?.properties || {};
    for (const forbiddenContactField of ["email", "phone", "address"]) {
      assert.strictEqual(
        previewProps[forbiddenContactField],
        undefined,
        `StaffProfilePreviewResponse must mask/omit ${forbiddenContactField}`,
      );
      assert.strictEqual(
        queueProps[forbiddenContactField],
        undefined,
        `PendingProfileReviewResponse must mask/omit ${forbiddenContactField}`,
      );
    }

    // Spot-check HS-04 Candidate CV Builder endpoints & schemas
    const cvsGet = paths["/api/v1/cvs"]?.get;
    assertErrorResponsesAnd403(cvsGet, "GET /api/v1/cvs", "CANDIDATE", [
      "401",
      "403",
    ]);
    assert.ok(cvsGet.responses?.["200"], "GET /api/v1/cvs must document 200");

    const cvsPost = paths["/api/v1/cvs"]?.post;
    assertErrorResponsesAnd403(cvsPost, "POST /api/v1/cvs", "CANDIDATE", [
      "400",
      "401",
      "403",
      "409",
    ]);
    assert.ok(
      cvsPost.responses?.["201"],
      "POST /api/v1/cvs must document 201",
    );

    const cvGet = paths["/api/v1/cvs/{id}"]?.get;
    assertErrorResponsesAnd403(cvGet, "GET /api/v1/cvs/{id}", "CANDIDATE", [
      "401",
      "403",
      "404",
    ]);
    assert.ok(
      cvGet.responses?.["200"],
      "GET /api/v1/cvs/{id} must document 200",
    );

    const cvPut = paths["/api/v1/cvs/{id}"]?.put;
    assertErrorResponsesAnd403(cvPut, "PUT /api/v1/cvs/{id}", "CANDIDATE", [
      "400",
      "401",
      "403",
      "404",
    ]);
    assert.ok(
      cvPut.responses?.["200"],
      "PUT /api/v1/cvs/{id} must document 200",
    );

    const cvDelete = paths["/api/v1/cvs/{id}"]?.delete;
    assertErrorResponsesAnd403(
      cvDelete,
      "DELETE /api/v1/cvs/{id}",
      "CANDIDATE",
      ["401", "403", "404"],
    );
    assert.ok(
      cvDelete.responses?.["204"],
      "DELETE /api/v1/cvs/{id} must document 204",
    );

    const cvSectionsPut = paths["/api/v1/cvs/{id}/sections"]?.put;
    assertErrorResponsesAnd403(
      cvSectionsPut,
      "PUT /api/v1/cvs/{id}/sections",
      "CANDIDATE",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      cvSectionsPut.responses?.["200"],
      "PUT /api/v1/cvs/{id}/sections must document 200",
    );

    const cvPreviewGet = paths["/api/v1/cvs/{id}/preview"]?.get;
    assertErrorResponsesAnd403(
      cvPreviewGet,
      "GET /api/v1/cvs/{id}/preview",
      "CANDIDATE",
      ["401", "403", "404"],
    );
    assert.ok(
      cvPreviewGet.responses?.["200"],
      "GET /api/v1/cvs/{id}/preview must document 200",
    );

    const cvCatalogGet = paths["/api/v1/cvs/{id}/catalog"]?.get;
    assertErrorResponsesAnd403(
      cvCatalogGet,
      "GET /api/v1/cvs/{id}/catalog",
      "CANDIDATE",
      ["401", "403", "404"],
    );
    assert.ok(
      cvCatalogGet.responses?.["200"],
      "GET /api/v1/cvs/{id}/catalog must document 200",
    );

    const cvPdfGet = paths["/api/v1/cvs/{id}/pdf"]?.get;
    assertErrorResponsesAnd403(cvPdfGet, "GET /api/v1/cvs/{id}/pdf", "CANDIDATE", [
      "401",
      "403",
      "404",
    ]);
    assert.ok(
      cvPdfGet.responses?.["200"]?.content?.["application/pdf"],
      "GET /api/v1/cvs/{id}/pdf must document application/pdf",
    );

    for (const hs04SchemaName of [
      "CvResponse",
      "CvContentResponse",
      "CreateCvRequest",
      "UpdateCvRequest",
      "UpdateCvSectionsRequest",
    ]) {
      assert.ok(
        schemas[hs04SchemaName],
        `OpenAPI components.schemas must include ${hs04SchemaName}`,
      );
    }

    // Spot-check AI-02 AI CV Drafts endpoints & schemas
    const aiWritePost = paths["/api/v1/cvs/{id}/ai-write"]?.post;
    assertErrorResponsesAnd403(
      aiWritePost,
      "POST /api/v1/cvs/{id}/ai-write",
      "CANDIDATE",
      ["400", "401", "403", "404", "409", "429"],
    );
    const aiWrite201 =
      aiWritePost.responses?.["201"]?.content?.["application/json"] ??
      aiWritePost.responses?.["201"]?.content?.["*/*"];
    assert.strictEqual(
      aiWrite201?.schema?.$ref,
      "#/components/schemas/AiDraftResponse",
    );

    const aiDraftsGet = paths["/api/v1/cvs/{id}/ai-drafts"]?.get;
    assertErrorResponsesAnd403(
      aiDraftsGet,
      "GET /api/v1/cvs/{id}/ai-drafts",
      "CANDIDATE",
      ["400", "401", "403", "404"],
    );
    const aiDrafts200 =
      aiDraftsGet.responses?.["200"]?.content?.["application/json"] ??
      aiDraftsGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      aiDrafts200?.schema?.$ref,
      "#/components/schemas/PageResponseAiDraftResponse",
    );

    const aiAcceptPost = paths["/api/v1/ai-drafts/{id}/accept"]?.post;
    assertErrorResponsesAnd403(
      aiAcceptPost,
      "POST /api/v1/ai-drafts/{id}/accept",
      "CANDIDATE",
      ["401", "403", "404", "409"],
    );
    const aiAccept200 =
      aiAcceptPost.responses?.["200"]?.content?.["application/json"] ??
      aiAcceptPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      aiAccept200?.schema?.$ref,
      "#/components/schemas/AiDraftResponse",
    );

    const aiDiscardPost = paths["/api/v1/ai-drafts/{id}/discard"]?.post;
    assertErrorResponsesAnd403(
      aiDiscardPost,
      "POST /api/v1/ai-drafts/{id}/discard",
      "CANDIDATE",
      ["401", "403", "404", "409"],
    );
    const aiDiscard200 =
      aiDiscardPost.responses?.["200"]?.content?.["application/json"] ??
      aiDiscardPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      aiDiscard200?.schema?.$ref,
      "#/components/schemas/AiDraftResponse",
    );

    for (const ai02SchemaName of [
      "AiDraftResponse",
      "AiDraftWarning",
      "CreateAiDraftRequest",
      "PageResponseAiDraftResponse",
    ]) {
      assert.ok(
        schemas[ai02SchemaName],
        `OpenAPI components.schemas must include ${ai02SchemaName}`,
      );
    }

    // Spot-check AI-04 AI Career Assistant endpoints & schemas
    const conversationsGet = paths["/api/v1/me/conversations"]?.get;
    assertErrorResponsesAnd403(
      conversationsGet,
      "GET /api/v1/me/conversations",
      "CANDIDATE",
      ["401", "403"],
    );
    assert.ok(
      conversationsGet.responses?.["200"],
      "GET /api/v1/me/conversations must document 200",
    );

    const conversationsPost = paths["/api/v1/me/conversations"]?.post;
    assertErrorResponsesAnd403(
      conversationsPost,
      "POST /api/v1/me/conversations",
      "CANDIDATE",
      ["400", "401", "403", "404", "409", "429"],
    );
    assert.ok(
      conversationsPost.responses?.["201"],
      "POST /api/v1/me/conversations must document 201",
    );

    const chatMessagesGet = paths["/api/v1/me/conversations/{id}/messages"]?.get;
    assertErrorResponsesAnd403(
      chatMessagesGet,
      "GET /api/v1/me/conversations/{id}/messages",
      "CANDIDATE",
      ["401", "403", "404"],
    );
    assert.ok(
      chatMessagesGet.responses?.["200"],
      "GET /api/v1/me/conversations/{id}/messages must document 200",
    );

    const chatMessagesPost = paths["/api/v1/me/conversations/{id}/messages"]?.post;
    assertErrorResponsesAnd403(
      chatMessagesPost,
      "POST /api/v1/me/conversations/{id}/messages",
      "CANDIDATE",
      ["400", "401", "403", "404", "409", "429"],
    );
    assert.ok(
      chatMessagesPost.responses?.["200"],
      "POST /api/v1/me/conversations/{id}/messages must document 200",
    );

    const chatStreamPost = paths["/api/v1/me/conversations/{id}/messages/stream"]?.post;
    assertErrorResponsesAnd403(
      chatStreamPost,
      "POST /api/v1/me/conversations/{id}/messages/stream",
      "CANDIDATE",
      ["400", "401", "403", "404", "409", "429"],
    );
    assert.ok(
      chatStreamPost.responses?.["200"],
      "POST /api/v1/me/conversations/{id}/messages/stream must document 200",
    );

    for (const ai04SchemaName of [
      "AiQuotaStatusDto",
      "ChatConversationListResponse",
      "ChatConversationResponse",
      "ChatConversationMessagesResponse",
      "SendChatMessageResponse",
    ]) {
      assert.ok(
        schemas[ai04SchemaName],
        `OpenAPI components.schemas must include ${ai04SchemaName}`,
      );
    }

    // Spot-check DT-02 Learning Course Suggestions & Enrollment endpoints & schemas
    const courseSuggestionsGet = paths["/api/v1/me/course-suggestions"]?.get;
    assertErrorResponsesAnd403(
      courseSuggestionsGet,
      "GET /api/v1/me/course-suggestions",
      "CANDIDATE",
      ["401", "403"],
    );
    const courseSuggestions200 =
      courseSuggestionsGet.responses?.["200"]?.content?.["application/json"] ??
      courseSuggestionsGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      courseSuggestions200?.schema?.$ref,
      "#/components/schemas/CourseSuggestionsResponse",
    );

    const enrollmentsGet = paths["/api/v1/me/enrollments"]?.get;
    assertErrorResponsesAnd403(
      enrollmentsGet,
      "GET /api/v1/me/enrollments",
      "CANDIDATE",
      ["401", "403"],
    );
    const enrollments200 =
      enrollmentsGet.responses?.["200"]?.content?.["application/json"] ??
      enrollmentsGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      enrollments200?.schema?.type,
      "array",
      "GET /api/v1/me/enrollments 200 must return an array",
    );
    assert.strictEqual(
      enrollments200?.schema?.items?.$ref,
      "#/components/schemas/EnrollmentDto",
    );

    const enrollmentsPost = paths["/api/v1/me/enrollments"]?.post;
    assertErrorResponsesAnd403(
      enrollmentsPost,
      "POST /api/v1/me/enrollments",
      "CANDIDATE",
      ["400", "401", "403", "409", "503"],
    );
    const enrollments201 =
      enrollmentsPost.responses?.["201"]?.content?.["application/json"] ??
      enrollmentsPost.responses?.["201"]?.content?.["*/*"];
    assert.strictEqual(
      enrollments201?.schema?.$ref,
      "#/components/schemas/EnrollmentDto",
    );

    const enrollmentsRefreshPost =
      paths["/api/v1/me/enrollments/refresh"]?.post;
    assertErrorResponsesAnd403(
      enrollmentsRefreshPost,
      "POST /api/v1/me/enrollments/refresh",
      "CANDIDATE",
      ["401", "403", "503"],
    );
    const enrollmentsRefresh200 =
      enrollmentsRefreshPost.responses?.["200"]?.content?.["application/json"] ??
      enrollmentsRefreshPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      enrollmentsRefresh200?.schema?.$ref,
      "#/components/schemas/EnrollmentRefreshResponse",
    );

    for (const dt02SchemaName of [
      "CourseSuggestionsResponse",
      "SkillCourseSuggestionDto",
      "SuggestedCourseDto",
      "EnrollCourseRequest",
      "EnrollmentDto",
      "EnrollmentRefreshResponse",
      "SkillScoreDeltaDto",
    ]) {
      assert.ok(
        schemas[dt02SchemaName],
        `OpenAPI components.schemas must include ${dt02SchemaName}`,
      );
    }

    // Spot-check DT-03 Supplementary Learning Path endpoints & schemas
    const learningPathGet = paths["/api/v1/me/learning-path"]?.get;
    assertErrorResponsesAnd403(
      learningPathGet,
      "GET /api/v1/me/learning-path",
      "CANDIDATE",
      ["401", "403", "404"],
    );
    const learningPathGet200 =
      learningPathGet.responses?.["200"]?.content?.["application/json"] ??
      learningPathGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      learningPathGet200?.schema?.$ref,
      "#/components/schemas/LearningPathResponse",
    );

    const learningPathPost = paths["/api/v1/me/learning-path"]?.post;
    assertErrorResponsesAnd403(
      learningPathPost,
      "POST /api/v1/me/learning-path",
      "CANDIDATE",
      ["401", "403", "404"],
    );
    const learningPathPost201 =
      learningPathPost.responses?.["201"]?.content?.["application/json"] ??
      learningPathPost.responses?.["201"]?.content?.["*/*"];
    assert.strictEqual(
      learningPathPost201?.schema?.$ref,
      "#/components/schemas/LearningPathResponse",
    );

    for (const dt03SchemaName of [
      "LearningPathResponse",
      "LearningPathStepDto",
      "LearningPathRadarSkillDto",
      "LearningPathHistoryDto",
    ]) {
      assert.ok(
        schemas[dt03SchemaName],
        `OpenAPI components.schemas must include ${dt03SchemaName}`,
      );
    }

    // Spot-check DG-03 Composite Competency, Badges & Admin Score Adjustment endpoints & schemas
    const myCompetencyGet = paths["/api/v1/profiles/me/competency"]?.get;
    assertErrorResponsesAnd403(
      myCompetencyGet,
      "GET /api/v1/profiles/me/competency",
      "CANDIDATE",
      ["401", "403"],
    );
    const myCompetency200 =
      myCompetencyGet.responses?.["200"]?.content?.["application/json"] ??
      myCompetencyGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      myCompetency200?.schema?.$ref,
      "#/components/schemas/OverallCompetencyDto",
    );

    const userCompetencyGet = paths["/api/v1/profiles/{userId}/competency"]?.get;
    assertErrorResponsesAnd403(
      userCompetencyGet,
      "GET /api/v1/profiles/{userId}/competency",
      "CANDIDATE",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      (userCompetencyGet.responses?.["403"]?.description || "").includes("HR"),
      "GET /api/v1/profiles/{userId}/competency 403 description must mention HR",
    );
    const userCompetency200 =
      userCompetencyGet.responses?.["200"]?.content?.["application/json"] ??
      userCompetencyGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      userCompetency200?.schema?.$ref,
      "#/components/schemas/OverallCompetencyDto",
    );

    const userBadgesGet = paths["/api/v1/profiles/{userId}/badges"]?.get;
    assertErrorResponsesAnd403(
      userBadgesGet,
      "GET /api/v1/profiles/{userId}/badges",
      "CANDIDATE",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      (userBadgesGet.responses?.["403"]?.description || "").includes("HR"),
      "GET /api/v1/profiles/{userId}/badges 403 description must mention HR",
    );
    const userBadges200 =
      userBadgesGet.responses?.["200"]?.content?.["application/json"] ??
      userBadgesGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      userBadges200?.schema?.type,
      "array",
      "GET /api/v1/profiles/{userId}/badges 200 must return an array",
    );
    assert.strictEqual(
      userBadges200?.schema?.items?.$ref,
      "#/components/schemas/BadgeResponse",
    );

    const adminScorePut =
      paths["/api/v1/admin/users/{id}/skills/{skillId}/score"]?.put;
    assertErrorResponsesAnd403(
      adminScorePut,
      "PUT /api/v1/admin/users/{id}/skills/{skillId}/score",
      "ADMIN",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      adminScorePut.responses?.["204"],
      "PUT /api/v1/admin/users/{id}/skills/{skillId}/score must document 204",
    );

    const adminScoreDelete =
      paths["/api/v1/admin/users/{id}/skills/{skillId}/score"]?.delete;
    assertErrorResponsesAnd403(
      adminScoreDelete,
      "DELETE /api/v1/admin/users/{id}/skills/{skillId}/score",
      "ADMIN",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      adminScoreDelete.responses?.["204"],
      "DELETE /api/v1/admin/users/{id}/skills/{skillId}/score must document 204",
    );

    for (const dg03SchemaName of [
      "OverallCompetencyDto",
      "BadgeResponse",
      "BadgeRuleDto",
      "ScoreAdjustmentRequest",
      "SkillSourceContributionDto",
    ]) {
      assert.ok(
        schemas[dg03SchemaName],
        `OpenAPI components.schemas must include ${dg03SchemaName}`,
      );
    }

    // Spot-check UT-07 Offer & Onboarding endpoints & schemas
    const offerPost = paths["/api/v1/applications/{id}/offer"]?.post;
    assertErrorResponsesAnd403(
      offerPost,
      "POST /api/v1/applications/{id}/offer",
      "HR",
      ["400", "401", "403", "404", "409"],
    );
    const offerPost201 =
      offerPost.responses?.["201"]?.content?.["application/json"] ??
      offerPost.responses?.["201"]?.content?.["*/*"];
    assert.strictEqual(
      offerPost201?.schema?.$ref,
      "#/components/schemas/OfferResponse",
    );

    const confirmOnboardPost =
      paths["/api/v1/applications/{id}/offer/confirm-onboard"]?.post;
    assertErrorResponsesAnd403(
      confirmOnboardPost,
      "POST /api/v1/applications/{id}/offer/confirm-onboard",
      "HR",
      ["400", "401", "403", "404", "409"],
    );
    const confirmOnboard200 =
      confirmOnboardPost.responses?.["200"]?.content?.["application/json"] ??
      confirmOnboardPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      confirmOnboard200?.schema?.$ref,
      "#/components/schemas/OfferResponse",
    );

    const myOffersGet = paths["/api/v1/me/offers"]?.get;
    assertErrorResponsesAnd403(myOffersGet, "GET /api/v1/me/offers", "CANDIDATE", [
      "401",
      "403",
    ]);
    assert.ok(
      myOffersGet.responses?.["200"],
      "GET /api/v1/me/offers must document 200",
    );

    const myOfferDetailGet = paths["/api/v1/me/offers/{id}"]?.get;
    assertErrorResponsesAnd403(
      myOfferDetailGet,
      "GET /api/v1/me/offers/{id}",
      "CANDIDATE",
      ["400", "401", "403", "404"],
    );
    const myOfferDetail200 =
      myOfferDetailGet.responses?.["200"]?.content?.["application/json"] ??
      myOfferDetailGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      myOfferDetail200?.schema?.$ref,
      "#/components/schemas/OfferResponse",
    );

    const acceptOfferPost = paths["/api/v1/me/offers/{id}/accept"]?.post;
    assertErrorResponsesAnd403(
      acceptOfferPost,
      "POST /api/v1/me/offers/{id}/accept",
      "CANDIDATE",
      ["400", "401", "403", "404", "409"],
    );
    const acceptOffer200 =
      acceptOfferPost.responses?.["200"]?.content?.["application/json"] ??
      acceptOfferPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      acceptOffer200?.schema?.$ref,
      "#/components/schemas/OfferResponse",
    );

    const declineOfferPost = paths["/api/v1/me/offers/{id}/decline"]?.post;
    assertErrorResponsesAnd403(
      declineOfferPost,
      "POST /api/v1/me/offers/{id}/decline",
      "CANDIDATE",
      ["400", "401", "403", "404", "409"],
    );
    const declineOffer200 =
      declineOfferPost.responses?.["200"]?.content?.["application/json"] ??
      declineOfferPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      declineOffer200?.schema?.$ref,
      "#/components/schemas/OfferResponse",
    );

    const employmentRecordsGet = paths["/api/v1/me/employment-records"]?.get;
    assertErrorResponsesAnd403(
      employmentRecordsGet,
      "GET /api/v1/me/employment-records",
      "CANDIDATE",
      ["401", "403"],
    );
    assert.ok(
      employmentRecordsGet.responses?.["200"],
      "GET /api/v1/me/employment-records must document 200",
    );

    for (const ut07SchemaName of [
      "OfferResponse",
      "EmploymentRecordResponse",
      "CreateOfferRequest",
      "DeclineOfferRequest",
    ]) {
      assert.ok(
        schemas[ut07SchemaName],
        `OpenAPI components.schemas must include ${ut07SchemaName}`,
      );
    }
    assert.ok(
      schemas.ApplicationProcessDetailResponse?.properties?.offer,
      "OpenAPI ApplicationProcessDetailResponse schema must expose offer",
    );

    // Spot-check UT-06 Interview Scheduling endpoints & schemas
    const proposeSlotsPost = paths["/api/v1/rounds/{roundId}/slots"]?.post;
    assertErrorResponsesAnd403(
      proposeSlotsPost,
      "POST /api/v1/rounds/{roundId}/slots",
      "HR",
      ["400", "401", "403", "404", "409"],
    );
    const proposeSlots201 =
      proposeSlotsPost.responses?.["201"]?.content?.["application/json"] ??
      proposeSlotsPost.responses?.["201"]?.content?.["*/*"];
    assert.strictEqual(proposeSlots201?.schema?.type, "array");
    assert.strictEqual(
      proposeSlots201?.schema?.items?.$ref,
      "#/components/schemas/InterviewSlotResponse",
    );

    const rescheduleRoundPost =
      paths["/api/v1/rounds/{roundId}/reschedule"]?.post;
    assertErrorResponsesAnd403(
      rescheduleRoundPost,
      "POST /api/v1/rounds/{roundId}/reschedule",
      "HR",
      ["400", "401", "403", "404", "409"],
    );
    const rescheduleRound201 =
      rescheduleRoundPost.responses?.["201"]?.content?.["application/json"] ??
      rescheduleRoundPost.responses?.["201"]?.content?.["*/*"];
    assert.strictEqual(rescheduleRound201?.schema?.type, "array");
    assert.strictEqual(
      rescheduleRound201?.schema?.items?.$ref,
      "#/components/schemas/InterviewSlotResponse",
    );

    const hrCalendarGet = paths["/api/v1/companies/me/interviews"]?.get;
    assertErrorResponsesAnd403(
      hrCalendarGet,
      "GET /api/v1/companies/me/interviews",
      "HR",
      ["400", "401", "403"],
    );
    const hrCalendar200 =
      hrCalendarGet.responses?.["200"]?.content?.["application/json"] ??
      hrCalendarGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(hrCalendar200?.schema?.type, "array");
    assert.strictEqual(
      hrCalendar200?.schema?.items?.$ref,
      "#/components/schemas/HrInterviewCalendarItemResponse",
    );

    const myInterviewsGet = paths["/api/v1/me/interviews"]?.get;
    assertErrorResponsesAnd403(
      myInterviewsGet,
      "GET /api/v1/me/interviews",
      "CANDIDATE",
      ["401", "403"],
    );
    const myInterviews200 =
      myInterviewsGet.responses?.["200"]?.content?.["application/json"] ??
      myInterviewsGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(myInterviews200?.schema?.type, "array");
    assert.strictEqual(
      myInterviews200?.schema?.items?.$ref,
      "#/components/schemas/CandidateInterviewInvitationResponse",
    );

    const pickSlotPost = paths["/api/v1/me/interviews/{roundId}/pick"]?.post;
    assertErrorResponsesAnd403(
      pickSlotPost,
      "POST /api/v1/me/interviews/{roundId}/pick",
      "CANDIDATE",
      ["400", "401", "403", "404", "409", "503"],
    );
    const pickSlot200 =
      pickSlotPost.responses?.["200"]?.content?.["application/json"] ??
      pickSlotPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      pickSlot200?.schema?.$ref,
      "#/components/schemas/InterviewScheduleResponse",
    );

    for (const ut06SchemaName of [
      "InterviewSlotResponse",
      "InterviewScheduleResponse",
      "CandidateInterviewInvitationResponse",
      "HrInterviewCalendarItemResponse",
      "ProposeInterviewSlotsRequest",
      "PickInterviewSlotRequest",
    ]) {
      assert.ok(
        schemas[ut06SchemaName],
        `OpenAPI components.schemas must include ${ut06SchemaName}`,
      );
    }
    for (const roundField of ["slots", "activeSchedule", "schedules"]) {
      assert.ok(
        schemas.InterviewRoundResponse?.properties?.[roundField],
        `OpenAPI InterviewRoundResponse schema must expose ${roundField}`,
      );
    }

    // Spot-check UT-04 Kanban Board & Staff Selector endpoints & schemas
    const jobBoardGet = paths["/api/v1/jobs/{id}/board"]?.get;
    assertErrorResponsesAnd403(
      jobBoardGet,
      "GET /api/v1/jobs/{id}/board",
      "HR",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      (jobBoardGet.responses?.["403"]?.description || "").includes("STAFF"),
      "GET /api/v1/jobs/{id}/board 403 description must mention STAFF",
    );
    const jobBoard200 =
      jobBoardGet.responses?.["200"]?.content?.["application/json"] ??
      jobBoardGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      jobBoard200?.schema?.$ref,
      "#/components/schemas/JobBoardResponse",
    );

    const staffCompaniesGet = paths["/api/v1/staff/companies"]?.get;
    assertErrorResponsesAnd403(
      staffCompaniesGet,
      "GET /api/v1/staff/companies",
      "STAFF",
      ["400", "401", "403"],
    );
    assert.ok(
      staffCompaniesGet.responses?.["200"],
      "GET /api/v1/staff/companies must document 200",
    );

    const staffCompanyJobsGet =
      paths["/api/v1/staff/companies/{id}/jobs"]?.get;
    assertErrorResponsesAnd403(
      staffCompanyJobsGet,
      "GET /api/v1/staff/companies/{id}/jobs",
      "STAFF",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      staffCompanyJobsGet.responses?.["200"],
      "GET /api/v1/staff/companies/{id}/jobs must document 200",
    );

    for (const ut04SchemaName of [
      "JobBoardResponse",
      "BoardColumnResponse",
      "BoardCardItemResponse",
      "PageResponseCompanyResponse",
      "PageResponseHrJobSummaryDto",
    ]) {
      assert.ok(
        schemas[ut04SchemaName],
        `OpenAPI components.schemas must include ${ut04SchemaName}`,
      );
    }

    // Spot-check TT-02 Internship Placement & HR Company Interns endpoints & schemas
    const staffDemandsGet = paths["/api/v1/staff/internship-demands"]?.get;
    assertErrorResponsesAnd403(
      staffDemandsGet,
      "GET /api/v1/staff/internship-demands",
      "STAFF",
      ["401", "403", "500"],
    );
    const staffDemands200 =
      staffDemandsGet.responses?.["200"]?.content?.["application/json"] ??
      staffDemandsGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      staffDemands200?.schema?.type,
      "array",
      "GET /api/v1/staff/internship-demands 200 must return an array",
    );
    assert.strictEqual(
      staffDemands200?.schema?.items?.$ref,
      "#/components/schemas/InternshipDemandResponse",
    );

    const createPlacementPost =
      paths["/api/v1/staff/internship-placements"]?.post;
    assertErrorResponsesAnd403(
      createPlacementPost,
      "POST /api/v1/staff/internship-placements",
      "STAFF",
      ["400", "401", "403", "404", "409", "503"],
    );
    const createPlacement201 =
      createPlacementPost.responses?.["201"]?.content?.["application/json"] ??
      createPlacementPost.responses?.["201"]?.content?.["*/*"];
    assert.strictEqual(
      createPlacement201?.schema?.$ref,
      "#/components/schemas/InternshipPlacementResponse",
    );

    const cancelPlacementPost =
      paths["/api/v1/staff/internship-placements/{id}/cancel"]?.post;
    assertErrorResponsesAnd403(
      cancelPlacementPost,
      "POST /api/v1/staff/internship-placements/{id}/cancel",
      "STAFF",
      ["401", "403", "404", "409"],
    );
    const cancelPlacement200 =
      cancelPlacementPost.responses?.["200"]?.content?.["application/json"] ??
      cancelPlacementPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      cancelPlacement200?.schema?.$ref,
      "#/components/schemas/InternshipPlacementResponse",
    );

    const companyInternsGet = paths["/api/v1/companies/me/interns"]?.get;
    assertErrorResponsesAnd403(
      companyInternsGet,
      "GET /api/v1/companies/me/interns",
      "HR",
      ["401", "403", "404"],
    );
    const companyInterns200 =
      companyInternsGet.responses?.["200"]?.content?.["application/json"] ??
      companyInternsGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      companyInterns200?.schema?.type,
      "array",
      "GET /api/v1/companies/me/interns 200 must return an array",
    );
    assert.strictEqual(
      companyInterns200?.schema?.items?.$ref,
      "#/components/schemas/CompanyInternResponse",
    );

    for (const tt02SchemaName of [
      "InternshipDemandResponse",
      "ActivePlacementSummaryDto",
      "CreateInternshipPlacementRequest",
      "InternshipPlacementResponse",
      "CompanyInternResponse",
    ]) {
      assert.ok(
        schemas[tt02SchemaName],
        `OpenAPI components.schemas must include ${tt02SchemaName}`,
      );
    }

    // Spot-check TT-03 Internship Detail & HR Intern Detail endpoints & schemas
    const userInternshipDetailGet =
      paths["/api/v1/profiles/{userId}/internships/{id}"]?.get;
    assertErrorResponsesAnd403(
      userInternshipDetailGet,
      "GET /api/v1/profiles/{userId}/internships/{id}",
      "CANDIDATE",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      (userInternshipDetailGet.responses?.["403"]?.description || "").includes(
        "HR",
      ),
      "GET /api/v1/profiles/{userId}/internships/{id} 403 description must mention HR",
    );
    const userInternshipDetail200 =
      userInternshipDetailGet.responses?.["200"]?.content?.[
        "application/json"
      ] ?? userInternshipDetailGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      userInternshipDetail200?.schema?.$ref,
      "#/components/schemas/InternshipDetailResponse",
    );

    const companyInternDetailGet =
      paths["/api/v1/companies/me/interns/{userId}"]?.get;
    assertErrorResponsesAnd403(
      companyInternDetailGet,
      "GET /api/v1/companies/me/interns/{userId}",
      "HR",
      ["400", "401", "403", "404"],
    );
    const companyInternDetail200 =
      companyInternDetailGet.responses?.["200"]?.content?.["application/json"] ??
      companyInternDetailGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      companyInternDetail200?.schema?.$ref,
      "#/components/schemas/CompanyInternDetailResponse",
    );

    for (const tt03SchemaName of [
      "InternshipDetailResponse",
      "WeeklyAcceptedTaskResponse",
      "InternshipMentorCommentResponse",
      "CompanyInternDetailResponse",
      "CompanyInternBatchDetailResponse",
    ]) {
      assert.ok(
        schemas[tt03SchemaName],
        `OpenAPI components.schemas must include ${tt03SchemaName}`,
      );
    }
    for (const publicOnlySchemaName of [
      "InternshipItem",
      "WeeklyAcceptedTaskView",
      "AcceptedTaskView",
      "MentorCommentView",
    ]) {
      assert.strictEqual(
        schemas[publicOnlySchemaName],
        undefined,
        `Default /api/api-docs must not leak public-jobs schema ${publicOnlySchemaName}`,
      );
    }

    // Spot-check TT-04 PM Mentor Evaluation Link endpoints & schemas
    const createEvalLinkPost =
      paths["/api/v1/integrations/pm/evaluation-links"]?.post;
    assert.ok(
      createEvalLinkPost,
      "POST /api/v1/integrations/pm/evaluation-links must exist in OpenAPI",
    );
    for (const statusCode of ["201", "400", "401", "404"]) {
      assert.ok(
        createEvalLinkPost.responses?.[statusCode],
        `POST /api/v1/integrations/pm/evaluation-links must document ${statusCode}`,
      );
    }
    const createEvalLink201 =
      createEvalLinkPost.responses?.["201"]?.content?.["application/json"] ??
      createEvalLinkPost.responses?.["201"]?.content?.["*/*"];
    assert.strictEqual(
      createEvalLink201?.schema?.$ref,
      "#/components/schemas/CreateEvaluationLinkResponse",
    );

    const resolveEvalLinkGet = paths["/api/v1/evaluate/{token}"]?.get;
    assert.ok(
      resolveEvalLinkGet,
      "GET /api/v1/evaluate/{token} must exist in OpenAPI",
    );
    for (const statusCode of ["200", "400", "404", "409", "410"]) {
      assert.ok(
        resolveEvalLinkGet.responses?.[statusCode],
        `GET /api/v1/evaluate/{token} must document ${statusCode}`,
      );
    }
    const resolveEvalLink200 =
      resolveEvalLinkGet.responses?.["200"]?.content?.["application/json"] ??
      resolveEvalLinkGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      resolveEvalLink200?.schema?.$ref,
      "#/components/schemas/ResolveEvaluationLinkResponse",
    );

    for (const tt04SchemaName of [
      "CreateEvaluationLinkRequest",
      "CreateEvaluationLinkResponse",
      "ResolveEvaluationLinkResponse",
      "EvaluationLinkUserResponse",
    ]) {
      assert.ok(
        schemas[tt04SchemaName],
        `OpenAPI components.schemas must include ${tt04SchemaName}`,
      );
    }
    assert.ok(
      schemas.ResolveEvaluationLinkResponse?.properties?.readOnly,
      "ResolveEvaluationLinkResponse schema must expose readOnly boolean",
    );

    // Spot-check DN-02 HR JD Management & Skill Catalogue endpoints and schemas
    const skillsGet = paths["/api/v1/skills"]?.get;
    assert.ok(skillsGet, "GET /api/v1/skills must exist in OpenAPI");
    for (const statusCode of ["200", "401", "403"]) {
      assert.ok(
        skillsGet.responses?.[statusCode],
        `GET /api/v1/skills must document ${statusCode}`,
      );
    }

    const dn02ProtectedChecks = [
      ["post /api/v1/jobs", paths["/api/v1/jobs"]?.post, ["201", "400", "401", "403", "404"]],
      ["put /api/v1/jobs/{jobId}", paths["/api/v1/jobs/{jobId}"]?.put, ["200", "400", "401", "403", "404", "409"]],
      ["put /api/v1/jobs/{jobId}/skills", paths["/api/v1/jobs/{jobId}/skills"]?.put, ["200", "400", "401", "403", "404", "409"]],
      ["post /api/v1/jobs/{jobId}/submit", paths["/api/v1/jobs/{jobId}/submit"]?.post, ["200", "400", "401", "403", "404", "409"]],
      ["post /api/v1/jobs/{jobId}/close", paths["/api/v1/jobs/{jobId}/close"]?.post, ["200", "400", "401", "403", "404", "409"]],
      ["get /api/v1/companies/me/jobs", paths["/api/v1/companies/me/jobs"]?.get, ["200", "400", "401", "403", "404"]],
    ];
    for (const [opLabel, opObj, statusCodes] of dn02ProtectedChecks) {
      assert.ok(opObj, `${opLabel} must exist in OpenAPI`);
      for (const code of statusCodes) {
        assert.ok(
          opObj.responses?.[code],
          `${opLabel} must document ${code} response`,
        );
      }
      assert.ok(
        (opObj.responses?.["403"]?.description || "").includes("MUST_CHANGE_PASSWORD"),
        `${opLabel} 403 description must cite MUST_CHANGE_PASSWORD`,
      );
    }

    for (const dn02SchemaName of [
      "SkillDto",
      "CompanyJobItemDto",
      "CreateJobRequest",
      "UpdateJobRequest",
      "JobSkillRequest",
      "JobDetailDto",
      "JobSkillDetailDto",
      "PageResponseCompanyJobItemDto",
    ]) {
      assert.ok(
        schemas[dn02SchemaName],
        `OpenAPI components.schemas must include ${dn02SchemaName}`,
      );
    }

    // Spot-check DN-05 Staff Company Detail & HR Account Lock/Unlock endpoints and schemas
    const staffCompanyDetailGet = paths["/api/v1/staff/companies/{id}"]?.get;
    assertErrorResponsesAnd403(
      staffCompanyDetailGet,
      "GET /api/v1/staff/companies/{id}",
      "STAFF",
      ["400", "401", "403", "404"],
    );
    const staffCompanyDetail200 =
      staffCompanyDetailGet.responses?.["200"]?.content?.["application/json"] ??
      staffCompanyDetailGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      staffCompanyDetail200?.schema?.$ref,
      "#/components/schemas/StaffCompanyDetailResponse",
    );

    const hrLockPost = paths["/api/v1/staff/hr-accounts/{id}/lock"]?.post;
    assertErrorResponsesAnd403(
      hrLockPost,
      "POST /api/v1/staff/hr-accounts/{id}/lock",
      "STAFF",
      ["400", "401", "403", "404", "409"],
    );
    const hrLock200 =
      hrLockPost.responses?.["200"]?.content?.["application/json"] ??
      hrLockPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      hrLock200?.schema?.$ref,
      "#/components/schemas/HrAccountDetailResponse",
    );

    const hrUnlockPost = paths["/api/v1/staff/hr-accounts/{id}/unlock"]?.post;
    assertErrorResponsesAnd403(
      hrUnlockPost,
      "POST /api/v1/staff/hr-accounts/{id}/unlock",
      "STAFF",
      ["400", "401", "403", "404", "409"],
    );
    const hrUnlock200 =
      hrUnlockPost.responses?.["200"]?.content?.["application/json"] ??
      hrUnlockPost.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      hrUnlock200?.schema?.$ref,
      "#/components/schemas/HrAccountDetailResponse",
    );

    for (const dn05SchemaName of [
      "StaffCompanyDetailResponse",
      "HrAccountDetailResponse",
      "LockHrAccountRequest",
    ]) {
      assert.ok(
        schemas[dn05SchemaName],
        `OpenAPI components.schemas must include ${dn05SchemaName}`,
      );
    }
    assert.ok(
      schemas.CompanyResponse?.properties?.hrCount,
      "CompanyResponse schema must expose hrCount",
    );
    assert.ok(
      schemas.CompanyResponse?.properties?.jobCount,
      "CompanyResponse schema must expose jobCount",
    );

    // Spot-check DN-06 Job Skill Match endpoints and schemas
    const matchMeGet = paths["/api/v1/jobs/{id}/match/me"]?.get;
    assertErrorResponsesAnd403(
      matchMeGet,
      "GET /api/v1/jobs/{id}/match/me",
      "CANDIDATE",
      ["400", "401", "403", "404"],
    );
    const matchMe200 =
      matchMeGet.responses?.["200"]?.content?.["application/json"] ??
      matchMeGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      matchMe200?.schema?.$ref,
      "#/components/schemas/JobMatchResponse",
    );

    const matchCandidateGet = paths["/api/v1/jobs/{id}/match/{userId}"]?.get;
    assertErrorResponsesAnd403(
      matchCandidateGet,
      "GET /api/v1/jobs/{id}/match/{userId}",
      "HR",
      ["400", "401", "403", "404"],
    );
    assertErrorResponsesAnd403(
      matchCandidateGet,
      "GET /api/v1/jobs/{id}/match/{userId}",
      "STAFF",
      ["400", "401", "403", "404"],
    );
    const matchCandidate200 =
      matchCandidateGet.responses?.["200"]?.content?.["application/json"] ??
      matchCandidateGet.responses?.["200"]?.content?.["*/*"];
    assert.strictEqual(
      matchCandidate200?.schema?.$ref,
      "#/components/schemas/JobMatchResponse",
    );

    for (const dn06SchemaName of [
      "JobMatchResponse",
      "JobMatchSkillItemDto",
    ]) {
      assert.ok(
        schemas[dn06SchemaName],
        `OpenAPI components.schemas must include ${dn06SchemaName}`,
      );
    }

    // Spot-check DN-03 HR Sourcing, Shortlist, Job Invitation & Candidate Invitation endpoints and schemas
    const dn03Checks = [
      ["get /api/v1/companies/me/jobs/summary", paths["/api/v1/companies/me/jobs/summary"]?.get, "HR", ["400", "401", "403", "404"], "200"],
      ["get /api/v1/jobs/{id}/candidates", paths["/api/v1/jobs/{id}/candidates"]?.get, "HR", ["400", "401", "403", "404"], "200"],
      ["get /api/v1/jobs/{id}/shortlist", paths["/api/v1/jobs/{id}/shortlist"]?.get, "HR", ["400", "401", "403", "404"], "200"],
      ["post /api/v1/jobs/{id}/shortlist/{userId}", paths["/api/v1/jobs/{id}/shortlist/{userId}"]?.post, "HR", ["400", "401", "403", "404"], "201"],
      ["delete /api/v1/jobs/{id}/shortlist/{userId}", paths["/api/v1/jobs/{id}/shortlist/{userId}"]?.delete, "HR", ["400", "401", "403", "404"], "204"],
      ["post /api/v1/jobs/{id}/invite/{userId}", paths["/api/v1/jobs/{id}/invite/{userId}"]?.post, "HR", ["400", "401", "403", "404", "409"], "201"],
      ["get /api/v1/me/invitations", paths["/api/v1/me/invitations"]?.get, "CANDIDATE", ["401", "403"], "200"],
      ["post /api/v1/me/invitations/{id}/decline", paths["/api/v1/me/invitations/{id}/decline"]?.post, "CANDIDATE", ["400", "401", "403", "404", "409"], "200"],
    ];
    for (const [opLabel, opObj, expectedRole, errCodes, successCode] of dn03Checks) {
      assert.ok(opObj, `${opLabel} must exist in OpenAPI`);
      assertErrorResponsesAnd403(opObj, opLabel, expectedRole, errCodes);
      assert.ok(
        opObj.responses?.[successCode],
        `${opLabel} must document ${successCode} response`,
      );
    }

    for (const dn03SchemaName of [
      "HrJobApplicationSummaryDto",
      "JobApplicationStatusCountsDto",
      "SourcedCandidateDto",
      "ShortlistCandidateDto",
      "ShortlistEntryDto",
      "ShortlistNoteRequest",
      "JobInvitationDto",
      "SendJobInvitationRequest",
      "CandidateInvitationDto",
    ]) {
      assert.ok(
        schemas[dn03SchemaName],
        `OpenAPI components.schemas must include ${dn03SchemaName}`,
      );
    }

    // Verify public-jobs OpenAPI group (4 paths / 4 operations, including HS-04 public profile) across :8080 and :3000
    const [publicJobsBackendRes, publicJobsProxyRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/api-docs/public-jobs`, {
        timeoutMs: 8000,
      }),
      http.get(`${FRONTEND_BASE_URL}/api/api-docs/public-jobs`, {
        timeoutMs: 8000,
      }),
    ]);
    for (const [label, res] of [
      [":8080/api/api-docs/public-jobs", publicJobsBackendRes],
      [":3000/api/api-docs/public-jobs", publicJobsProxyRes],
    ]) {
      assert.strictEqual(
        res.status,
        200,
        `${label} must return 200, got ${res.status}`,
      );
      assert.strictEqual(
        res.body?.servers?.[0]?.url,
        "/",
        `${label} servers[0].url must be '/'`,
      );
    }
    assert.deepStrictEqual(
      publicJobsBackendRes.body.paths,
      publicJobsProxyRes.body.paths,
      ":8080 and :3000 public-jobs OpenAPI paths must match",
    );
    const publicPaths = publicJobsBackendRes.body.paths || {};
    assert.deepStrictEqual(
      Object.keys(publicPaths).sort(),
      [
        "/api/v1/public/jobs",
        "/api/v1/public/jobs/facets",
        "/api/v1/public/jobs/{jobId}",
        "/api/v1/public/profiles/{publicToken}",
      ].sort(),
      "public-jobs OpenAPI must expose exactly 4 paths",
    );
    const publicOpsCount = Object.values(publicPaths).reduce(
      (sum, item) =>
        sum + Object.keys(item).filter((m) => HTTP_METHODS.includes(m)).length,
      0,
    );
    assert.strictEqual(
      publicOpsCount,
      4,
      `Expected 4 operations in /api/api-docs/public-jobs, got ${publicOpsCount}`,
    );

    const publicProfileGet =
      publicPaths["/api/v1/public/profiles/{publicToken}"]?.get;
    assert.ok(
      publicProfileGet,
      "GET /api/v1/public/profiles/{publicToken} must exist in public-jobs OpenAPI",
    );
    for (const code of ["200", "404", "429"]) {
      assert.ok(
        publicProfileGet.responses?.[code],
        `GET /api/v1/public/profiles/{publicToken} must document ${code}`,
      );
    }
    const publicSchemas = publicJobsBackendRes.body?.components?.schemas || {};
    assert.ok(
      publicSchemas.PublicProfileResponse,
      "public-jobs OpenAPI components.schemas must include PublicProfileResponse",
    );

    for (const ut03SchemaName of [
      "HrCandidateSummaryResponse",
      "ContactRequestResponse",
      "CandidateContactResponse",
      "StaffContactAccessLogResponse",
      "CandidateContactAccessLogResponse",
    ]) {
      assert.ok(
        schemas[ut03SchemaName],
        `OpenAPI components.schemas must include ${ut03SchemaName}`,
      );
    }

    const candidatesSearchGet = paths["/api/v1/candidates"]?.get;
    assertErrorResponsesAnd403(
      candidatesSearchGet,
      "GET /api/v1/candidates",
      "HR",
      ["400", "401", "403"],
    );
    const contactRevealGet = paths["/api/v1/candidates/{userId}/contact"]?.get;
    assertErrorResponsesAnd403(
      contactRevealGet,
      "GET /api/v1/candidates/{userId}/contact",
      "HR",
      ["400", "401", "403", "404"],
    );
    assert.ok(
      contactRevealGet.responses?.["403"]?.description?.includes("CONTACT_LOCKED"),
      "GET /api/v1/candidates/{userId}/contact 403 must mention CONTACT_LOCKED",
    );

    // Spot-check UT-05 Recruitment Reports & Excel Export endpoints & schemas
    const reportGet = paths["/api/v1/reports/recruitment"]?.get;
    assertErrorResponsesAnd403(
      reportGet,
      "GET /api/v1/reports/recruitment",
      "HR",
      ["400", "401", "403"],
    );
    assertErrorResponsesAnd403(
      reportGet,
      "GET /api/v1/reports/recruitment",
      "STAFF",
      ["400", "401", "403"],
    );
    const reportExportGet = paths["/api/v1/reports/recruitment/export"]?.get;
    assertErrorResponsesAnd403(
      reportExportGet,
      "GET /api/v1/reports/recruitment/export",
      "HR",
      ["400", "401", "403"],
    );
    assertErrorResponsesAnd403(
      reportExportGet,
      "GET /api/v1/reports/recruitment/export",
      "STAFF",
      ["400", "401", "403"],
    );
    for (const ut05SchemaName of [
      "RecruitmentReportResponse",
      "RecruitmentReportTotalsDto",
      "RecruitmentFunnelStepDto",
      "RecruitmentReportJobRowDto",
      "RecruitmentReportCompanyRowDto",
      "RecruitmentReportDayRowDto",
    ]) {
      assert.ok(
        schemas[ut05SchemaName],
        `OpenAPI components.schemas must include ${ut05SchemaName}`,
      );
    }

    // Legacy UT-02 PATCH status, unprefixed/stray routes, and out-of-scope UT-01/HS-04 /me/cvs routes must stay absent
    assert.strictEqual(
      paths["/api/v1/hr/jobs/{jobId}/applications/{applicationId}/status"],
      undefined,
      "Legacy UT-02 PATCH status endpoint must not be exposed",
    );
    assert.strictEqual(
      paths["/api/v1/hr/applications"],
      undefined,
      "Stray /api/v1/hr/applications endpoint must not be exposed",
    );
    assert.strictEqual(
      paths["/applications/{id}"],
      undefined,
      "Unprefixed /applications/{id} endpoint must not be exposed",
    );
    assert.strictEqual(
      paths["/api/v1/me/cvs"],
      undefined,
      "HS-04 /api/v1/me/cvs endpoint must not be exposed before HS-04",
    );
  });

  it("TC-T1-DOCS-04: Should exclude @Hidden TestErrorController (/api/v1/test/*) and legacy controllers from OpenAPI spec", async () => {
    assert.ok(backendOnline, "Backend service must be reachable");

    const specRes = await http.get(`${BACKEND_BASE_URL}/api/api-docs`, {
      timeoutMs: 8000,
    });
    assert.strictEqual(specRes.status, 200);
    const pathKeys = Object.keys(specRes.body?.paths || {});

    const testPaths = pathKeys.filter((p) => p.startsWith("/api/v1/test"));
    assert.deepStrictEqual(
      testPaths,
      [],
      `TestErrorController paths must be hidden from OpenAPI: ${testPaths.join(", ")}`,
    );

    for (const legacyPath of [
      "/api-docs",
      "/api-docs.yaml",
      "/api-docs/swagger-config",
      "/swagger-ui.html",
      "/swagger-ui/index.html",
    ]) {
      assert.strictEqual(
        specRes.body.paths?.[legacyPath],
        undefined,
        `Legacy hidden path ${legacyPath} must not appear in OpenAPI paths`,
      );
    }
  });

  it("TC-T1-DOCS-05: Should preserve legacy :8080 OpenAPI/Swagger routes and serve YAML specs", async () => {
    assert.ok(backendOnline, "Backend service must be reachable");
    assert.ok(frontendOnline, "Frontend Nginx proxy must be reachable");

    const legacyUiRedirect = await http.get(
      `${BACKEND_BASE_URL}/swagger-ui.html`,
      { redirect: "manual" },
    );
    assert.strictEqual(legacyUiRedirect.status, 302);
    assert.ok(
      (legacyUiRedirect.headers.get("location") || "").endsWith("/api/docs"),
    );

    const legacyUiFollowed = await http.get(
      `${BACKEND_BASE_URL}/swagger-ui.html`,
    );
    assert.strictEqual(legacyUiFollowed.status, 200);
    assert.ok(legacyUiFollowed.rawText.includes('id="swagger-ui"'));

    const legacyIndexRedirect = await http.get(
      `${BACKEND_BASE_URL}/swagger-ui/index.html`,
      { redirect: "manual" },
    );
    assert.strictEqual(legacyIndexRedirect.status, 302);
    assert.ok(
      (legacyIndexRedirect.headers.get("location") || "").endsWith(
        "/api/swagger-ui/index.html",
      ),
    );

    const legacyIndexFollowed = await http.get(
      `${BACKEND_BASE_URL}/swagger-ui/index.html`,
    );
    assert.strictEqual(legacyIndexFollowed.status, 200);
    assert.ok(legacyIndexFollowed.rawText.includes('id="swagger-ui"'));

    const legacyConfig = await http.get(
      `${BACKEND_BASE_URL}/api-docs/swagger-config`,
    );
    assert.strictEqual(legacyConfig.status, 200);
    assert.strictEqual(legacyConfig.body?.url, "/api/api-docs");

    for (const yamlUrl of [
      `${BACKEND_BASE_URL}/api-docs.yaml`,
      `${BACKEND_BASE_URL}/api/api-docs.yaml`,
      `${FRONTEND_BASE_URL}/api/api-docs.yaml`,
    ]) {
      const yamlRes = await http.get(yamlUrl, { timeoutMs: 8000 });
      assert.strictEqual(
        yamlRes.status,
        200,
        `Expected 200 for ${yamlUrl}, got ${yamlRes.status}`,
      );
      assert.ok(
        yamlRes.rawText.includes("openapi:"),
        `Expected OpenAPI YAML content at ${yamlUrl}`,
      );
    }
  });

  it("TC-T1-DOCS-06: Should allow hr1 with mustChangePassword=true to access /api/docs & /api/api-docs while blocking /api/v1/companies/me with 403 MUST_CHANGE_PASSWORD", async () => {
    assert.ok(backendOnline, "Backend service must be reachable");
    assert.ok(frontendOnline, "Frontend Nginx proxy must be reachable");

    // Never change hr1's password so subsequent DN-01 suites keep hr1 must_change_password=true
    const hr1Login = await loginUser(
      BACKEND_BASE_URL,
      "hr1@rikkeijobs.test",
      DEV_SEED_PASSWORD,
    );
    assert.strictEqual(
      hr1Login.mustChangePassword,
      true,
      "hr1 must have mustChangePassword=true",
    );
    const hr1Headers = authHeaders(hr1Login.token);

    for (const allowedUrl of [
      `${BACKEND_BASE_URL}/api/docs`,
      `${FRONTEND_BASE_URL}/api/docs`,
      `${BACKEND_BASE_URL}/api/api-docs`,
      `${FRONTEND_BASE_URL}/api/api-docs`,
      `${BACKEND_BASE_URL}/api-docs`,
    ]) {
      const res = await http.get(allowedUrl, {
        headers: hr1Headers,
        timeoutMs: 8000,
      });
      assert.strictEqual(
        res.status,
        200,
        `hr1 must be allowed on ${allowedUrl}, got ${res.status}`,
      );
    }

    const blockedMe = await http.get(
      `${BACKEND_BASE_URL}/api/v1/companies/me`,
      { headers: hr1Headers },
    );
    assert.strictEqual(blockedMe.status, 403);
    assertUnifiedErrorResponse(blockedMe);
    assert.strictEqual(blockedMe.body.code, "MUST_CHANGE_PASSWORD");
  });
});
