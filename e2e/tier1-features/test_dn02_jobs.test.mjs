// Tier 1: Feature Coverage — DN-02 HR Job Description Management & Skill Catalogue (T023295)
// Verifies GET /api/v1/skills, POST /api/v1/jobs (FULLTIME/PARTTIME/INTERNSHIP), PUT /api/v1/jobs/{id},
// PUT /api/v1/jobs/{id}/skills, submit validation (0 required skills, Asia/Ho_Chi_Minh past deadline,
// salaryMin > salaryMax, quantity < 1), cross-company anti-IDOR (404 byte-identical to 999999),
// APPROVED -> PENDING transitions (atomic PUT + standalone PUT /skills), PENDING/CLOSED 409 lock,
// GET /api/v1/companies/me/jobs pagination & filtering, and GET /api/v1/jobs/{id} owner vs non-owner visibility.
// All created jobs (id > 14) are strictly cleaned up via try/finally & after(); id <= 14 is never deleted.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);

const FUTURE_DEADLINE = '2027-12-31T23:59:59+07:00';
const PAST_DEADLINE = '2020-01-01T12:00:00+07:00';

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
      `${label}: expected code ${expectedCode}, got ${res.body.code} (${res.rawText})`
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

function buildJobPayload(overrides = {}) {
  return {
    title: `E2E DN02 JD ${crypto.randomBytes(4).toString('hex')}`,
    position: 'Java Backend Engineer',
    level: 'JUNIOR',
    type: 'FULLTIME',
    preferredBatch: null,
    durationWeeks: null,
    quantity: 2,
    city: 'Hà Nội',
    address: 'Tầng 21, Tòa nhà Handico',
    workMode: 'HYBRID',
    salaryMin: 15000000,
    salaryMax: 25000000,
    salaryRange: '15 - 25 triệu',
    deadline: FUTURE_DEADLINE,
    description: 'Phát triển dịch vụ backend bằng Spring Boot.',
    requirements: 'Thành thạo Java 25 và SQL.',
    benefits: 'Thưởng tháng 13 và bảo hiểm toàn diện.',
    ...overrides
  };
}

describe('Tier 1: DN-02 HR Job Description Management & Skill Catalogue (T023295)', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let postgresAvailable = false;

  let hr2 = null;
  let hr1 = null;
  let cand1 = null;
  let mentor1 = null;
  let staff1 = null;
  let admin1 = null;

  const createdJobIds = [];

  async function deleteCreatedJobs(idsToDelete) {
    if (!postgresAvailable) return;
    const safeIds = [...new Set(idsToDelete.filter((id) => Number.isInteger(id) && id > 14))];
    if (safeIds.length === 0) return;
    const joined = safeIds.join(',');
    await execPostgres(`DELETE FROM job_skills WHERE job_id IN (${joined});`);
    await execPostgres(`DELETE FROM jobs WHERE id IN (${joined});`);
  }

  async function createTrackedDraft(payloadOverrides = {}) {
    const res = await http.post(
      `${BACKEND_BASE_URL}/api/v1/jobs`,
      buildJobPayload(payloadOverrides),
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(res.status, 201, `Create DRAFT job failed: ${res.rawText}`);
    const id = res.body?.id;
    assert.ok(Number.isInteger(id) && id > 14, `Created job id must be > 14, got ${id}`);
    createdJobIds.push(id);
    return res.body;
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

    if (!backendOnline || !frontendOnline) return;

    [hr2, hr1, cand1, mentor1, staff1, admin1] = await Promise.all([
      loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'hr1@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'mentor1@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'staff1@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'admin1@rikkeijobs.test', DEV_SEED_PASSWORD)
    ]);
  });

  after(async () => {
    if (createdJobIds.length > 0) {
      await deleteCreatedJobs(createdJobIds);
      createdJobIds.length = 0;
    }
  });

  it('TC-T1-DN02-01: GET /api/v1/skills returns 20 skills sorted by id across :8080 & :3000 with proper RBAC', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const [directRes, proxyRes, candRes, staffRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/skills`, { headers: authHeaders(hr2.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/skills`, { headers: authHeaders(hr2.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/skills`, { headers: authHeaders(cand1.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/skills`, { headers: authHeaders(staff1.token) })
    ]);

    for (const [label, res] of [
      [':8080 hr2', directRes],
      [':3000 hr2', proxyRes],
      [':8080 cand1', candRes],
      [':8080 staff1', staffRes]
    ]) {
      assert.strictEqual(res.status, 200, `${label} GET /skills failed: ${res.rawText}`);
      assert.ok(Array.isArray(res.body) && res.body.length === 20, `${label} must return 20 skills`);
    }
    assert.deepStrictEqual(directRes.body, proxyRes.body, 'Skills payload must match across :8080 and :3000');

    const ids = directRes.body.map((s) => s.id);
    const sortedIds = [...ids].sort((a, b) => a - b);
    assert.deepStrictEqual(ids, sortedIds, 'Skills must be sorted by ascending id');
    assert.strictEqual(directRes.body[0].code, 'JAVA');

    assertErrorContract(
      await http.get(`${BACKEND_BASE_URL}/api/v1/skills`, { headers: authHeaders(hr1.token) }),
      403,
      'MUST_CHANGE_PASSWORD',
      'hr1 GET /skills'
    );
    assertErrorContract(await http.get(`${BACKEND_BASE_URL}/api/v1/skills`), 401, 'UNAUTHORIZED', 'anon GET /skills');
  });

  it('TC-T1-DN02-02: Should create DRAFT jobs (FULLTIME, PARTTIME, INTERNSHIP) and update metadata & skill matrix across :8080 and :3000', async () => {
    assert.ok(backendOnline && frontendOnline && postgresAvailable, 'Backend, frontend proxy, and Postgres must be reachable');

    // FULLTIME with non-null preferredBatch/durationWeeks -> server clears internship-only fields
    const fullTime = await createTrackedDraft({
      type: 'FULLTIME',
      preferredBatch: 'IOC-IGNORED',
      durationWeeks: 12
    });
    assert.strictEqual(fullTime.status, 'DRAFT');
    assert.strictEqual(fullTime.type, 'FULLTIME');
    assert.strictEqual(fullTime.preferredBatch, null, 'FULLTIME must clear preferredBatch');
    assert.strictEqual(fullTime.durationWeeks, null, 'FULLTIME must clear durationWeeks');
    assert.strictEqual(fullTime.createdBy, hr2.user.id);

    // PARTTIME via :3000 Nginx proxy
    const partTimeRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/jobs`,
      buildJobPayload({ type: 'PARTTIME', preferredBatch: 'IGNORED', durationWeeks: 8 }),
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(partTimeRes.status, 201, `PARTTIME create failed: ${partTimeRes.rawText}`);
    createdJobIds.push(partTimeRes.body.id);
    assert.strictEqual(partTimeRes.body.status, 'DRAFT');
    assert.strictEqual(partTimeRes.body.type, 'PARTTIME');
    assert.strictEqual(partTimeRes.body.preferredBatch, null);
    assert.strictEqual(partTimeRes.body.durationWeeks, null);

    // INTERNSHIP preserves preferredBatch + durationWeeks
    const internship = await createTrackedDraft({
      type: 'INTERNSHIP',
      level: 'INTERN',
      preferredBatch: 'IOC-JB-2026-09',
      durationWeeks: 12
    });
    assert.strictEqual(internship.status, 'DRAFT');
    assert.strictEqual(internship.type, 'INTERNSHIP');
    assert.strictEqual(internship.preferredBatch, 'IOC-JB-2026-09');
    assert.strictEqual(internship.durationWeeks, 12);

    // PUT /jobs/{id} & PUT /jobs/{id}/skills across :3000
    const updatedRes = await http.put(
      `${FRONTEND_BASE_URL}/api/v1/jobs/${internship.id}`,
      buildJobPayload({
        title: 'Updated E2E Intern JD',
        type: 'INTERNSHIP',
        level: 'INTERN',
        preferredBatch: 'IOC-JB-2026-10',
        durationWeeks: 16,
        quantity: 4
      }),
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(updatedRes.status, 200, `PUT /jobs/{id} failed: ${updatedRes.rawText}`);
    assert.strictEqual(updatedRes.body.title, 'Updated E2E Intern JD');
    assert.strictEqual(updatedRes.body.preferredBatch, 'IOC-JB-2026-10');
    assert.strictEqual(updatedRes.body.durationWeeks, 16);
    assert.strictEqual(updatedRes.body.quantity, 4);

    const skillsRes = await http.put(
      `${FRONTEND_BASE_URL}/api/v1/jobs/${internship.id}/skills`,
      [
        { skillId: 1, required: true, minScore: 70 },
        { skillId: 3, required: false, minScore: 55 }
      ],
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(skillsRes.status, 200, `PUT /jobs/{id}/skills failed: ${skillsRes.rawText}`);
    assert.strictEqual(skillsRes.body.skills.length, 2);
    assert.strictEqual(skillsRes.body.skills[0].skillCode, 'JAVA');
    assert.strictEqual(skillsRes.body.skills[0].required, true);
    assert.strictEqual(skillsRes.body.skills[0].minScore, 70);
  });

  it('TC-T1-DN02-03: Should reject invalid inputs and invalid submit prerequisites (0 required skills, past deadline, salaryMin > salaryMax, quantity < 1) with 400 VALIDATION_ERROR', async () => {
    assert.ok(backendOnline && postgresAvailable, 'Backend and Postgres must be reachable');

    // Creation validation boundaries
    assertErrorContract(
      await http.post(
        `${BACKEND_BASE_URL}/api/v1/jobs`,
        buildJobPayload({ deadline: PAST_DEADLINE }),
        { headers: authHeaders(hr2.token) }
      ),
      400,
      'VALIDATION_ERROR',
      'POST /jobs past deadline'
    );
    assertErrorContract(
      await http.post(
        `${BACKEND_BASE_URL}/api/v1/jobs`,
        buildJobPayload({ salaryMin: 30000000, salaryMax: 15000000 }),
        { headers: authHeaders(hr2.token) }
      ),
      400,
      'VALIDATION_ERROR',
      'POST /jobs salaryMin > salaryMax'
    );
    assertErrorContract(
      await http.post(
        `${BACKEND_BASE_URL}/api/v1/jobs`,
        buildJobPayload({ quantity: 0 }),
        { headers: authHeaders(hr2.token) }
      ),
      400,
      'VALIDATION_ERROR',
      'POST /jobs quantity < 1'
    );
    assertErrorContract(
      await http.post(
        `${BACKEND_BASE_URL}/api/v1/jobs`,
        buildJobPayload({ type: 'INTERNSHIP', preferredBatch: '   ', durationWeeks: 12 }),
        { headers: authHeaders(hr2.token) }
      ),
      400,
      'VALIDATION_ERROR',
      'POST /jobs INTERNSHIP blank preferredBatch'
    );

    const draft = await createTrackedDraft();

    // Submit with 0 skills -> 400 VALIDATION_ERROR
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/${draft.id}/submit`, {}, { headers: authHeaders(hr2.token) }),
      400,
      'VALIDATION_ERROR',
      'submit with 0 skills'
    );

    // Submit with only optional skills (required=false) -> 400 VALIDATION_ERROR
    const optRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/jobs/${draft.id}/skills`,
      [{ skillId: 1, required: false, minScore: 60 }],
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(optRes.status, 200);
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/${draft.id}/submit`, {}, { headers: authHeaders(hr2.token) }),
      400,
      'VALIDATION_ERROR',
      'submit with required=false only'
    );

    // Set 1 required skill, then backdate deadline in DB to yesterday Asia/Ho_Chi_Minh -> submit rejects 400
    const reqRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/jobs/${draft.id}/skills`,
      [{ skillId: 1, required: true, minScore: 65 }],
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(reqRes.status, 200);
    await execPostgres(
      `UPDATE jobs SET deadline = ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - INTERVAL '1 day')::timestamptz WHERE id = ${draft.id};`
    );
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/${draft.id}/submit`, {}, { headers: authHeaders(hr2.token) }),
      400,
      'VALIDATION_ERROR',
      'submit with past Asia/Ho_Chi_Minh deadline'
    );
  });

  it('TC-T1-DN02-04: Should enforce cross-company anti-IDOR (404 byte-identical to 999999), MUST_CHANGE_PASSWORD (403), and non-HR 403', async () => {
    assert.ok(backendOnline, 'Backend must be reachable');

    const hr2Headers = authHeaders(hr2.token);
    const validUpdate = buildJobPayload();
    const validSkills = [{ skillId: 1, required: true, minScore: 70 }];

    // Cross-company anti-IDOR: hr2 (Company 2) on Company 1 Job 1 & Job 11 must match 999999 byte-for-byte
    const [
      getMissing,
      getComp1Draft,
      putMissing,
      putComp1,
      putSkillsMissing,
      putSkillsComp1,
      submitMissing,
      submitComp1,
      closeMissing,
      closeComp1
    ] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/jobs/999999`, { headers: hr2Headers }),
      http.get(`${BACKEND_BASE_URL}/api/v1/jobs/11`, { headers: hr2Headers }),
      http.put(`${BACKEND_BASE_URL}/api/v1/jobs/999999`, validUpdate, { headers: hr2Headers }),
      http.put(`${BACKEND_BASE_URL}/api/v1/jobs/1`, validUpdate, { headers: hr2Headers }),
      http.put(`${BACKEND_BASE_URL}/api/v1/jobs/999999/skills`, validSkills, { headers: hr2Headers }),
      http.put(`${BACKEND_BASE_URL}/api/v1/jobs/1/skills`, validSkills, { headers: hr2Headers }),
      http.post(`${BACKEND_BASE_URL}/api/v1/jobs/999999/submit`, {}, { headers: hr2Headers }),
      http.post(`${BACKEND_BASE_URL}/api/v1/jobs/11/submit`, {}, { headers: hr2Headers }),
      http.post(`${BACKEND_BASE_URL}/api/v1/jobs/999999/close`, {}, { headers: hr2Headers }),
      http.post(`${BACKEND_BASE_URL}/api/v1/jobs/1/close`, {}, { headers: hr2Headers })
    ]);

    for (const [label, actual, baseline] of [
      ['hr2 GET /jobs/11', getComp1Draft, getMissing],
      ['hr2 PUT /jobs/1', putComp1, putMissing],
      ['hr2 PUT /jobs/1/skills', putSkillsComp1, putSkillsMissing],
      ['hr2 POST /jobs/11/submit', submitComp1, submitMissing],
      ['hr2 POST /jobs/1/close', closeComp1, closeMissing]
    ]) {
      assertErrorContract(baseline, 404, 'NOT_FOUND', `${label} baseline 999999`);
      assertErrorContract(actual, 404, 'NOT_FOUND', label);
      assert.strictEqual(actual.rawText, baseline.rawText, `${label} 404 must be byte-identical to 999999`);
    }

    // hr1 MUST_CHANGE_PASSWORD -> 403
    const hr1Headers = authHeaders(hr1.token);
    for (const [label, res] of [
      ['hr1 POST /jobs', await http.post(`${BACKEND_BASE_URL}/api/v1/jobs`, validUpdate, { headers: hr1Headers })],
      ['hr1 GET /companies/me/jobs', await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs`, { headers: hr1Headers })]
    ]) {
      assertErrorContract(res, 403, 'MUST_CHANGE_PASSWORD', label);
    }

    // Non-HR roles -> 403 FORBIDDEN; anonymous -> 401 UNAUTHORIZED
    for (const [roleName, actor] of [
      ['CANDIDATE', cand1],
      ['MENTOR', mentor1],
      ['STAFF', staff1],
      ['ADMIN', admin1]
    ]) {
      const h = authHeaders(actor.token);
      assertErrorContract(await http.post(`${BACKEND_BASE_URL}/api/v1/jobs`, validUpdate, { headers: h }), 403, 'FORBIDDEN', `${roleName} POST /jobs`);
      assertErrorContract(await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs`, { headers: h }), 403, 'FORBIDDEN', `${roleName} GET /companies/me/jobs`);
      assertErrorContract(await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/1/close`, {}, { headers: h }), 403, 'FORBIDDEN', `${roleName} POST /jobs/1/close`);
    }
    assertErrorContract(await http.post(`${BACKEND_BASE_URL}/api/v1/jobs`, validUpdate), 401, 'UNAUTHORIZED', 'anon POST /jobs');
    assertErrorContract(await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs`), 401, 'UNAUTHORIZED', 'anon GET /companies/me/jobs');
  });

  it('TC-T1-DN02-05: Should transition DRAFT -> PENDING (409 edit lock) -> CLOSED (409 edit & re-close lock)', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const draft = await createTrackedDraft();
    const skillRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/jobs/${draft.id}/skills`,
      [{ skillId: 1, required: true, minScore: 75 }],
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(skillRes.status, 200);

    const submitRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/jobs/${draft.id}/submit`,
      {},
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(submitRes.status, 200, `POST /submit failed: ${submitRes.rawText}`);
    assert.strictEqual(submitRes.body.status, 'PENDING');
    assert.strictEqual(submitRes.body.effectiveStatus, 'PENDING');

    // Editing PENDING job or its skills -> 409 CONFLICT
    assertErrorContract(
      await http.put(`${BACKEND_BASE_URL}/api/v1/jobs/${draft.id}`, buildJobPayload(), { headers: authHeaders(hr2.token) }),
      409,
      'CONFLICT',
      'PUT on PENDING job'
    );
    assertErrorContract(
      await http.put(
        `${BACKEND_BASE_URL}/api/v1/jobs/${draft.id}/skills`,
        [{ skillId: 2, required: true, minScore: 70 }],
        { headers: authHeaders(hr2.token) }
      ),
      409,
      'CONFLICT',
      'PUT skills on PENDING job'
    );

    const closeRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/jobs/${draft.id}/close`,
      {},
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(closeRes.status, 200, `POST /close failed: ${closeRes.rawText}`);
    assert.strictEqual(closeRes.body.status, 'CLOSED');
    assert.strictEqual(closeRes.body.effectiveStatus, 'CLOSED');

    // Editing or re-closing CLOSED job -> 409 CONFLICT
    assertErrorContract(
      await http.put(`${BACKEND_BASE_URL}/api/v1/jobs/${draft.id}`, buildJobPayload(), { headers: authHeaders(hr2.token) }),
      409,
      'CONFLICT',
      'PUT on CLOSED job'
    );
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/${draft.id}/close`, {}, { headers: authHeaders(hr2.token) }),
      409,
      'CONFLICT',
      'POST /close on CLOSED job'
    );
  });

  it('TC-T1-DN02-06: Should enforce APPROVED -> PENDING on atomic PUT /jobs/{id} (with skills) and standalone PUT /jobs/{id}/skills, rejecting 0 required skills with 400', async () => {
    assert.ok(backendOnline && frontendOnline && postgresAvailable, 'Backend, frontend proxy, and Postgres must be reachable');

    const jobA = await createTrackedDraft({ title: 'Temp Approved Atomic Test' });
    const jobB = await createTrackedDraft({ title: 'Temp Approved Skills Test' });

    try {
      for (const id of [jobA.id, jobB.id]) {
        const sRes = await http.put(
          `${BACKEND_BASE_URL}/api/v1/jobs/${id}/skills`,
          [{ skillId: 1, required: true, minScore: 70 }],
          { headers: authHeaders(hr2.token) }
        );
        assert.strictEqual(sRes.status, 200);
        await execPostgres(`UPDATE jobs SET status = 'APPROVED' WHERE id = ${id};`);
      }

      // 400 rejection if atomic PUT on APPROVED job has 0 required skills -> job stays APPROVED
      assertErrorContract(
        await http.put(
          `${BACKEND_BASE_URL}/api/v1/jobs/${jobA.id}`,
          buildJobPayload({
            title: 'Should Reject Optional Only',
            skills: [{ skillId: 2, required: false, minScore: 60 }]
          }),
          { headers: authHeaders(hr2.token) }
        ),
        400,
        'VALIDATION_ERROR',
        'atomic PUT APPROVED with 0 required skills'
      );
      const stillApprovedRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${jobA.id}`, {
        headers: authHeaders(hr2.token)
      });
      assert.strictEqual(stillApprovedRes.status, 200);
      assert.strictEqual(stillApprovedRes.body.status, 'APPROVED', 'Failed 400 update must keep APPROVED status');

      // Atomic PUT /jobs/{id} with valid skills array -> 1 request transitions APPROVED -> PENDING
      const atomicRes = await http.put(
        `${FRONTEND_BASE_URL}/api/v1/jobs/${jobA.id}`,
        buildJobPayload({
          title: 'Atomic Edited Approved JD',
          skills: [
            { skillId: 1, required: true, minScore: 80 },
            { skillId: 2, required: false, minScore: 65 }
          ]
        }),
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(atomicRes.status, 200, `Atomic PUT APPROVED failed: ${atomicRes.rawText}`);
      assert.strictEqual(atomicRes.body.status, 'PENDING');
      assert.strictEqual(atomicRes.body.skills.length, 2);

      // Standalone PUT /jobs/{id}/skills on APPROVED job -> 400 on 0 required skills, 200 -> PENDING on valid
      assertErrorContract(
        await http.put(
          `${BACKEND_BASE_URL}/api/v1/jobs/${jobB.id}/skills`,
          [{ skillId: 1, required: false, minScore: 60 }],
          { headers: authHeaders(hr2.token) }
        ),
        400,
        'VALIDATION_ERROR',
        'standalone PUT /skills APPROVED with 0 required skills'
      );

      const standaloneSkillsRes = await http.put(
        `${FRONTEND_BASE_URL}/api/v1/jobs/${jobB.id}/skills`,
        [{ skillId: 3, required: true, minScore: 75 }],
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(standaloneSkillsRes.status, 200, `Standalone PUT /skills APPROVED failed: ${standaloneSkillsRes.rawText}`);
      assert.strictEqual(standaloneSkillsRes.body.status, 'PENDING');
      assert.strictEqual(standaloneSkillsRes.body.skills.length, 1);
      assert.strictEqual(standaloneSkillsRes.body.skills[0].skillCode, 'SQL');
    } finally {
      await deleteCreatedJobs([jobA.id, jobB.id]);
    }
  });

  it('TC-T1-DN02-07: Should paginate & filter GET /api/v1/companies/me/jobs and enforce owner vs non-owner visibility on GET /api/v1/jobs/{id}', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const draftJob = await createTrackedDraft({ title: 'Filter Draft Job' });
    const pendingJob = await createTrackedDraft({ title: 'Filter Pending Job' });
    const closedJob = await createTrackedDraft({ title: 'Filter Closed Job' });

    for (const id of [pendingJob.id, closedJob.id]) {
      assert.strictEqual(
        (
          await http.put(
            `${BACKEND_BASE_URL}/api/v1/jobs/${id}/skills`,
            [{ skillId: 1, required: true, minScore: 70 }],
            { headers: authHeaders(hr2.token) }
          )
        ).status,
        200
      );
    }
    assert.strictEqual(
      (await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/${pendingJob.id}/submit`, {}, { headers: authHeaders(hr2.token) })).status,
      200
    );
    assert.strictEqual(
      (await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/${closedJob.id}/close`, {}, { headers: authHeaders(hr2.token) })).status,
      200
    );

    // Unfiltered status="" across :8080 & :3000 with pagination
    const [allDirect, allProxy, pagedRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs?status=&page=1&size=20`, { headers: authHeaders(hr2.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/companies/me/jobs?status=&page=1&size=20`, { headers: authHeaders(hr2.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs?page=1&size=2`, { headers: authHeaders(hr2.token) })
    ]);
    assert.strictEqual(allDirect.status, 200);
    assert.strictEqual(allProxy.status, 200);
    assert.deepStrictEqual(allDirect.body, allProxy.body, 'companies/me/jobs must match across :8080 and :3000');
    assert.ok(allDirect.body.items.length >= 6, 'Company 2 must include 3 seeded + 3 newly created jobs');
    assert.strictEqual(pagedRes.status, 200);
    assert.strictEqual(pagedRes.body.items.length, 2);
    assert.strictEqual(pagedRes.body.size, 2);

    // Filter by DRAFT, PENDING, EXPIRED, CLOSED
    const [draftList, pendingList, expiredList, closedList] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs?status=DRAFT&page=1&size=20`, { headers: authHeaders(hr2.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs?status=PENDING&page=1&size=20`, { headers: authHeaders(hr2.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs?status=EXPIRED&page=1&size=20`, { headers: authHeaders(hr2.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs?status=CLOSED&page=1&size=20`, { headers: authHeaders(hr2.token) })
    ]);
    assert.ok(draftList.body.items.some((j) => j.id === draftJob.id && j.status === 'DRAFT'));
    const pendingMatch = pendingList.body.items.find((j) => j.id === pendingJob.id);
    assert.ok(pendingMatch && pendingMatch.status === 'PENDING' && pendingMatch.skills.length === 1);
    assert.ok(expiredList.body.items.some((j) => j.id === 12 && j.effectiveStatus === 'EXPIRED' && j.expired === true));
    assert.ok(closedList.body.items.some((j) => j.id === closedJob.id && j.status === 'CLOSED'));

    // Invalid pagination/filter params -> 400 VALIDATION_ERROR
    for (const q of ['page=0&size=20', 'page=1&size=101', 'status=BOGUS&page=1&size=20']) {
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs?${q}`, { headers: authHeaders(hr2.token) }),
        400,
        'VALIDATION_ERROR',
        `companies/me/jobs ${q}`
      );
    }

    // Owner vs non-owner visibility on GET /api/v1/jobs/{id}
    for (const [label, jobId] of [
      ['hr2 own EXPIRED 12', 12],
      ['hr2 own DRAFT', draftJob.id],
      ['hr2 own PENDING', pendingJob.id],
      ['hr2 own CLOSED', closedJob.id]
    ]) {
      const ownerRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${jobId}`, { headers: authHeaders(hr2.token) });
      assert.strictEqual(ownerRes.status, 200, `${label} expected 200, got ${ownerRes.status}`);
      if (jobId === 12 || jobId > 14) {
        assert.ok(ownerRes.body.createdBy !== null && ownerRes.body.createdBy !== undefined, `${label} must expose createdBy to owner`);
      }
    }

    // Non-owners get 404 on EXPIRED/DRAFT/PENDING/CLOSED and createdBy=null on APPROVED Job 1
    for (const actor of [cand1, staff1]) {
      for (const hiddenId of [12, draftJob.id, pendingJob.id, closedJob.id]) {
        assertErrorContract(
          await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${hiddenId}`, { headers: authHeaders(actor.token) }),
          404,
          'NOT_FOUND',
          `non-owner GET /jobs/${hiddenId}`
        );
      }
      const pubRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1`, { headers: authHeaders(actor.token) });
      assert.strictEqual(pubRes.status, 200);
      assert.strictEqual(pubRes.body.createdBy, null, 'Non-owner reading APPROVED job must see createdBy=null');
    }
  });
});
