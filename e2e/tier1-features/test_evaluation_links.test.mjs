// Tier 1: Feature Coverage — TT-04 Mentor IOC Evaluation Links from lms-pm (Opaque-Box)
// Verifies X-Service-Key security (401/405), >=32-byte URL-safe token + SHA-256 hash-only DB storage,
// 1-char tampered token (404), expired link (410 EVALUATION_LINK_EXPIRED), on-demand MENTOR provisioning,
// concurrent link opens creating single user & DRAFT evaluation, SUBMITTED read-only reopen + 409 PUT lock,
// Nginx :3000 SPA /evaluate/:token parity, and live execution of mock/send-evaluation-links.js.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import {
  BACKEND_BASE_URL,
  FRONTEND_BASE_URL,
  SERVICE_KEY,
  isReachable
} from '../config.mjs';
import { http } from '../helpers/http-client.mjs';
import {
  DEV_SEED_PASSWORD,
  VIETNAMESE_DIACRITIC_REGEX,
  EMOJI_REGEX,
  authHeaders,
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);

const BATCH_09 = 'IOC-JB-2026-09';
const MENTOR1_EMAIL = 'mentor1@rikkeijobs.test';
const MENTOR2_EMAIL = 'mentor2@rikkeijobs.test';
const MENTOR_IOC_EMAIL = 'mentor-ioc@rikkei.edu.vn';

async function execPostgres(sql) {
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

function assertErrorContract(res, expectedStatus, expectedCode, label) {
  assert.strictEqual(
    res.status,
    expectedStatus,
    `${label}: expected HTTP ${expectedStatus}, got ${res.status} (${res.rawText})`
  );
  assertUnifiedErrorResponse(res);
  if (expectedCode) {
    assert.strictEqual(
      res.body.code,
      expectedCode,
      `${label}: expected code ${expectedCode}, got ${res.body.code}`
    );
  }
  assert.ok(
    VIETNAMESE_DIACRITIC_REGEX.test(res.body.message),
    `${label}: error message must have Vietnamese diacritics, got "${res.body.message}"`
  );
  assert.strictEqual(
    EMOJI_REGEX.test(res.body.message),
    false,
    `${label}: error message must contain zero emoji`
  );
}

function extractTokenFromUrl(url) {
  const parsed = new URL(url);
  const prefix = '/evaluate/';
  assert.ok(parsed.pathname.startsWith(prefix), `Unexpected evaluation URL pathname "${parsed.pathname}"`);
  return parsed.pathname.slice(prefix.length);
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

describe('Tier 1: TT-04 Mentor Evaluation Links from lms-pm (Opaque-Box)', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let postgresAvailable = false;

  const trackedTokenHashes = [];
  const trackedEvaluationIds = [];
  const trackedProvisionedUserIds = [];

  async function cleanupTrackedRecords() {
    if (!postgresAvailable) return;
    if (trackedTokenHashes.length > 0) {
      const escaped = trackedTokenHashes.map((h) => `'${h.replace(/'/g, "''")}'`).join(',');
      await execPostgres(`DELETE FROM evaluation_links WHERE token_hash IN (${escaped});`);
      trackedTokenHashes.length = 0;
    }
    if (trackedEvaluationIds.length > 0) {
      const ids = [...new Set(trackedEvaluationIds.filter((id) => Number.isInteger(id) && id > 3))];
      if (ids.length > 0) {
        const evalIdTexts = ids.map((id) => `'${id}'`).join(',');
        await execPostgres(
          `DELETE FROM skill_evidences WHERE source = 'MENTOR' AND source_ref IN (${evalIdTexts});`
        );
        await execPostgres(`DELETE FROM evaluations WHERE id IN (${ids.join(',')});`);
      }
      trackedEvaluationIds.length = 0;
    }
    if (trackedProvisionedUserIds.length > 0) {
      const userIds = [...new Set(trackedProvisionedUserIds.filter((id) => Number.isInteger(id) && id > 9))];
      if (userIds.length > 0) {
        await execPostgres(`DELETE FROM users WHERE id IN (${userIds.join(',')});`);
      }
      trackedProvisionedUserIds.length = 0;
    }
  }

  before(async () => {
    [backendOnline, frontendOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL)
    ]);

    try {
      const probe = await execPostgres('SELECT 1;');
      postgresAvailable = probe === '1';
    } catch {
      postgresAvailable = false;
    }
  });

  after(async () => {
    await cleanupTrackedRecords();
  });

  it('TC-T1-TT04-01: Should reject missing/wrong/blank X-Service-Key with 401 INVALID_SERVICE_KEY and GET with 405', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const payload = {
      mentorEmail: MENTOR1_EMAIL,
      lmsUserId: 'lms-sv-001',
      batchId: BATCH_09
    };

    const [missingDirect, missingProxy, wrongKey, blankKey, getMethod] = await Promise.all([
      http.post(`${BACKEND_BASE_URL}/api/v1/integrations/pm/evaluation-links`, payload),
      http.post(`${FRONTEND_BASE_URL}/api/v1/integrations/pm/evaluation-links`, payload),
      http.post(`${BACKEND_BASE_URL}/api/v1/integrations/pm/evaluation-links`, payload, {
        headers: { 'X-Service-Key': 'wrong-service-key' }
      }),
      http.post(`${BACKEND_BASE_URL}/api/v1/integrations/pm/evaluation-links`, payload, {
        headers: { 'X-Service-Key': '   ' }
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/integrations/pm/evaluation-links`, {
        headers: { 'X-Service-Key': SERVICE_KEY }
      })
    ]);

    assertErrorContract(missingDirect, 401, 'INVALID_SERVICE_KEY', ':8080 missing X-Service-Key');
    assertErrorContract(missingProxy, 401, 'INVALID_SERVICE_KEY', ':3000 missing X-Service-Key');
    assertErrorContract(wrongKey, 401, 'INVALID_SERVICE_KEY', 'wrong X-Service-Key');
    assertErrorContract(blankKey, 401, 'INVALID_SERVICE_KEY', 'blank X-Service-Key');
    assert.strictEqual(getMethod.status, 405, `GET /evaluation-links expected 405, got ${getMethod.status}`);
  });

  it('TC-T1-TT04-02: Should issue >=43-char URL-safe tokens for mentor1/lms-sv-001 & mentor-ioc/lms-sv-003 and store only 64-char SHA-256 token_hash in DB', async () => {
    assert.ok(backendOnline && frontendOnline && postgresAvailable, 'Backend, frontend proxy, and Postgres must be reachable');

    const [m1Res, mIocRes] = await Promise.all([
      http.post(
        `${BACKEND_BASE_URL}/api/v1/integrations/pm/evaluation-links`,
        { mentorEmail: MENTOR1_EMAIL, lmsUserId: 'lms-sv-001', batchId: BATCH_09 },
        { headers: { 'X-Service-Key': SERVICE_KEY } }
      ),
      http.post(
        `${FRONTEND_BASE_URL}/api/v1/integrations/pm/evaluation-links`,
        { mentorEmail: MENTOR_IOC_EMAIL, lmsUserId: 'lms-sv-003', batchId: BATCH_09 },
        { headers: { 'X-Service-Key': SERVICE_KEY } }
      )
    ]);

    assert.strictEqual(m1Res.status, 201, `Create link for mentor1 failed: ${m1Res.rawText}`);
    assert.strictEqual(mIocRes.status, 201, `Create link for mentor-ioc failed: ${mIocRes.rawText}`);

    for (const [label, res, expectedEmail] of [
      ['mentor1/lms-sv-001', m1Res, MENTOR1_EMAIL],
      ['mentor-ioc/lms-sv-003', mIocRes, MENTOR_IOC_EMAIL]
    ]) {
      const url = res.body?.url;
      assert.strictEqual(typeof url, 'string', `${label}: response must include url`);
      const token = extractTokenFromUrl(url);
      assert.ok(token.length >= 43, `${label}: >=32-byte Base64URL token must be >=43 chars, got ${token.length}`);
      assert.match(token, /^[A-Za-z0-9_-]+$/, `${label}: token must be URL-safe`);

      const tokenHash = sha256Hex(token);
      trackedTokenHashes.push(tokenHash);
      assert.strictEqual(tokenHash.length, 64);

      const dbRow = await execPostgres(
        `SELECT token_hash || '|' || mentor_email || '|' || batch_id FROM evaluation_links WHERE token_hash = '${tokenHash}';`
      );
      assert.strictEqual(dbRow, `${tokenHash}|${expectedEmail}|${BATCH_09}`, `${label}: DB must store SHA-256 token_hash`);

      const rawTokenMatches = await execPostgres(
        `SELECT count(*) FROM evaluation_links WHERE token_hash = '${token}';`
      );
      assert.strictEqual(rawTokenMatches, '0', `${label}: raw token must never be stored in DB`);
    }
  });

  it('TC-T1-TT04-03: Should return 404 on 1-char tampered token and 410 EVALUATION_LINK_EXPIRED on expired link', async () => {
    assert.ok(backendOnline && frontendOnline && postgresAvailable, 'Backend, frontend proxy, and Postgres must be reachable');

    const createRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/integrations/pm/evaluation-links`,
      { mentorEmail: MENTOR_IOC_EMAIL, lmsUserId: 'lms-sv-003', batchId: BATCH_09 },
      { headers: { 'X-Service-Key': SERVICE_KEY } }
    );
    assert.strictEqual(createRes.status, 201, `Create link failed: ${createRes.rawText}`);

    const token = extractTokenFromUrl(createRes.body.url);
    const tokenHash = sha256Hex(token);
    trackedTokenHashes.push(tokenHash);

    // Flip 1 character of the token -> 404 NOT_FOUND
    const lastChar = token.slice(-1);
    const replacementChar = lastChar === 'A' ? 'B' : 'A';
    const tamperedToken = token.slice(0, -1) + replacementChar;
    assert.notStrictEqual(tamperedToken, token);

    const [tamperedDirect, tamperedProxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/evaluate/${tamperedToken}`),
      http.get(`${FRONTEND_BASE_URL}/api/v1/evaluate/${tamperedToken}`)
    ]);
    assertErrorContract(tamperedDirect, 404, 'NOT_FOUND', ':8080 1-char tampered token');
    assertErrorContract(tamperedProxy, 404, 'NOT_FOUND', ':3000 1-char tampered token');

    // Expire link in DB -> 410 EVALUATION_LINK_EXPIRED
    await execPostgres(
      `UPDATE evaluation_links SET expires_at = NOW() - INTERVAL '1 minute' WHERE token_hash = '${tokenHash}';`
    );

    const [expiredDirect, expiredProxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/evaluate/${token}`),
      http.get(`${FRONTEND_BASE_URL}/api/v1/evaluate/${token}`)
    ]);
    assertErrorContract(expiredDirect, 410, 'EVALUATION_LINK_EXPIRED', ':8080 expired evaluation link');
    assertErrorContract(expiredProxy, 410, 'EVALUATION_LINK_EXPIRED', ':3000 expired evaluation link');
  });

  it('TC-T1-TT04-04: Should provision MENTOR user on demand, issue MENTOR JWT, and handle parallel link opens atomically with same DRAFT evaluationId', async () => {
    assert.ok(backendOnline && frontendOnline && postgresAvailable, 'Backend, frontend proxy, and Postgres must be reachable');

    const createRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/integrations/pm/evaluation-links`,
      { mentorEmail: MENTOR_IOC_EMAIL, lmsUserId: 'lms-sv-003', batchId: BATCH_09 },
      { headers: { 'X-Service-Key': SERVICE_KEY } }
    );
    assert.strictEqual(createRes.status, 201, `Create link failed: ${createRes.rawText}`);

    const token = extractTokenFromUrl(createRes.body.url);
    trackedTokenHashes.push(sha256Hex(token));

    // Concurrent parallel opens of a brand-new mentor link -> both 200 OK with same evaluationId & user.id
    const [open1, open2] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/evaluate/${token}`),
      http.get(`${FRONTEND_BASE_URL}/api/v1/evaluate/${token}`)
    ]);

    assert.strictEqual(open1.status, 200, `First parallel open failed: ${open1.rawText}`);
    assert.strictEqual(open2.status, 200, `Second parallel open failed: ${open2.rawText}`);

    assert.strictEqual(open1.body.status, 'DRAFT');
    assert.strictEqual(open2.body.status, 'DRAFT');
    assert.strictEqual(open1.body.readOnly, false);
    assert.strictEqual(open2.body.readOnly, false);

    assert.strictEqual(typeof open1.body.evaluationId, 'number');
    assert.strictEqual(open1.body.evaluationId, open2.body.evaluationId, 'Parallel opens must return identical evaluationId');
    trackedEvaluationIds.push(open1.body.evaluationId);

    assert.strictEqual(open1.body.user?.email, MENTOR_IOC_EMAIL);
    assert.strictEqual(open1.body.user?.role, 'MENTOR');
    assert.strictEqual(open1.body.user?.id, open2.body.user?.id, 'Parallel opens must provision 1 MENTOR user');
    if (typeof open1.body.user?.id === 'number') {
      trackedProvisionedUserIds.push(open1.body.user.id);
    }

    assert.ok(typeof open1.body.accessToken === 'string' && open1.body.accessToken.length > 20);
    const meRes = await http.get(`${BACKEND_BASE_URL}/api/v1/auth/me`, {
      headers: authHeaders(open1.body.accessToken)
    });
    assert.strictEqual(meRes.status, 200, `Issued MENTOR JWT /auth/me failed: ${meRes.rawText}`);
    assert.strictEqual(meRes.body?.role, 'MENTOR');
    assert.strictEqual(meRes.body?.email, MENTOR_IOC_EMAIL);
  });

  it('TC-T1-TT04-05: Should return SUBMITTED readOnly=true & 409 PUT lock after submit, serve SPA /evaluate/:token, and run mock/send-evaluation-links.js live', async () => {
    assert.ok(backendOnline && frontendOnline && postgresAvailable, 'Backend, frontend proxy, and Postgres must be reachable');

    // 1. Issue and open link for (mentor-ioc, lms-sv-003, IOC-JB-2026-09)
    const createRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/integrations/pm/evaluation-links`,
      { mentorEmail: MENTOR_IOC_EMAIL, lmsUserId: 'lms-sv-003', batchId: BATCH_09 },
      { headers: { 'X-Service-Key': SERVICE_KEY } }
    );
    assert.strictEqual(createRes.status, 201);
    const token = extractTokenFromUrl(createRes.body.url);
    trackedTokenHashes.push(sha256Hex(token));

    const openRes = await http.get(`${BACKEND_BASE_URL}/api/v1/evaluate/${token}`);
    assert.strictEqual(openRes.status, 200);
    const { accessToken, evaluationId } = openRes.body;
    trackedEvaluationIds.push(evaluationId);
    if (typeof openRes.body.user?.id === 'number') {
      trackedProvisionedUserIds.push(openRes.body.user.id);
    }

    const mentorHeaders = authHeaders(accessToken);

    // 2. Load evaluation to discover templateCriteria, complete all criteria, and submit
    const detailRes = await http.get(`${BACKEND_BASE_URL}/api/v1/evaluations/${evaluationId}`, {
      headers: mentorHeaders
    });
    assert.strictEqual(detailRes.status, 200, `GET /evaluations/${evaluationId} failed: ${detailRes.rawText}`);
    const criteria = detailRes.body?.templateCriteria || [];
    assert.ok(criteria.length >= 1, 'Evaluation must expose templateCriteria');

    const putRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/evaluations/${evaluationId}`,
      {
        overallComment: 'TT-04 E2E submitted mentor evaluation',
        scores: criteria.map((c) => ({
          criterionId: c.criterionId,
          score: 85,
          comment: 'Đạt yêu cầu thực tập IOC'
        }))
      },
      { headers: mentorHeaders }
    );
    assert.strictEqual(putRes.status, 200, `PUT /evaluations/${evaluationId} failed: ${putRes.rawText}`);

    const submitRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/evaluations/${evaluationId}/submit`,
      {},
      { headers: mentorHeaders }
    );
    assert.strictEqual(submitRes.status, 200, `POST /evaluations/${evaluationId}/submit failed: ${submitRes.rawText}`);

    const submittedDetailRes = await http.get(`${BACKEND_BASE_URL}/api/v1/evaluations/${evaluationId}`, {
      headers: mentorHeaders
    });
    assert.strictEqual(submittedDetailRes.status, 200);
    assert.strictEqual(submittedDetailRes.body?.status, 'SUBMITTED');

    // 3. Reopen same link -> status=SUBMITTED, readOnly=true; subsequent PUT -> 409 CONFLICT
    const [reopenDirect, reopenProxy, spaRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/evaluate/${token}`),
      http.get(`${FRONTEND_BASE_URL}/api/v1/evaluate/${token}`),
      http.get(`${FRONTEND_BASE_URL}/evaluate/${token}`)
    ]);
    assert.strictEqual(reopenDirect.status, 200);
    assert.strictEqual(reopenProxy.status, 200);
    assert.strictEqual(reopenDirect.body.evaluationId, evaluationId);
    assert.strictEqual(reopenDirect.body.status, 'SUBMITTED');
    assert.strictEqual(reopenDirect.body.readOnly, true);
    assert.strictEqual(reopenProxy.body.status, 'SUBMITTED');
    assert.strictEqual(reopenProxy.body.readOnly, true);

    assert.strictEqual(spaRes.status, 200, 'SPA route /evaluate/:token must return 200');
    assert.ok((spaRes.headers.get('content-type') || '').toLowerCase().includes('text/html'));
    assert.ok(spaRes.rawText.includes('id="root"'));

    const lockedPutRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/evaluations/${evaluationId}`,
      { overallComment: 'Must be rejected after submit', scores: [] },
      { headers: mentorHeaders }
    );
    assertErrorContract(lockedPutRes, 409, 'CONFLICT', 'PUT on SUBMITTED evaluation');

    // 4. Execute mock/send-evaluation-links.js live against backend
    const scriptPath = path.resolve(process.cwd(), 'mock', 'send-evaluation-links.js');
    const { stdout } = await execFileAsync('node', [scriptPath, BATCH_09], {
      timeout: 8000,
      env: {
        ...process.env,
        BACKEND_URL: BACKEND_BASE_URL,
        SERVICE_KEY
      }
    });
    assert.ok(
      stdout.includes('[Thành công] Link đánh giá cho lms-sv-001:'),
      `send-evaluation-links.js must print generated link for lms-sv-001, got:\n${stdout}`
    );
    const urlMatches = [...stdout.matchAll(/https?:\/\/\S+\/evaluate\/([A-Za-z0-9_-]+)/g)];
    assert.ok(urlMatches.length >= 1, `Expected at least 1 /evaluate/<token> URL in stdout, got:\n${stdout}`);
    for (const m of urlMatches) {
      assert.ok(m[1].length >= 43, `Expected token >= 43 chars, got ${m[1].length}`);
      trackedTokenHashes.push(sha256Hex(m[1]));
    }
  });

  it('TC-T1-TT04-06: Should resolve real-seed (mentor1, lms-sv-001, IOC-JB-2026-09) deterministically (legacy=1 or exact-match) AND pass candidate-summary + anti-IDOR', async () => {
    assert.ok(backendOnline && frontendOnline && postgresAvailable, 'Backend, frontend proxy, and Postgres must be reachable');

    const beforeEvalCount = Number(await execPostgres('SELECT COUNT(*) FROM evaluations;'));
    assert.ok(Number.isInteger(beforeEvalCount) && beforeEvalCount >= 1, `Expected valid evaluations count, got ${beforeEvalCount}`);

    // Order-independent check: if an exact IOC-JB-2026-09 evaluation already exists (e.g. from TC-T1-DG01-03),
    // Option B rule says exact wins over legacy; otherwise clean seeded legacy evaluationId=1 must win.
    const exactIdRaw = await execPostgres(
      `SELECT id FROM evaluations WHERE user_id = 1 AND mentor_id = 6 AND context = 'INTERNSHIP' AND batch_id = '${BATCH_09}' ORDER BY (status = 'SUBMITTED') DESC, id DESC LIMIT 1;`
    );
    const exactIdLine = exactIdRaw.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^\d+$/.test(l)).pop();
    const expectedEvalId = exactIdLine ? Number(exactIdLine) : 1;

    const createRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/integrations/pm/evaluation-links`,
      { mentorEmail: MENTOR1_EMAIL, lmsUserId: 'lms-sv-001', batchId: BATCH_09 },
      { headers: { 'X-Service-Key': SERVICE_KEY } }
    );
    assert.strictEqual(createRes.status, 201, `Create link failed: ${createRes.rawText}`);
    const token = extractTokenFromUrl(createRes.body.url);
    trackedTokenHashes.push(sha256Hex(token));

    const [resolveDirect, resolveProxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/evaluate/${token}`),
      http.get(`${FRONTEND_BASE_URL}/api/v1/evaluate/${token}`)
    ]);

    for (const [label, res] of [
      [':8080', resolveDirect],
      [':3000', resolveProxy]
    ]) {
      assert.strictEqual(res.status, 200, `${label} GET /evaluate/{token} failed: ${res.rawText}`);
      assert.strictEqual(
        res.body?.evaluationId,
        expectedEvalId,
        `${label} must resolve to ${exactIdLine ? `exact-match evaluationId=${expectedEvalId}` : 'legacy evaluationId=1'}`
      );
      assert.strictEqual(res.body?.status, 'SUBMITTED', `${label} status must be SUBMITTED`);
      assert.strictEqual(res.body?.readOnly, true, `${label} readOnly must be true`);
      assert.strictEqual(res.body?.batchId, BATCH_09, `${label} batchId must normalize to ${BATCH_09}`);
      assert.strictEqual(res.body?.user?.email, MENTOR1_EMAIL, `${label} user email mismatch`);
      assert.strictEqual(res.body?.user?.role, 'MENTOR', `${label} user role mismatch`);
      assert.ok(res.body?.accessToken, `${label} must include accessToken`);
    }

    const mentor1Headers = authHeaders(resolveDirect.body.accessToken);
    const eval1Res = await http.get(`${BACKEND_BASE_URL}/api/v1/evaluations/${expectedEvalId}`, {
      headers: mentor1Headers
    });
    assert.strictEqual(eval1Res.status, 200, `GET /evaluations/${expectedEvalId} failed: ${eval1Res.rawText}`);
    assert.strictEqual(
      eval1Res.body?.batchId,
      BATCH_09,
      `GET /evaluations/${expectedEvalId} must normalize batchId to IOC-JB-2026-09`
    );

    const summaryNormalizedRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks/candidate-summary?context=INTERNSHIP&userId=1&batchId=${encodeURIComponent(resolveDirect.body.batchId)}`,
      { headers: mentor1Headers }
    );
    assert.strictEqual(
      summaryNormalizedRes.status,
      200,
      `candidate-summary normalized batchId failed: ${summaryNormalizedRes.rawText}`
    );
    assert.ok(
      Array.isArray(summaryNormalizedRes.body?.internshipTasks) &&
        summaryNormalizedRes.body.internshipTasks.length > 0,
      'candidate-summary must include internshipTasks'
    );
    assert.ok(
      Array.isArray(summaryNormalizedRes.body?.skills) && summaryNormalizedRes.body.skills.length > 0,
      'candidate-summary must include skills'
    );

    const summaryLegacyRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks/candidate-summary?context=INTERNSHIP&userId=1&batchId=1`,
      { headers: mentor1Headers }
    );
    assert.strictEqual(
      summaryLegacyRes.status,
      200,
      `candidate-summary legacy batchId=1 for mentor1 failed: ${summaryLegacyRes.rawText}`
    );

    const mentor2LoginRes = await http.post(`${BACKEND_BASE_URL}/api/v1/auth/login`, {
      email: MENTOR2_EMAIL,
      password: DEV_SEED_PASSWORD
    });
    assert.strictEqual(mentor2LoginRes.status, 200, `mentor2 login failed: ${mentor2LoginRes.rawText}`);
    const mentor2IdorRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks/candidate-summary?context=INTERNSHIP&userId=1&batchId=1`,
      { headers: authHeaders(mentor2LoginRes.body.accessToken) }
    );
    assertErrorContract(mentor2IdorRes, 404, 'NOT_FOUND', 'mentor2 IDOR on legacy batchId=1');

    const afterEvalCount = Number(await execPostgres('SELECT COUNT(*) FROM evaluations;'));
    assert.strictEqual(
      afterEvalCount,
      beforeEvalCount,
      `evaluations table row count must NOT increase (before=${beforeEvalCount}, after=${afterEvalCount})`
    );
  });

  it('TC-T1-TT04-07: Should verify regular mentor flow (/mentor/evaluations?context=INTERNSHIP -> evaluations -> candidate-summary) and ephemeral legacy numeric batchId=777 resolution order-independently', async () => {
    assert.ok(backendOnline && frontendOnline && postgresAvailable, 'Backend, frontend proxy, and Postgres must be reachable');

    const loginRes = await http.post(`${BACKEND_BASE_URL}/api/v1/auth/login`, {
      email: MENTOR1_EMAIL,
      password: DEV_SEED_PASSWORD
    });
    assert.strictEqual(loginRes.status, 200, `mentor1 login failed: ${loginRes.rawText}`);
    const mentorHeaders = authHeaders(loginRes.body.accessToken);

    // 1. Seeded regular mentor flow regression (order-independent check for exact-match vs legacy id=1)
    const exactIdRaw = await execPostgres(
      `SELECT id FROM evaluations WHERE user_id = 1 AND mentor_id = 6 AND context = 'INTERNSHIP' AND batch_id = '${BATCH_09}' ORDER BY (status = 'SUBMITTED') DESC, id DESC LIMIT 1;`
    );
    const exactIdLine = exactIdRaw.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^\d+$/.test(l)).pop();
    const expectedEvalId = exactIdLine ? Number(exactIdLine) : 1;

    const [tasksRes, evalRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks?context=INTERNSHIP`, {
        headers: mentorHeaders
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/evaluations/${expectedEvalId}`, {
        headers: mentorHeaders
      })
    ]);
    assert.strictEqual(tasksRes.status, 200, `GET /mentor/evaluation-tasks failed: ${tasksRes.rawText}`);
    assert.strictEqual(evalRes.status, 200, `GET /evaluations/${expectedEvalId} failed: ${evalRes.rawText}`);
    assert.strictEqual(evalRes.body?.batchId, BATCH_09, `evaluations/${expectedEvalId} must return canonical IOC-JB-2026-09 batchId`);

    const evalObj = evalRes.body;
    const matchingTask = (tasksRes.body?.items || []).find(
      (item) => item.userId === evalObj.userId && item.batchId === evalObj.batchId
    );
    assert.ok(
      matchingTask,
      `Expected matching task item for (userId=${evalObj.userId}, batchId=${evalObj.batchId})`
    );
    assert.strictEqual(matchingTask.evaluationId, expectedEvalId);
    assert.strictEqual(matchingTask.status, 'SUBMITTED');
    assert.strictEqual(matchingTask.fullName, 'Nguyễn Văn An');
    assert.strictEqual(matchingTask.batchName, 'IOC Java Backend 09/2026');

    const summaryRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks/candidate-summary?context=INTERNSHIP&userId=${evalObj.userId}&batchId=${encodeURIComponent(evalObj.batchId)}`,
      { headers: mentorHeaders }
    );
    assert.strictEqual(summaryRes.status, 200, `candidate-summary failed: ${summaryRes.rawText}`);
    assert.ok(
      Array.isArray(summaryRes.body?.internshipTasks) && summaryRes.body.internshipTasks.length > 0,
      'Regular mentor candidate-summary must include internshipTasks'
    );
    assert.ok(
      Array.isArray(summaryRes.body?.skills) && summaryRes.body.skills.length > 0,
      'Regular mentor candidate-summary must include skills'
    );

    // 2. Deterministic ephemeral legacy numeric batchId='777' check on candidate2 (lms-sv-002) + mentor1
    const ephemeralBatch = `E2E-TT04-LEGACY-${crypto.randomBytes(4).toString('hex')}`;
    let ephemeralInternshipId = null;
    let ephemeralTaskId = null;
    let legacyEvalId = null;
    let ephemeralTokenHash = null;

    try {
      const rawInternId = await execPostgres(`
        INSERT INTO internships (user_id, batch_id, batch_name, mentor_email, start_date, end_date)
        VALUES (2, '${ephemeralBatch}', 'E2E Legacy Fallback Batch', '${MENTOR1_EMAIL}', DATE '2026-10-01', DATE '2026-12-31')
        RETURNING id;
      `);
      ephemeralInternshipId = Number(
        rawInternId.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^\d+$/.test(l)).pop()
      );
      assert.ok(Number.isInteger(ephemeralInternshipId) && ephemeralInternshipId > 0);

      const rawTaskId = await execPostgres(`
        INSERT INTO internship_tasks (internship_id, title, accepted_score, accepted_at)
        VALUES (${ephemeralInternshipId}, 'E2E Legacy Numeric Fallback Task', 9.0, TIMESTAMPTZ '2026-10-20T09:00:00Z')
        RETURNING id;
      `);
      ephemeralTaskId = Number(
        rawTaskId.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^\d+$/.test(l)).pop()
      );
      assert.ok(Number.isInteger(ephemeralTaskId) && ephemeralTaskId > 0);

      const rawEvalId = await execPostgres(`
        INSERT INTO evaluations (template_id, user_id, mentor_id, context, batch_id, interview_round_id, status, overall_comment, submitted_at, version)
        SELECT t.id, 2, 6, 'INTERNSHIP', '777', NULL, 'SUBMITTED', 'E2E deterministic legacy batch_id=777', NOW(), 0
        FROM evaluation_templates t
        WHERE t.context = 'INTERNSHIP' AND t.active = TRUE
        ORDER BY t.id ASC
        LIMIT 1
        RETURNING id;
      `);
      legacyEvalId = Number(
        rawEvalId.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^\d+$/.test(l)).pop()
      );
      assert.ok(Number.isInteger(legacyEvalId) && legacyEvalId > 0);

      const evalCountBeforeLink = Number(await execPostgres('SELECT COUNT(*) FROM evaluations;'));

      // 2a. evaluation-tasks maps legacy evaluation (evaluationId === legacyEvalId, status === SUBMITTED)
      const ephTasksRes = await http.get(`${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks?context=INTERNSHIP`, {
        headers: mentorHeaders
      });
      assert.strictEqual(ephTasksRes.status, 200);
      const ephTaskItem = (ephTasksRes.body?.items || []).find(
        (item) => item.userId === 2 && item.batchId === ephemeralBatch
      );
      assert.ok(ephTaskItem, `Expected evaluation-tasks item for candidate2 and ${ephemeralBatch}`);
      assert.strictEqual(ephTaskItem.evaluationId, legacyEvalId);
      assert.strictEqual(ephTaskItem.status, 'SUBMITTED');

      // 2b. POST evaluation-links -> GET /evaluate/{token} resolves legacyEvalId, SUBMITTED, readOnly=true, canonical batchId
      const linkCreateRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/integrations/pm/evaluation-links`,
        { mentorEmail: MENTOR1_EMAIL, lmsUserId: 'lms-sv-002', batchId: ephemeralBatch },
        { headers: { 'X-Service-Key': SERVICE_KEY } }
      );
      assert.strictEqual(linkCreateRes.status, 201, `Create ephemeral link failed: ${linkCreateRes.rawText}`);
      const ephToken = extractTokenFromUrl(linkCreateRes.body.url);
      ephemeralTokenHash = sha256Hex(ephToken);

      const ephResolveRes = await http.get(`${BACKEND_BASE_URL}/api/v1/evaluate/${ephToken}`);
      assert.strictEqual(ephResolveRes.status, 200, `GET /evaluate/{ephToken} failed: ${ephResolveRes.rawText}`);
      assert.strictEqual(ephResolveRes.body?.evaluationId, legacyEvalId);
      assert.strictEqual(ephResolveRes.body?.status, 'SUBMITTED');
      assert.strictEqual(ephResolveRes.body?.readOnly, true);
      assert.strictEqual(ephResolveRes.body?.batchId, ephemeralBatch);

      const evalCountAfterLink = Number(await execPostgres('SELECT COUNT(*) FROM evaluations;'));
      assert.strictEqual(evalCountAfterLink, evalCountBeforeLink, 'Opening legacy link must not insert duplicate evaluation');

      // 2c. GET /evaluations/{legacyEvalId} returns canonical batchId and candidate-summary returns 200
      const ephDetailRes = await http.get(`${BACKEND_BASE_URL}/api/v1/evaluations/${legacyEvalId}`, {
        headers: mentorHeaders
      });
      assert.strictEqual(ephDetailRes.status, 200);
      assert.strictEqual(ephDetailRes.body?.batchId, ephemeralBatch);

      const ephSummaryRes = await http.get(
        `${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks/candidate-summary?context=INTERNSHIP&userId=2&batchId=${encodeURIComponent(ephemeralBatch)}`,
        { headers: mentorHeaders }
      );
      assert.strictEqual(ephSummaryRes.status, 200, `Ephemeral candidate-summary failed: ${ephSummaryRes.rawText}`);
      assert.ok(Array.isArray(ephSummaryRes.body?.internshipTasks) && ephSummaryRes.body.internshipTasks.length >= 1);
    } finally {
      if (ephemeralTokenHash) {
        await execPostgres(`DELETE FROM evaluation_links WHERE token_hash = '${ephemeralTokenHash}';`);
      }
      if (legacyEvalId) {
        await execPostgres(`DELETE FROM evaluations WHERE id = ${legacyEvalId};`);
      }
      if (ephemeralTaskId) {
        await execPostgres(`DELETE FROM internship_tasks WHERE id = ${ephemeralTaskId};`);
      }
      if (ephemeralInternshipId) {
        await execPostgres(`DELETE FROM internships WHERE id = ${ephemeralInternshipId};`);
      }
    }
  });
});
