// Tier 1: Feature Coverage — AI-02 Verified-Data CV Drafts (SUMMARY & PROJECT)
// Uses loginUser (POST /api/v1/auth/login) from helpers/company-fixtures.mjs to preserve /auth/sso IP budget.
// Exercises POST /api/v1/cvs/{id}/ai-write, GET /api/v1/cvs/{id}/ai-drafts, POST /api/v1/ai-drafts/{id}/accept,
// and POST /api/v1/ai-drafts/{id}/discard under AI_PROVIDER=mock, then restores candidate1 summary & project description in after().

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  BACKEND_BASE_URL,
  FRONTEND_BASE_URL,
  isReachable
} from '../config.mjs';
import { http } from '../helpers/http-client.mjs';
import {
  DEV_SEED_PASSWORD,
  VIETNAMESE_DIACRITIC_REGEX,
  EMOJI_REGEX,
  authHeaders,
  loginUser,
  assertNoSniffHeader,
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);

const CAND1_BACKEND_TOKEN = 'hs04-dev-cand1-backend-token-01';
const CAND1_FRONTEND_TOKEN = 'hs04-dev-cand1-frontend-token-02';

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

function assertValidPdfResponse(res, label) {
  assert.strictEqual(res.status, 200, `${label}: expected 200, got ${res.status}`);
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  assert.ok(
    contentType.includes('application/pdf'),
    `${label}: expected application/pdf, got "${contentType}"`
  );
  assertNoSniffHeader(res.headers);
  assert.ok(
    Buffer.isBuffer(res.rawBuffer) && res.rawBuffer.byteLength > 4096,
    `${label}: PDF payload must not be empty`
  );
  assert.strictEqual(
    res.rawBuffer.subarray(0, 5).toString('ascii'),
    '%PDF-',
    `${label}: PDF magic header mismatch`
  );
}

async function queryPostgresScalar(sql) {
  const { stdout } = await execFileAsync('docker', [
    'exec',
    'rikkei-postgres',
    'psql',
    '-U',
    'rikkei_app',
    '-d',
    'rikkeijobs',
    '-t',
    '-A',
    '-c',
    sql
  ]);
  return stdout.trim();
}

describe('Tier 1: AI-02 Verified-Data CV Drafts & Anti-Fabrication', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let postgresAvailable = false;

  let candidate1Auth = null;
  let candidate2Auth = null;
  let hr1Auth = null;
  let hr2Auth = null;
  let mentor1Auth = null;
  let staff1Auth = null;
  let admin1Auth = null;

  let cand1BackendCvId = null;
  let cand1FrontendCvId = null;
  let cand2CvId = null;
  let cand2ProjectId = null;

  let originalCand1Profile = null;
  let originalPersonalProject = null;

  before(async () => {
    [backendOnline, frontendOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL)
    ]);

    try {
      const check = await queryPostgresScalar('SELECT 1;');
      postgresAvailable = check === '1';
    } catch {
      postgresAvailable = false;
    }

    if (backendOnline) {
      [
        candidate1Auth,
        candidate2Auth,
        hr1Auth,
        hr2Auth,
        mentor1Auth,
        staff1Auth,
        admin1Auth
      ] = await Promise.all([
        loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'candidate2@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'hr1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'mentor1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'staff1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'admin1@rikkeijobs.test', DEV_SEED_PASSWORD)
      ]);

      const [c1CvsRes, c2CvsRes, c1ProfileRes, c1PortfolioRes, c2PortfolioRes] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/cvs`, { headers: authHeaders(candidate1Auth.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/cvs`, { headers: authHeaders(candidate2Auth.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me`, { headers: authHeaders(candidate1Auth.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/portfolio`, { headers: authHeaders(candidate1Auth.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/portfolio`, { headers: authHeaders(candidate2Auth.token) })
      ]);

      assert.strictEqual(c1CvsRes.status, 200);
      assert.strictEqual(c2CvsRes.status, 200);
      assert.strictEqual(c1ProfileRes.status, 200);
      assert.strictEqual(c1PortfolioRes.status, 200);
      assert.strictEqual(c2PortfolioRes.status, 200);

      cand1BackendCvId = c1CvsRes.body.find((cv) => cv.publicToken === CAND1_BACKEND_TOKEN)?.id;
      cand1FrontendCvId = c1CvsRes.body.find((cv) => cv.publicToken === CAND1_FRONTEND_TOKEN)?.id;
      cand2CvId = c2CvsRes.body[0]?.id;
      assert.ok(cand1BackendCvId && cand1FrontendCvId && cand2CvId, 'Seeded V52 CVs must exist');

      originalCand1Profile = c1ProfileRes.body;
      originalPersonalProject = c1PortfolioRes.body.find((p) => p.source === 'PERSONAL');
      cand2ProjectId = c2PortfolioRes.body[0]?.id;
      assert.ok(originalPersonalProject, 'candidate1 must have a seeded PERSONAL project');
      assert.ok(cand2ProjectId, 'candidate2 must have a seeded portfolio project');
    }
  });

  after(async () => {
    if (!backendOnline || !candidate1Auth) return;

    try {
      if (originalCand1Profile) {
        const restoreProfileRes = await http.put(
          `${BACKEND_BASE_URL}/api/v1/profiles/me`,
          {
            fullName: originalCand1Profile.fullName,
            dob: originalCand1Profile.dob,
            gender: originalCand1Profile.gender,
            phone: originalCand1Profile.phone,
            email: originalCand1Profile.email,
            address: originalCand1Profile.address,
            avatarUrl: originalCand1Profile.avatarUrl,
            headline: originalCand1Profile.headline,
            summary: originalCand1Profile.summary
          },
          { headers: authHeaders(candidate1Auth.token) }
        );
        assert.strictEqual(
          restoreProfileRes.status,
          200,
          `Restore candidate1 profile failed: ${restoreProfileRes.status}`
        );
        assert.strictEqual(restoreProfileRes.body.summary, originalCand1Profile.summary);
      }
    } finally {
      if (originalPersonalProject) {
        const restoreProjectRes = await http.put(
          `${BACKEND_BASE_URL}/api/v1/profiles/me/portfolio/${originalPersonalProject.id}`,
          {
            name: originalPersonalProject.name,
            role: originalPersonalProject.role,
            description: originalPersonalProject.description,
            techStack: originalPersonalProject.techStack,
            repoUrl: originalPersonalProject.repoUrl,
            demoUrl: originalPersonalProject.demoUrl,
            startDate: originalPersonalProject.startDate,
            endDate: originalPersonalProject.endDate,
            visible: originalPersonalProject.visible
          },
          { headers: authHeaders(candidate1Auth.token) }
        );
        assert.strictEqual(
          restoreProjectRes.status,
          200,
          `Restore candidate1 project failed: ${restoreProjectRes.status}`
        );
        assert.strictEqual(restoreProjectRes.body.description, originalPersonalProject.description);
      }

      if (cand1BackendCvId && originalCand1Profile) {
        const previewCheck = await http.get(
          `${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/preview`,
          { headers: authHeaders(candidate1Auth.token) }
        );
        assert.strictEqual(previewCheck.status, 200);
        assert.strictEqual(
          previewCheck.body.summary,
          originalCand1Profile.summary,
          'candidate1 CV preview summary must match seed after cleanup'
        );
      }
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-AI02-01: RBAC matrix (401, 403 FORBIDDEN, 403 MUST_CHANGE_PASSWORD) & 404 IDOR
  // --------------------------------------------------------------------------
  it('TC-T1-AI02-01: Should enforce 401 UNAUTHORIZED, 403 FORBIDDEN / MUST_CHANGE_PASSWORD, and 404 cross-user IDOR across all 4 AI-02 endpoints', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    // Create one fresh candidate1 draft so cross-user accept/discard probes hit an active DRAFT
    const seedDraftRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-write`,
      { section: 'SUMMARY' },
      { headers: authHeaders(candidate1Auth.token) }
    );
    assert.strictEqual(seedDraftRes.status, 201, `Seed probe draft failed: ${seedDraftRes.rawText}`);
    const probeDraftId = seedDraftRes.body.id;

    // 1. Anonymous callers -> 401 UNAUTHORIZED across :8080 and :3000
    for (const [originLabel, baseUrl] of [
      [':8080', BACKEND_BASE_URL],
      [':3000', FRONTEND_BASE_URL]
    ]) {
      const anonResults = await Promise.all([
        http.post(`${baseUrl}/api/v1/cvs/${cand1BackendCvId}/ai-write`, { section: 'SUMMARY' }),
        http.get(`${baseUrl}/api/v1/cvs/${cand1BackendCvId}/ai-drafts`),
        http.post(`${baseUrl}/api/v1/ai-drafts/${probeDraftId}/accept`, {}),
        http.post(`${baseUrl}/api/v1/ai-drafts/${probeDraftId}/discard`, {})
      ]);
      for (const res of anonResults) {
        assertErrorContract(res, 401, 'UNAUTHORIZED', `${originLabel} anonymous AI-02`);
      }
    }

    // 2. hr1 (mustChangePassword=true) -> 403 MUST_CHANGE_PASSWORD
    const hr1Headers = authHeaders(hr1Auth.token);
    const hr1Results = await Promise.all([
      http.post(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-write`, { section: 'SUMMARY' }, { headers: hr1Headers }),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-drafts`, { headers: hr1Headers }),
      http.post(`${BACKEND_BASE_URL}/api/v1/ai-drafts/${probeDraftId}/accept`, {}, { headers: hr1Headers }),
      http.post(`${BACKEND_BASE_URL}/api/v1/ai-drafts/${probeDraftId}/discard`, {}, { headers: hr1Headers })
    ]);
    for (const res of hr1Results) {
      assertErrorContract(res, 403, 'MUST_CHANGE_PASSWORD', 'hr1 AI-02');
    }

    // 3. Non-CANDIDATE roles (hr2, staff1, mentor1, admin1) -> 403 FORBIDDEN
    await Promise.all(
      [
        ['HR(hr2)', hr2Auth],
        ['STAFF(staff1)', staff1Auth],
        ['MENTOR(mentor1)', mentor1Auth],
        ['ADMIN(admin1)', admin1Auth]
      ].map(async ([roleLabel, actor]) => {
        const headers = authHeaders(actor.token);
        const results = await Promise.all([
          http.post(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-write`, { section: 'SUMMARY' }, { headers }),
          http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-drafts`, { headers }),
          http.post(`${BACKEND_BASE_URL}/api/v1/ai-drafts/${probeDraftId}/accept`, {}, { headers }),
          http.post(`${BACKEND_BASE_URL}/api/v1/ai-drafts/${probeDraftId}/discard`, {}, { headers })
        ]);
        for (const res of results) {
          assertErrorContract(res, 403, 'FORBIDDEN', `${roleLabel} AI-02`);
        }
      })
    );

    // 4. Cross-candidate IDOR (candidate2 targeting candidate1's CV/draft) -> 404 NOT_FOUND
    const cand2Headers = authHeaders(candidate2Auth.token);
    const idorResults = await Promise.all([
      http.post(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-write`, { section: 'SUMMARY' }, { headers: cand2Headers }),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-drafts`, { headers: cand2Headers }),
      http.post(`${BACKEND_BASE_URL}/api/v1/ai-drafts/${probeDraftId}/accept`, {}, { headers: cand2Headers }),
      http.post(`${BACKEND_BASE_URL}/api/v1/ai-drafts/${probeDraftId}/discard`, {}, { headers: cand2Headers })
    ]);
    for (const res of idorResults) {
      assertErrorContract(res, 404, 'NOT_FOUND', 'Cross-candidate AI-02 IDOR');
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-AI02-02: Section/project validation & closed/draft JD (11, 12) vs open JD (4)
  // --------------------------------------------------------------------------
  it('TC-T1-AI02-02: Should reject invalid section/project combinations (400), missing/closed JDs (404), and accept open JD jobId=4', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');
    const cand1Headers = authHeaders(candidate1Auth.token);

    const badPayloads = [
      ['invalid section SKILLS', { section: 'SKILLS' }],
      ['blank section', { section: '   ' }],
      ['SUMMARY with projectId', { section: 'SUMMARY', projectId: originalPersonalProject.id }],
      ['PROJECT without projectId', { section: 'PROJECT' }]
    ];
    for (const [label, payload] of badPayloads) {
      const res = await http.post(
        `${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-write`,
        payload,
        { headers: cand1Headers }
      );
      assertErrorContract(res, 400, 'VALIDATION_ERROR', label);
    }

    const notFoundPayloads = [
      ['unknown projectId', { section: 'PROJECT', projectId: 999999 }],
      ['foreign projectId', { section: 'PROJECT', projectId: cand2ProjectId }],
      ['draft JD jobId=11', { section: 'SUMMARY', jobId: 11 }],
      ['expired JD jobId=12', { section: 'SUMMARY', jobId: 12 }]
    ];
    for (const [label, payload] of notFoundPayloads) {
      const res = await http.post(
        `${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-write`,
        payload,
        { headers: cand1Headers }
      );
      assertErrorContract(res, 404, 'NOT_FOUND', label);
    }

    const openJdRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-write`,
      { section: 'SUMMARY', jobId: 4 },
      { headers: cand1Headers }
    );
    assert.strictEqual(openJdRes.status, 201, `Expected 201 for open JD jobId=4, got ${openJdRes.status} (${openJdRes.rawText})`);
    assert.strictEqual(openJdRes.body.targetJobId, 4);
    assert.strictEqual(openJdRes.body.status, 'DRAFT');
  });

  // --------------------------------------------------------------------------
  // TC-T1-AI02-03: SUMMARY mock draft, verified-only anti-fabrication, accept -> CV/PDF, 409 replay
  // --------------------------------------------------------------------------
  it('TC-T1-AI02-03: Should generate SUMMARY draft using verified-only facts, warn Kubernetes/30, update profile/CV/PDF on accept, and reject replay with 409', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');
    const cand1Headers = authHeaders(candidate1Auth.token);
    const cand2Headers = authHeaders(candidate2Auth.token);

    const writeRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-write`,
      { section: 'SUMMARY' },
      { headers: cand1Headers }
    );
    assert.strictEqual(writeRes.status, 201, `SUMMARY ai-write failed: ${writeRes.status} (${writeRes.rawText})`);
    const draft = writeRes.body;

    assert.strictEqual(draft.cvId, cand1BackendCvId);
    assert.strictEqual(draft.section, 'SUMMARY');
    assert.strictEqual(draft.projectId, null);
    assert.strictEqual(draft.status, 'DRAFT');
    assert.strictEqual(draft.currentText, originalCand1Profile.summary);
    assert.ok(draft.output.includes('Java') && draft.output.includes('Spring Boot'), 'Output must reflect mock CV text');
    assert.ok(draft.output.includes('Kubernetes') && draft.output.includes('30%'));
    assert.strictEqual(EMOJI_REGEX.test(draft.output), false, 'AI draft output must contain zero emoji');

    // Zero PII leaked into AI output
    for (const pii of [originalCand1Profile.email, originalCand1Profile.phone, originalCand1Profile.fullName]) {
      assert.ok(!draft.output.includes(pii), `AI output must not leak PII (${pii})`);
    }

    // candidate1 has Java, Spring Boot, SQL verified -> only Kubernetes & 30 are warned
    const warningPairs = (draft.warnings || []).map((w) => `${w.kind}:${w.value}`);
    assert.ok(warningPairs.includes('UNSUPPORTED_CLAIM:Kubernetes'), `Expected UNSUPPORTED_CLAIM:Kubernetes, got ${warningPairs.join(', ')}`);
    assert.ok(warningPairs.includes('NUMERIC_CLAIM:30'), `Expected NUMERIC_CLAIM:30, got ${warningPairs.join(', ')}`);
    assert.strictEqual(
      warningPairs.includes('UNSUPPORTED_CLAIM:Spring Boot'),
      false,
      'Verified Spring Boot must not trigger warning for candidate1'
    );

    // Self-declared exclusion proof (opaque-box HTTP): candidate2 has SPRING_BOOT & SQL self-declared ONLY in V48,
    // so AI-02 must exclude them from verified input and flag "Spring Boot" as UNSUPPORTED_CLAIM.
    const cand2WriteRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/cvs/${cand2CvId}/ai-write`,
      { section: 'SUMMARY' },
      { headers: cand2Headers }
    );
    assert.strictEqual(cand2WriteRes.status, 201, `candidate2 SUMMARY ai-write failed: ${cand2WriteRes.rawText}`);
    const cand2WarningPairs = (cand2WriteRes.body.warnings || []).map((w) => `${w.kind}:${w.value}`);
    assert.ok(
      cand2WarningPairs.includes('UNSUPPORTED_CLAIM:Spring Boot'),
      `Self-declared-only Spring Boot must be warned for candidate2, got ${cand2WarningPairs.join(', ')}`
    );
    assert.ok(cand2WarningPairs.includes('UNSUPPORTED_CLAIM:Kubernetes'));
    assert.ok(cand2WarningPairs.includes('NUMERIC_CLAIM:30'));

    // Optional DB verification of input_snapshot when docker exec psql is reachable
    if (postgresAvailable) {
      const rawSnapshot = await queryPostgresScalar(
        `SELECT input_snapshot::text FROM ai_drafts WHERE id = ${Number(draft.id)};`
      );
      const snapshotJson = JSON.parse(rawSnapshot);
      const skills = snapshotJson?.snapshot?.skills || [];
      assert.ok(skills.length > 0, 'input_snapshot must contain verified skills');
      assert.ok(skills.every((s) => s.verified === true), 'Every skill in input_snapshot must be verified=true');
      const codes = skills.map((s) => s.code);
      assert.ok(codes.includes('JAVA'), 'candidate1 snapshot must include JAVA');
      assert.strictEqual(codes.includes('COMMUNICATION'), false, 'Self-declared COMMUNICATION must be excluded');
      assert.strictEqual(codes.includes('ENGLISH'), false, 'Self-declared ENGLISH must be excluded');
    }

    // Profile and CV preview remain unchanged prior to accept
    const [profileBeforeRes, previewBeforeRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me`, { headers: cand1Headers }),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/preview`, { headers: cand1Headers })
    ]);
    assert.strictEqual(profileBeforeRes.body.summary, originalCand1Profile.summary);
    assert.strictEqual(previewBeforeRes.body.summary, originalCand1Profile.summary);

    // Accept via :3000 proxy -> 200 ACCEPTED and updates profile, CV preview, and PDF export
    const acceptRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/ai-drafts/${draft.id}/accept`,
      {},
      { headers: cand1Headers }
    );
    assert.strictEqual(acceptRes.status, 200, `Accept SUMMARY draft failed: ${acceptRes.status} (${acceptRes.rawText})`);
    assert.strictEqual(acceptRes.body.status, 'ACCEPTED');

    const [profileAfterRes, previewAfterRes, pdfAfterRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me`, { headers: cand1Headers }),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/preview`, { headers: cand1Headers }),
      http.getBuffer(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/pdf`, {
        headers: cand1Headers,
        timeoutMs: 8000
      })
    ]);
    assert.strictEqual(profileAfterRes.body.summary, draft.output);
    assert.strictEqual(previewAfterRes.body.summary, draft.output);
    assertValidPdfResponse(pdfAfterRes, 'GET /api/v1/cvs/{id}/pdf after SUMMARY accept');

    // Second accept or discard on resolved draft -> 409 AI_DRAFT_ALREADY_RESOLVED
    const [replayAcceptRes, replayDiscardRes] = await Promise.all([
      http.post(`${BACKEND_BASE_URL}/api/v1/ai-drafts/${draft.id}/accept`, {}, { headers: cand1Headers }),
      http.post(`${BACKEND_BASE_URL}/api/v1/ai-drafts/${draft.id}/discard`, {}, { headers: cand1Headers })
    ]);
    assertErrorContract(replayAcceptRes, 409, 'AI_DRAFT_ALREADY_RESOLVED', 'Replay accept');
    assertErrorContract(replayDiscardRes, 409, 'AI_DRAFT_ALREADY_RESOLVED', 'Discard after accept');
  });

  // --------------------------------------------------------------------------
  // TC-T1-AI02-04: PROJECT draft discard (unchanged) & accept (updates description only)
  // --------------------------------------------------------------------------
  it('TC-T1-AI02-04: Should keep PROJECT description unchanged on discard (409 on replay) and update only description on accept', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');
    const cand1Headers = authHeaders(candidate1Auth.token);

    // 1. Discard flow
    const draft1Res = await http.post(
      `${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-write`,
      { section: 'PROJECT', projectId: originalPersonalProject.id },
      { headers: cand1Headers }
    );
    assert.strictEqual(draft1Res.status, 201, `PROJECT ai-write #1 failed: ${draft1Res.rawText}`);
    const draft1 = draft1Res.body;
    assert.strictEqual(draft1.section, 'PROJECT');
    assert.strictEqual(draft1.projectId, originalPersonalProject.id);
    assert.strictEqual(draft1.currentText, originalPersonalProject.description);
    assert.ok(draft1.warnings.some((w) => w.kind === 'UNSUPPORTED_CLAIM' && w.value === 'Kubernetes'));
    assert.ok(draft1.warnings.some((w) => w.kind === 'NUMERIC_CLAIM' && w.value === '30'));

    const discardRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/ai-drafts/${draft1.id}/discard`,
      {},
      { headers: cand1Headers }
    );
    assert.strictEqual(discardRes.status, 200, `Discard PROJECT draft failed: ${discardRes.rawText}`);
    assert.strictEqual(discardRes.body.status, 'DISCARDED');

    const portfolioAfterDiscard = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/portfolio`, {
      headers: cand1Headers
    });
    assert.strictEqual(portfolioAfterDiscard.status, 200);
    const projectAfterDiscard = portfolioAfterDiscard.body.find((p) => p.id === originalPersonalProject.id);
    assert.strictEqual(
      projectAfterDiscard?.description,
      originalPersonalProject.description,
      'Discarding PROJECT draft must leave project description untouched'
    );

    const acceptAfterDiscard = await http.post(
      `${BACKEND_BASE_URL}/api/v1/ai-drafts/${draft1.id}/accept`,
      {},
      { headers: cand1Headers }
    );
    assertErrorContract(acceptAfterDiscard, 409, 'AI_DRAFT_ALREADY_RESOLVED', 'Accept after discard');

    // 2. Accept flow -> updates description only, keeps name & techStack intact
    const draft2Res = await http.post(
      `${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-write`,
      { section: 'PROJECT', projectId: originalPersonalProject.id },
      { headers: cand1Headers }
    );
    assert.strictEqual(draft2Res.status, 201, `PROJECT ai-write #2 failed: ${draft2Res.rawText}`);
    const draft2 = draft2Res.body;

    const acceptProjRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/ai-drafts/${draft2.id}/accept`,
      {},
      { headers: cand1Headers }
    );
    assert.strictEqual(acceptProjRes.status, 200, `Accept PROJECT draft failed: ${acceptProjRes.rawText}`);
    assert.strictEqual(acceptProjRes.body.status, 'ACCEPTED');

    const portfolioAfterAccept = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/portfolio`, {
      headers: cand1Headers
    });
    assert.strictEqual(portfolioAfterAccept.status, 200);
    const projectAfterAccept = portfolioAfterAccept.body.find((p) => p.id === originalPersonalProject.id);
    assert.strictEqual(projectAfterAccept?.description, draft2.output);
    assert.strictEqual(projectAfterAccept?.name, originalPersonalProject.name);
    assert.strictEqual(projectAfterAccept?.techStack, originalPersonalProject.techStack);
  });

  // --------------------------------------------------------------------------
  // TC-T1-AI02-05: Draft history pagination & V56 seed preservation
  // --------------------------------------------------------------------------
  it('TC-T1-AI02-05: Should paginate draft history newest-first including V56 seed rows and reject invalid pagination (400)', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');
    const cand1Headers = authHeaders(candidate1Auth.token);

    // V56 seeded DISCARDED PROJECT draft on candidate1's frontend CV
    const frontendHistoryRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/cvs/${cand1FrontendCvId}/ai-drafts?page=1&size=20`,
      { headers: cand1Headers }
    );
    assert.strictEqual(frontendHistoryRes.status, 200);
    assert.ok(frontendHistoryRes.body.totalItems >= 1, 'V56 must seed at least 1 draft on frontend CV');
    assert.ok(
      frontendHistoryRes.body.items.some((item) => item.section === 'PROJECT' && item.status === 'DISCARDED'),
      'V56 frontend CV history must retain seeded DISCARDED PROJECT draft'
    );

    // Parity across :8080 and :3000 on page 1
    const [page1Direct, page1Proxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-drafts?page=1&size=2`, {
        headers: cand1Headers
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-drafts?page=1&size=2`, {
        headers: cand1Headers
      })
    ]);
    assert.strictEqual(page1Direct.status, 200);
    assert.strictEqual(page1Proxy.status, 200);
    assert.deepStrictEqual(page1Direct.body, page1Proxy.body, 'History page 1 must match across :8080 and :3000');

    const totalItems = page1Direct.body.totalItems;
    const totalPages = page1Direct.body.totalPages;
    assert.ok(totalItems >= 6, `Expected >= 6 drafts on backend CV (V56 + E2E drafts), got ${totalItems}`);
    assert.strictEqual(totalPages, Math.ceil(totalItems / 2));
    assert.strictEqual(page1Direct.body.page, 1);
    assert.strictEqual(page1Direct.body.size, 2);
    assert.strictEqual(page1Direct.body.items.length, 2);

    // Traverse all pages and assert disjoint ordering + all three statuses present
    const allItems = [...page1Direct.body.items];
    for (let page = 2; page <= totalPages; page++) {
      const pageRes = await http.get(
        `${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-drafts?page=${page}&size=2`,
        { headers: cand1Headers }
      );
      assert.strictEqual(pageRes.status, 200);
      assert.strictEqual(pageRes.body.page, page);
      allItems.push(...pageRes.body.items);
    }

    assert.strictEqual(allItems.length, totalItems, 'Paginated traversal must return exact totalItems');
    const uniqueIds = new Set(allItems.map((item) => item.id));
    assert.strictEqual(uniqueIds.size, totalItems, 'Paginated pages must not duplicate or skip drafts');

    for (let i = 1; i < allItems.length; i++) {
      const prevTime = Date.parse(allItems[i - 1].createdAt);
      const currTime = Date.parse(allItems[i].createdAt);
      assert.ok(
        prevTime > currTime || (prevTime === currTime && allItems[i - 1].id > allItems[i].id),
        'History must be sorted newest-first (createdAt DESC, id DESC)'
      );
    }

    const statuses = new Set(allItems.map((item) => item.status));
    assert.ok(statuses.has('DRAFT'), 'History must include DRAFT entries');
    assert.ok(statuses.has('ACCEPTED'), 'History must include ACCEPTED entries');
    assert.ok(statuses.has('DISCARDED'), 'History must include DISCARDED entries');

    // Invalid pagination bounds -> 400 VALIDATION_ERROR
    for (const badQuery of ['page=0', 'size=0', 'size=101']) {
      const badRes = await http.get(
        `${BACKEND_BASE_URL}/api/v1/cvs/${cand1BackendCvId}/ai-drafts?${badQuery}`,
        { headers: cand1Headers }
      );
      assertErrorContract(badRes, 400, 'VALIDATION_ERROR', `History pagination [${badQuery}]`);
    }
  });
});
