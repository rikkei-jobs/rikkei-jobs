// Tier 1: Feature Coverage — DG-02 Candidate Self-Assessment & Skill Comparison
// IMPORTANT: This suite REQUIRES a fresh stack per run:
//   docker compose -p rikkei-jobs --env-file .env.example down -v
//   APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
// Why: TC-T1-DG02-02 submits a self-assessment for candidate1 (and TC-T1-DG02-01 submits for candidate2),
// placing both candidates in the 7-day cooldown so an immediate re-run on the same DB would receive 409 SELF_ASSESSMENT_TOO_SOON.
// Uses loginUser (POST /api/v1/auth/login) instead of mock SSO to avoid consuming the shared 60 req/60s /api/v1/auth/sso IP budget.
// Verifies DG-02 opaque-box contract across :8080 and :3000:
// 1. Seeded candidate2 skill comparison (vi-VN order, OVER/UNDER/MATCH at +15, self-only, measured-only) + 201 submit + 409 SELF_ASSESSMENT_TOO_SOON
// 2. candidate1 validation matrix (400 VALIDATION_ERROR) before submit, 201 submit with 0/100 markers, and POST /profiles/me/skills/recompute durability
// 3. RBAC matrix (401 anonymous; 403 HR, MENTOR, STAFF, ADMIN) across all 3 endpoints
// 4. Mentor isolation (evaluation-templates excludes SELF_ASSESSMENT) and OpenAPI /api/api-docs DG-02 contract

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKEND_BASE_URL,
  FRONTEND_BASE_URL,
  MOCK_BASE_URL,
  isReachable
} from '../config.mjs';
import { http } from '../helpers/http-client.mjs';
import {
  DEV_SEED_PASSWORD,
  VIETNAMESE_DIACRITIC_REGEX,
  EMOJI_REGEX,
  authHeaders,
  loginUser,
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

function assertErrorContract(res, expectedStatus, expectedCode, label) {
  assert.strictEqual(
    res.status,
    expectedStatus,
    `${label}: expected HTTP ${expectedStatus}, got ${res.status} (${res.rawText})`
  );
  assertUnifiedErrorResponse(res);
  assert.strictEqual(
    res.body.code,
    expectedCode,
    `${label}: expected code ${expectedCode}, got ${res.body.code}`
  );
  assert.ok(
    VIETNAMESE_DIACRITIC_REGEX.test(res.body.message),
    `${label}: expected Vietnamese diacritics in message, got "${res.body.message}"`
  );
  assert.strictEqual(
    EMOJI_REGEX.test(res.body.message),
    false,
    `${label}: error message must not contain emoji`
  );
}

describe('Tier 1: DG-02 Candidate Self-Assessment & Skill Comparison', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let mockOnline = false;

  let candidate1Auth = null;
  let candidate2Auth = null;
  let hr2Auth = null;
  let mentor1Auth = null;
  let staff1Auth = null;
  let admin1Auth = null;

  before(async () => {
    [backendOnline, frontendOnline, mockOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL),
      isReachable(`${MOCK_BASE_URL}/mock/requests`)
    ]);

    if (backendOnline && mockOnline) {
      [candidate1Auth, candidate2Auth, mentor1Auth, staff1Auth, admin1Auth, hr2Auth] = await Promise.all([
        loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'candidate2@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'mentor1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'staff1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'admin1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD)
      ]);
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-DG02-01: candidate2 seeded comparison, template, 201 submit & 409 cooldown
  // --------------------------------------------------------------------------
  it('TC-T1-DG02-01: Should verify candidate2 seeded comparison (vi-VN order, OVER/UNDER/MATCH/nulls), 201 submit, and immediate 409 SELF_ASSESSMENT_TOO_SOON', async () => {
    assert.ok(backendOnline && frontendOnline && mockOnline, 'Backend, frontend proxy, and mock must be reachable');

    const [cmpDirect, cmpProxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/me/skill-comparison`, {
        headers: authHeaders(candidate2Auth.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/me/skill-comparison`, {
        headers: authHeaders(candidate2Auth.token)
      })
    ]);
    assert.strictEqual(cmpDirect.status, 200, `Expected 200 on :8080, got ${cmpDirect.status}`);
    assert.strictEqual(cmpProxy.status, 200, `Expected 200 on :3000, got ${cmpProxy.status}`);
    assert.deepStrictEqual(cmpDirect.body, cmpProxy.body, 'Comparison payload must match across :8080 and :3000');

    const items = cmpDirect.body;
    assert.ok(Array.isArray(items) && items.length >= 9, `Expected at least 9 comparison skills for candidate2, got ${items?.length}`);

    for (const row of items) {
      assert.ok(Number.isInteger(row.skillId) && row.skillId > 0, 'skillId must be a positive integer');
      assert.ok(typeof row.skillCode === 'string' && row.skillCode.length > 0, 'skillCode must be non-empty');
      assert.ok(typeof row.skill === 'string' && row.skill.length > 0, 'skill name must be non-empty');
      assert.ok('measured' in row && 'self' in row && 'gap' in row && 'flag' in row, 'Comparison row must expose measured, self, gap, flag');
    }

    // Verify deterministic vi-VN collator ordering
    const viCollator = new Intl.Collator('vi-VN');
    const sortedCopy = [...items].sort((a, b) => {
      const cmp = viCollator.compare(a.skill, b.skill);
      return cmp !== 0 ? cmp : a.skillId - b.skillId;
    });
    assert.deepStrictEqual(
      items.map((r) => r.skillCode),
      sortedCopy.map((r) => r.skillCode),
      'Comparison rows must be sorted deterministically in vi-VN order'
    );

    const byCode = new Map(items.map((r) => [r.skillCode, r]));

    // OVER: JAVA self 85 vs measured 65 -> +20
    const javaRow = byCode.get('JAVA');
    assert.ok(javaRow, 'candidate2 comparison must include JAVA');
    assert.strictEqual(Number(javaRow.measured), 65);
    assert.strictEqual(Number(javaRow.self), 85);
    assert.strictEqual(Number(javaRow.gap), 20);
    assert.strictEqual(javaRow.flag, 'OVER');

    // UNDER: TEAMWORK self 55 vs measured 80 -> -25
    const teamworkRow = byCode.get('TEAMWORK');
    assert.ok(teamworkRow, 'candidate2 comparison must include TEAMWORK');
    assert.strictEqual(Number(teamworkRow.measured), 80);
    assert.strictEqual(Number(teamworkRow.self), 55);
    assert.strictEqual(Number(teamworkRow.gap), -25);
    assert.strictEqual(teamworkRow.flag, 'UNDER');

    // MATCH at exact +15 boundary: GIT self 95 vs measured 80 -> +15
    const gitRow = byCode.get('GIT');
    assert.ok(gitRow, 'candidate2 comparison must include GIT');
    assert.strictEqual(Number(gitRow.measured), 80);
    assert.strictEqual(Number(gitRow.self), 95);
    assert.strictEqual(Number(gitRow.gap), 15);
    assert.strictEqual(gitRow.flag, 'MATCH');

    // Self-without-measured: SPRING_BOOT, SQL
    for (const [code, expectedSelf] of [['SPRING_BOOT', 70], ['SQL', 60]]) {
      const row = byCode.get(code);
      assert.ok(row, `candidate2 comparison must include ${code}`);
      assert.strictEqual(row.measured, null, `${code} measured must be null`);
      assert.strictEqual(Number(row.self), expectedSelf, `${code} self must be ${expectedSelf}`);
      assert.strictEqual(row.gap, null, `${code} gap must be null`);
      assert.strictEqual(row.flag, null, `${code} flag must be null`);
    }

    // Measured-without-self: HTML_CSS, JAVASCRIPT, REACTJS, OOP
    for (const code of ['HTML_CSS', 'JAVASCRIPT', 'REACTJS', 'OOP']) {
      const row = byCode.get(code);
      assert.ok(row, `candidate2 comparison must include ${code}`);
      assert.ok(row.measured !== null && Number(row.measured) > 0, `${code} measured must be non-null`);
      assert.strictEqual(row.self, null, `${code} self must be null`);
      assert.strictEqual(row.gap, null, `${code} gap must be null`);
      assert.strictEqual(row.flag, null, `${code} flag must be null`);
    }

    // Template before re-submission: canSubmit true, lastSubmittedAt != null, nextAvailableAt == null
    const tplBeforeRes = await http.get(`${BACKEND_BASE_URL}/api/v1/me/self-assessment/template`, {
      headers: authHeaders(candidate2Auth.token)
    });
    assert.strictEqual(tplBeforeRes.status, 200, `Expected 200 for candidate2 template, got ${tplBeforeRes.status}`);
    const tpl = tplBeforeRes.body;
    assert.strictEqual(tpl.canSubmit, true, 'candidate2 (>7 days old seed) must have canSubmit=true');
    assert.ok(tpl.lastSubmittedAt !== null && typeof tpl.lastSubmittedAt === 'string', 'candidate2 must have non-null lastSubmittedAt');
    assert.strictEqual(tpl.nextAvailableAt, null, 'candidate2 nextAvailableAt must be null when canSubmit=true');
    assert.ok(Array.isArray(tpl.criteria) && tpl.criteria.length === 5, 'Template must contain 5 criteria');

    const submitPayload = {
      templateId: tpl.templateId,
      scores: tpl.criteria.map((c, idx) => ({
        skillId: c.skillId,
        score: [90, 75, 65, 92, 60][idx] ?? 70,
        note: idx === 0 ? '  Cập nhật tự đánh giá lần 2  ' : '   '
      }))
    };

    const submitRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/me/self-assessments`,
      submitPayload,
      { headers: authHeaders(candidate2Auth.token) }
    );
    assert.strictEqual(submitRes.status, 201, `Expected 201 Created for candidate2 submit, got ${submitRes.status}: ${submitRes.rawText}`);
    assert.ok(Number.isInteger(submitRes.body?.id) && submitRes.body.id > 0, 'Submission response must include positive id');
    assert.ok(typeof submitRes.body?.submittedAt === 'string' && submitRes.body.submittedAt.length > 0, 'Submission response must include submittedAt');

    // Immediate second POST -> 409 SELF_ASSESSMENT_TOO_SOON with dd/MM/yyyy date
    const tooSoonRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/me/self-assessments`,
      submitPayload,
      { headers: authHeaders(candidate2Auth.token) }
    );
    assertErrorContract(tooSoonRes, 409, 'SELF_ASSESSMENT_TOO_SOON', 'candidate2 immediate second POST');
    assert.match(
      tooSoonRes.body.message,
      /\b\d{2}\/\d{2}\/\d{4}\b/,
      `409 message must include dd/MM/yyyy next allowed date, got "${tooSoonRes.body.message}"`
    );

    // Template after submit -> canSubmit: false, nextAvailableAt != null
    const tplAfterRes = await http.get(`${BACKEND_BASE_URL}/api/v1/me/self-assessment/template`, {
      headers: authHeaders(candidate2Auth.token)
    });
    assert.strictEqual(tplAfterRes.status, 200);
    assert.strictEqual(tplAfterRes.body?.canSubmit, false, 'canSubmit must become false after submission');
    assert.ok(tplAfterRes.body?.lastSubmittedAt !== null, 'lastSubmittedAt must remain populated');
    assert.ok(tplAfterRes.body?.nextAvailableAt !== null, 'nextAvailableAt must be populated during 7-day cooldown');
  });

  // --------------------------------------------------------------------------
  // TC-T1-DG02-02: candidate1 validation matrix, 201 submit (0/100 markers), & recompute durability
  // --------------------------------------------------------------------------
  it('TC-T1-DG02-02: Should reject invalid payloads (400 VALIDATION_ERROR) for candidate1, accept 201 submit with 0/100 markers, and preserve selfScore across recompute', async () => {
    assert.ok(backendOnline && frontendOnline && mockOnline, 'Backend, frontend proxy, and mock must be reachable');

    const tplRes = await http.get(`${BACKEND_BASE_URL}/api/v1/me/self-assessment/template`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assert.strictEqual(tplRes.status, 200, `Expected 200 for candidate1 template, got ${tplRes.status}`);
    const tpl = tplRes.body;
    assert.strictEqual(tpl.canSubmit, true, 'candidate1 (no prior self-assessment) must have canSubmit=true');
    assert.strictEqual(tpl.lastSubmittedAt, null, 'candidate1 lastSubmittedAt must be null');
    assert.strictEqual(tpl.nextAvailableAt, null, 'candidate1 nextAvailableAt must be null');
    assert.strictEqual(tpl.criteria?.length, 5, 'candidate1 template must have 5 criteria');

    const validScores = tpl.criteria.map((c) => ({
      skillId: c.skillId,
      score: 70,
      note: 'Đánh giá thử'
    }));

    const invalidCases = [
      [
        'templateId mismatch',
        {
          templateId: tpl.templateId + 9999,
          scores: validScores
        }
      ],
      [
        'duplicate skillId',
        {
          templateId: tpl.templateId,
          scores: [
            { skillId: tpl.criteria[0].skillId, score: 70, note: null },
            { skillId: tpl.criteria[0].skillId, score: 80, note: null },
            ...tpl.criteria.slice(2).map((c) => ({ skillId: c.skillId, score: 70, note: null }))
          ]
        }
      ],
      [
        'missing criterion',
        {
          templateId: tpl.templateId,
          scores: validScores.slice(0, 4)
        }
      ],
      [
        'foreign skillId',
        {
          templateId: tpl.templateId,
          scores: [
            { skillId: 999999, score: 70, note: null },
            ...validScores.slice(1)
          ]
        }
      ],
      [
        'score -1',
        {
          templateId: tpl.templateId,
          scores: [
            { skillId: tpl.criteria[0].skillId, score: -1, note: null },
            ...validScores.slice(1)
          ]
        }
      ],
      [
        'score 101',
        {
          templateId: tpl.templateId,
          scores: [
            { skillId: tpl.criteria[0].skillId, score: 101, note: null },
            ...validScores.slice(1)
          ]
        }
      ],
      [
        'note > 500 chars',
        {
          templateId: tpl.templateId,
          scores: [
            { skillId: tpl.criteria[0].skillId, score: 70, note: 'a'.repeat(501) },
            ...validScores.slice(1)
          ]
        }
      ]
    ];

    for (const [label, payload] of invalidCases) {
      const errRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/self-assessments`,
        payload,
        { headers: authHeaders(candidate1Auth.token) }
      );
      assertErrorContract(errRes, 400, 'VALIDATION_ERROR', `Validation [${label}]`);
      assert.ok(
        !errRes.body.message.includes('999999'),
        `Validation [${label}] must not echo raw foreign ID`
      );
    }

    // Valid submit with boundary scores 0 and 100
    const boundaryScoreByCode = new Map([
      ['JAVA', 100],
      ['GIT', 0],
      ['SPRING_BOOT', 80],
      ['SQL', 70],
      ['TEAMWORK', 60]
    ]);
    const validSubmitPayload = {
      templateId: tpl.templateId,
      scores: tpl.criteria.map((c) => ({
        skillId: c.skillId,
        score: boundaryScoreByCode.get(c.skillCode) ?? 75,
        note: `Tự đánh giá ${c.skillCode}`
      }))
    };

    const submitRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/me/self-assessments`,
      validSubmitPayload,
      { headers: authHeaders(candidate1Auth.token) }
    );
    assert.strictEqual(submitRes.status, 201, `Expected 201 Created for candidate1 submit, got ${submitRes.status}: ${submitRes.rawText}`);
    assert.ok(Number.isInteger(submitRes.body?.id) && submitRes.body.id > 0);
    assert.ok(typeof submitRes.body?.submittedAt === 'string' && submitRes.body.submittedAt.length > 0);

    // Verify comparison reflects submitted self scores (including 0 and 100 markers)
    const cmpAfterSubmitRes = await http.get(`${BACKEND_BASE_URL}/api/v1/me/skill-comparison`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assert.strictEqual(cmpAfterSubmitRes.status, 200);
    const cmpMap = new Map(cmpAfterSubmitRes.body.map((r) => [r.skillCode, r]));
    for (const [code, expectedScore] of boundaryScoreByCode.entries()) {
      const row = cmpMap.get(code);
      assert.ok(row, `candidate1 comparison must include ${code}`);
      assert.strictEqual(Number(row.self), expectedScore, `${code} self must equal ${expectedScore}`);
    }

    // Recompute skills -> selfScore durability (B2) and HS-01 preservation
    const recomputeRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/profiles/me/skills/recompute`,
      {},
      { headers: authHeaders(candidate1Auth.token) }
    );
    assert.strictEqual(recomputeRes.status, 200, `Recompute must return 200 OK, got ${recomputeRes.status}`);
    const recomputeByCode = new Map(recomputeRes.body.map((item) => [item.skill?.code, item]));
    for (const [code, expectedScore] of boundaryScoreByCode.entries()) {
      const skillItem = recomputeByCode.get(code);
      assert.ok(skillItem, `Recomputed profile must include ${code}`);
      assert.strictEqual(
        Number(skillItem.selfScore),
        expectedScore,
        `${code} selfScore must survive recompute (${expectedScore})`
      );
    }

    // Existing HS-01 self-only skills from V4 must still remain intact
    for (const selfOnlyCode of ['COMMUNICATION', 'ENGLISH']) {
      const selfOnlyItem = recomputeByCode.get(selfOnlyCode);
      assert.ok(selfOnlyItem && selfOnlyItem.selfScore !== null, `${selfOnlyCode} selfScore must remain preserved`);
    }

    const cmpAfterRecomputeRes = await http.get(`${BACKEND_BASE_URL}/api/v1/me/skill-comparison`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assert.strictEqual(cmpAfterRecomputeRes.status, 200);
    const cmpAfterRecomputeMap = new Map(cmpAfterRecomputeRes.body.map((r) => [r.skillCode, r]));
    for (const [code, expectedScore] of boundaryScoreByCode.entries()) {
      assert.strictEqual(
        Number(cmpAfterRecomputeMap.get(code)?.self),
        expectedScore,
        `Comparison ${code} self must persist after recompute`
      );
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-DG02-03: RBAC matrix (401 anonymous, 403 HR/MENTOR/STAFF/ADMIN)
  // --------------------------------------------------------------------------
  it('TC-T1-DG02-03: Should enforce 401 UNAUTHORIZED for anonymous and 403 FORBIDDEN for HR, MENTOR, STAFF, ADMIN across all 3 DG-02 endpoints', async () => {
    assert.ok(backendOnline && frontendOnline && mockOnline, 'Backend, frontend proxy, and mock must be reachable');

    const samplePayload = {
      templateId: 1,
      scores: [{ skillId: 1, score: 80, note: null }]
    };

    const anonCalls = [
      ['Anon GET /template (:8080)', await http.get(`${BACKEND_BASE_URL}/api/v1/me/self-assessment/template`)],
      ['Anon POST /self-assessments (:8080)', await http.post(`${BACKEND_BASE_URL}/api/v1/me/self-assessments`, samplePayload)],
      ['Anon GET /skill-comparison (:8080)', await http.get(`${BACKEND_BASE_URL}/api/v1/me/skill-comparison`)],
      ['Anon GET /template (:3000)', await http.get(`${FRONTEND_BASE_URL}/api/v1/me/self-assessment/template`)],
      ['Anon POST /self-assessments (:3000)', await http.post(`${FRONTEND_BASE_URL}/api/v1/me/self-assessments`, samplePayload)],
      ['Anon GET /skill-comparison (:3000)', await http.get(`${FRONTEND_BASE_URL}/api/v1/me/skill-comparison`)]
    ];
    for (const [label, res] of anonCalls) {
      assertErrorContract(res, 401, 'UNAUTHORIZED', label);
    }

    const forbiddenActors = [
      ['HR', hr2Auth.token],
      ['MENTOR', mentor1Auth.token],
      ['STAFF', staff1Auth.token],
      ['ADMIN', admin1Auth.token]
    ];

    for (const [roleName, token] of forbiddenActors) {
      const headers = authHeaders(token);
      const [tplRes, postRes, cmpRes, proxyTplRes] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/me/self-assessment/template`, { headers }),
        http.post(`${BACKEND_BASE_URL}/api/v1/me/self-assessments`, samplePayload, { headers }),
        http.get(`${BACKEND_BASE_URL}/api/v1/me/skill-comparison`, { headers }),
        http.get(`${FRONTEND_BASE_URL}/api/v1/me/skill-comparison`, { headers })
      ]);
      assertErrorContract(tplRes, 403, 'FORBIDDEN', `${roleName} GET /template`);
      assertErrorContract(postRes, 403, 'FORBIDDEN', `${roleName} POST /self-assessments`);
      assertErrorContract(cmpRes, 403, 'FORBIDDEN', `${roleName} GET /skill-comparison`);
      assertErrorContract(proxyTplRes, 403, 'FORBIDDEN', `${roleName} GET /skill-comparison (:3000)`);
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-DG02-04: Mentor isolation & OpenAPI /api/api-docs verification
  // --------------------------------------------------------------------------
  it('TC-T1-DG02-04: Should exclude SELF_ASSESSMENT from mentor evaluation-templates and expose all 3 DG-02 paths in OpenAPI /api/api-docs', async () => {
    assert.ok(backendOnline && mockOnline, 'Backend and mock must be reachable');

    const mentorTplRes = await http.get(`${BACKEND_BASE_URL}/api/v1/evaluation-templates`, {
      headers: authHeaders(mentor1Auth.token)
    });
    assert.strictEqual(mentorTplRes.status, 200, `Expected 200 for mentor templates, got ${mentorTplRes.status}`);
    assert.ok(Array.isArray(mentorTplRes.body) && mentorTplRes.body.length >= 2);
    assert.strictEqual(
      mentorTplRes.body.some((t) => t.context === 'SELF_ASSESSMENT'),
      false,
      'Mentor evaluation-templates must NEVER include SELF_ASSESSMENT context'
    );

    const mentorSelfContextRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/evaluation-templates?context=SELF_ASSESSMENT`,
      { headers: authHeaders(mentor1Auth.token) }
    );
    assertErrorContract(
      mentorSelfContextRes,
      400,
      'VALIDATION_ERROR',
      'Mentor GET /evaluation-templates?context=SELF_ASSESSMENT'
    );

    const apiDocsRes = await http.get(`${BACKEND_BASE_URL}/api/api-docs`, { timeoutMs: 8000 });
    assert.strictEqual(apiDocsRes.status, 200, `Expected 200 for /api/api-docs, got ${apiDocsRes.status}`);
    const paths = apiDocsRes.body?.paths || {};

    const tplGetOp = paths['/api/v1/me/self-assessment/template']?.get;
    assert.ok(tplGetOp, 'OpenAPI must expose GET /api/v1/me/self-assessment/template');
    for (const statusCode of ['200', '401', '403', '409']) {
      assert.ok(tplGetOp.responses?.[statusCode], `GET /self-assessment/template must document ${statusCode}`);
    }

    const submitPostOp = paths['/api/v1/me/self-assessments']?.post;
    assert.ok(submitPostOp, 'OpenAPI must expose POST /api/v1/me/self-assessments');
    for (const statusCode of ['201', '400', '401', '403', '409']) {
      assert.ok(submitPostOp.responses?.[statusCode], `POST /self-assessments must document ${statusCode}`);
    }
    assert.ok(
      (submitPostOp.responses?.['409']?.description || '').includes('SELF_ASSESSMENT_TOO_SOON'),
      'POST /self-assessments 409 response description must mention SELF_ASSESSMENT_TOO_SOON'
    );

    const cmpGetOp = paths['/api/v1/me/skill-comparison']?.get;
    assert.ok(cmpGetOp, 'OpenAPI must expose GET /api/v1/me/skill-comparison');
    for (const statusCode of ['200', '401', '403']) {
      assert.ok(cmpGetOp.responses?.[statusCode], `GET /skill-comparison must document ${statusCode}`);
    }
  });
});
