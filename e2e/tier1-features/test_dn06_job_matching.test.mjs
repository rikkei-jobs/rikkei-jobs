// Tier 1: Feature Coverage — DN-06 Verified Candidate-to-JD Skill Match Scoring & Cache Invalidation (T0231EE)
// Verifies across :8080 and :3000:
// 1. Hand-calculated 70/30 match accuracy:
//    - Exact score=85 baseline (JAVA 80/75 req, SPRING_BOOT 80/70 req, SQL 80/60 pref, REST_API 75/70 pref, DOCKER 0/60 pref)
//    - candidate1 live /api/v1/jobs/1/match/me consistency with verified scores & match_scores cache hit (computedAt, stale=false)
//    - SELF-only skills ignored (contribute 0), zero-verified candidate -> score=0, belowMinimum=true, all skills missing
// 2. match_scores cache persistence (stale=false) & immediate invalidation (stale=true) on both
//    PUT /api/v1/jobs/{id}/skills and Admin PUT/DELETE /api/v1/admin/users/{id}/skills/{skillId}/score
// 3. RBAC, 400 validation, non-APPROVED/expired/locked-company JD 404 parity, HS-05 privacy (private non-applicant
//    404 for HR, 200 for STAFF), cross-company HR 404 byte parity, hr1 MUST_CHANGE_PASSWORD (403)
// 4. SPA routes (/jobs/1, /candidate/jobs/1, /hr/applications/1) on :3000 returning 200 text/html
// Never mutates hr1/hr2/mock/data.json; cleans up all ephemeral DB records in after().

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  BACKEND_BASE_URL,
  FRONTEND_BASE_URL,
  MAILPIT_BASE_URL,
  isReachable
} from '../config.mjs';
import { http, fetchMailpitMessagesWithRetry } from '../helpers/http-client.mjs';
import {
  DEV_SEED_PASSWORD,
  HR_NEW_PASSWORD,
  VIETNAMESE_DIACRITIC_REGEX,
  EMOJI_REGEX,
  nextEmail,
  authHeaders,
  loginUser,
  extractTempPasswordFromEmail,
  assertUnifiedErrorResponse,
  provisionCompanyAndHr
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);
const FUTURE_DEADLINE = '2027-12-31T23:59:59+07:00';

async function execPostgres(sql) {
  const { stdout } = await execFileAsync('docker', [
    'exec',
    'rikkei-postgres',
    'psql',
    '-U',
    'rikkei_app',
    '-d',
    'rikkeijobs',
    '-q',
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
      `${label}: expected code "${expectedCode}", got "${res.body.code}" (${res.rawText})`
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

function computeExpected7030Score(requirements, verifiedScoreByCode) {
  let reqSum = 0;
  let reqCount = 0;
  let prefSum = 0;
  let prefCount = 0;
  let belowMinimum = false;
  for (const r of requirements) {
    const cand = Math.max(0, Number(verifiedScoreByCode.get(r.skillCode) || 0));
    const min = Math.max(0, Number(r.minScore || 0));
    const ratio = min <= 0 ? 1.0 : Math.min(cand / min, 1.0);
    if (r.required) {
      reqSum += ratio;
      reqCount++;
      if (min > 0 && cand * 2 < min) belowMinimum = true;
    } else {
      prefSum += ratio;
      prefCount++;
    }
  }
  const raw =
    reqCount > 0 && prefCount > 0
      ? 70.0 * (reqSum / reqCount) + 30.0 * (prefSum / prefCount)
      : reqCount > 0
        ? 100.0 * (reqSum / reqCount)
        : prefCount > 0
          ? 100.0 * (prefSum / prefCount)
          : 0;
  return { score: Math.max(0, Math.min(100, Math.round(raw))), belowMinimum };
}

async function provisionActivatedHrOnCompany(companyId, staffToken, prefix = 'dn06-hr') {
  const hrEmail = nextEmail(prefix);
  const fullName = 'Nhân sự Kiểm thử DN06';
  const createRes = await http.post(
    `${BACKEND_BASE_URL}/api/v1/staff/companies/${companyId}/hr-accounts`,
    { email: hrEmail, fullName },
    { headers: authHeaders(staffToken), timeoutMs: 8000 }
  );
  assert.strictEqual(createRes.status, 201, `Create HR failed: ${createRes.status} ${createRes.rawText}`);

  const listBody = await fetchMailpitMessagesWithRetry(MAILPIT_BASE_URL, hrEmail, {
    maxRetries: 25,
    intervalMs: 150
  });
  assert.ok(listBody?.messages?.length >= 1, `Missing Mailpit email for ${hrEmail}`);
  const detailRes = await http.get(`${MAILPIT_BASE_URL}/api/v1/message/${listBody.messages[0].ID}`);
  assert.strictEqual(detailRes.status, 200);
  const tempPassword = extractTempPasswordFromEmail(detailRes.body);

  const firstLogin = await loginUser(BACKEND_BASE_URL, hrEmail, tempPassword);
  const changeRes = await http.post(
    `${BACKEND_BASE_URL}/api/v1/auth/change-password`,
    { oldPassword: tempPassword, newPassword: HR_NEW_PASSWORD },
    { headers: authHeaders(firstLogin.token) }
  );
  assert.strictEqual(changeRes.status, 200);

  const activeLogin = await loginUser(BACKEND_BASE_URL, hrEmail, HR_NEW_PASSWORD);
  return {
    userId: createRes.body.userId,
    email: hrEmail,
    token: activeLogin.token
  };
}

describe('Tier 1: DN-06 Verified Job Skill Match & Cache Invalidation (T0231EE)', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let mailpitOnline = false;
  let postgresAvailable = false;

  let cand1 = null;
  let cand2 = null;
  let cand3 = null;
  let hr1 = null;
  let hr2 = null;
  let mentor1 = null;
  let staff1 = null;
  let admin1 = null;

  let skillsByCode = new Map();
  let cand1Job1Score = 85;
  let zeroSkillCand = null;

  const createdJobIds = [];
  const createdUserIds = [];
  const createdCompanyIds = [];

  before(async () => {
    backendOnline = await isReachable(`${BACKEND_BASE_URL}/api/v1/health`);
    frontendOnline = await isReachable(`${FRONTEND_BASE_URL}/api/v1/health`);
    mailpitOnline = await isReachable(MAILPIT_BASE_URL);

    try {
      const ok = await execPostgres('SELECT 1;');
      postgresAvailable = ok === '1';
    } catch {
      postgresAvailable = false;
    }

    if (backendOnline) {
      cand1 = await loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test', DEV_SEED_PASSWORD);
      cand2 = await loginUser(BACKEND_BASE_URL, 'candidate2@rikkeijobs.test', DEV_SEED_PASSWORD);
      cand3 = await loginUser(BACKEND_BASE_URL, 'candidate3@rikkeijobs.test', DEV_SEED_PASSWORD);
      hr1 = await loginUser(BACKEND_BASE_URL, 'hr1@rikkeijobs.test', DEV_SEED_PASSWORD);
      hr2 = await loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD);
      mentor1 = await loginUser(BACKEND_BASE_URL, 'mentor1@rikkeijobs.test', DEV_SEED_PASSWORD);
      staff1 = await loginUser(BACKEND_BASE_URL, 'staff1@rikkeijobs.test', DEV_SEED_PASSWORD);
      admin1 = await loginUser(BACKEND_BASE_URL, 'admin1@rikkeijobs.test', DEV_SEED_PASSWORD);

      const skillsRes = await http.get(`${BACKEND_BASE_URL}/api/v1/skills`, {
        headers: authHeaders(hr2.token)
      });
      assert.strictEqual(skillsRes.status, 200);
      skillsByCode = new Map(skillsRes.body.map((s) => [s.code, s.id]));
    }
  });

  after(async () => {
    if (!postgresAvailable) return;
    if (createdJobIds.length > 0) {
      const jIds = createdJobIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 14);
      if (jIds.length > 0) {
        const joined = jIds.join(',');
        await execPostgres(`DELETE FROM match_scores WHERE job_id IN (${joined});`);
        await execPostgres(`DELETE FROM job_skills WHERE job_id IN (${joined});`);
        await execPostgres(`DELETE FROM jobs WHERE id IN (${joined});`);
      }
    }
    if (createdUserIds.length > 0) {
      const uIds = createdUserIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 9);
      if (uIds.length > 0) {
        const joined = uIds.join(',');
        await execPostgres(`DELETE FROM match_scores WHERE user_id IN (${joined});`);
        await execPostgres(`DELETE FROM score_adjustments WHERE user_id IN (${joined});`);
        await execPostgres(`DELETE FROM skill_evidences WHERE user_id IN (${joined});`);
        await execPostgres(`DELETE FROM skill_scores WHERE user_id IN (${joined});`);
        await execPostgres(`DELETE FROM password_reset_tokens WHERE user_id IN (${joined});`);
        await execPostgres(`DELETE FROM users WHERE id IN (${joined});`);
      }
    }
    if (createdCompanyIds.length > 0) {
      const cIds = createdCompanyIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 2);
      if (cIds.length > 0) {
        await execPostgres(`DELETE FROM companies WHERE id IN (${cIds.join(',')});`);
      }
    }
    await execPostgres('DELETE FROM match_scores WHERE job_id = 1 AND user_id IN (1, 2, 3);');
  });

  async function createEphemeralCandidate(prefix, seedRows = []) {
    assert.ok(postgresAvailable, 'rikkei-postgres required for ephemeral candidate creation');
    const email = nextEmail(prefix);
    const insertedRaw = await execPostgres(
      `INSERT INTO users (email, password_hash, full_name, role_id, status, must_change_password, failed_login_count, created_at, updated_at)
       SELECT '${email}', password_hash, 'Ứng viên Kiểm thử DN06', role_id, 'ACTIVE', FALSE, 0, NOW(), NOW()
       FROM users WHERE id = 1
       RETURNING id;`
    );
    const firstLine = insertedRaw.split(/\r?\n/)[0].trim();
    const userId = Number(firstLine);
    assert.ok(Number.isInteger(userId) && userId > 9, `Failed to insert ephemeral candidate, got "${insertedRaw}"`);
    createdUserIds.push(userId);

    const login = await loginUser(BACKEND_BASE_URL, email, DEV_SEED_PASSWORD);
    for (const row of seedRows) {
      const skillId = skillsByCode.get(row.code);
      assert.ok(skillId, `Skill ${row.code} must exist`);
      const verifiedVal = row.verified === null || row.verified === undefined ? 'NULL' : Number(row.verified);
      const selfVal = row.self === null || row.self === undefined ? 'NULL' : Number(row.self);
      await execPostgres(
        `INSERT INTO skill_scores (user_id, skill_id, verified_score, self_score) VALUES (${userId}, ${skillId}, ${verifiedVal}, ${selfVal});`
      );
    }
    return { userId, email, token: login.token };
  }

  // --------------------------------------------------------------------------
  // TC-T1-DN06-01: Hand-calculated match accuracy (=85) & candidate1 Job #1 live check + cache hit
  // --------------------------------------------------------------------------
  it('TC-T1-DN06-01: Should compute exact hand-calculated 85 match score, match candidate1 live verified skills on Job #1, and hit match_scores cache', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');

    // 1. Order-independent exact hand-calculated 85 verification matching Job #1 requirements
    //    JAVA 80/75 (req), SPRING_BOOT 80/70 (req), SQL 80/60 (pref), REST_API 75/70 (pref), DOCKER 0/60 (pref), COMMUNICATION self=95/verified=NULL
    if (postgresAvailable) {
      const exact85Cand = await createEphemeralCandidate('dn06-exact85', [
        { code: 'JAVA', verified: 80, self: null },
        { code: 'SPRING_BOOT', verified: 80, self: null },
        { code: 'SQL', verified: 80, self: null },
        { code: 'REST_API', verified: 75, self: null },
        { code: 'COMMUNICATION', verified: null, self: 95 }
      ]);
      const exactRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/me`, {
        headers: authHeaders(exact85Cand.token)
      });
      assert.strictEqual(exactRes.status, 200, `Exact 85 check failed: ${exactRes.rawText}`);
      assert.strictEqual(exactRes.body.score, 85);
      assert.strictEqual(exactRes.body.belowMinimum, false);
      assert.strictEqual(exactRes.body.met.length, 4);
      assert.strictEqual(exactRes.body.missing.length, 1);
      assert.strictEqual(exactRes.body.missing[0].skillCode, 'DOCKER');
      assert.strictEqual(exactRes.body.missing[0].candidateScore, 0);
      assert.strictEqual(exactRes.body.missing[0].gap, 60);
    }

    // 2. candidate1 live /api/v1/jobs/1/match/me across :8080 & :3000 compared against live verified skill scores
    const cand1SkillsRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills`, {
      headers: authHeaders(cand1.token)
    });
    assert.strictEqual(cand1SkillsRes.status, 200);
    const verifiedMap = new Map(
      cand1SkillsRes.body.map((item) => [
        item.skill?.code,
        item.verifiedScore === null || item.verifiedScore === undefined
          ? 0
          : Math.round(Number(item.verifiedScore))
      ])
    );

    const job1Reqs = [
      { skillCode: 'JAVA', required: true, minScore: 75 },
      { skillCode: 'SPRING_BOOT', required: true, minScore: 70 },
      { skillCode: 'SQL', required: true, minScore: 60 },
      { skillCode: 'REST_API', required: false, minScore: 70 },
      { skillCode: 'DOCKER', required: false, minScore: 60 }
    ];
    const expected = computeExpected7030Score(job1Reqs, verifiedMap);
    cand1Job1Score = expected.score;

    const [backendRes, proxyRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/me`, {
        headers: authHeaders(cand1.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/jobs/1/match/me`, {
        headers: authHeaders(cand1.token)
      })
    ]);

    assert.strictEqual(backendRes.status, 200, `Expected 200, got ${backendRes.status} (${backendRes.rawText})`);
    assert.strictEqual(proxyRes.status, 200);
    assert.deepStrictEqual(proxyRes.body, backendRes.body, ':3000 proxy must match :8080');

    const body = backendRes.body;
    assert.strictEqual(body.jobId, 1);
    assert.strictEqual(body.userId, cand1.user.id);
    assert.strictEqual(
      body.score,
      expected.score,
      `cand1 live match score mismatch: verified=${JSON.stringify([...verifiedMap])} body=${backendRes.rawText}`
    );
    assert.strictEqual(body.belowMinimum, expected.belowMinimum);
    assert.ok(body.computedAt && !Number.isNaN(Date.parse(body.computedAt)));
    assert.strictEqual(body.met.length + body.missing.length, 5);
    const dockerItem = [...body.met, ...body.missing].find((i) => i.skillCode === 'DOCKER');
    assert.ok(dockerItem);
    assert.strictEqual(dockerItem.candidateScore, 0);

    // Second request serves cached computedAt and keeps stale = false in DB
    const secondRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/me`, {
      headers: authHeaders(cand1.token)
    });
    assert.strictEqual(secondRes.status, 200);
    assert.strictEqual(secondRes.body.computedAt, body.computedAt);

    if (postgresAvailable) {
      const stale = await execPostgres(
        `SELECT stale FROM match_scores WHERE job_id = 1 AND user_id = ${cand1.user.id};`
      );
      assert.strictEqual(stale, 'f', 'match_scores row must have stale = false after compute');
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN06-02: Zero-verified-skills candidate (with SELF-only score) -> score=0, belowMinimum=true
  // --------------------------------------------------------------------------
  it('TC-T1-DN06-02: Should return score=0, belowMinimum=true, and ignore SELF-only scores for candidate with zero verified skills', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    if (!postgresAvailable) return;

    zeroSkillCand = await createEphemeralCandidate('dn06-zero-skill', [
      { code: 'JAVA', verified: null, self: 95 }
    ]);

    const res = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/me`, {
      headers: authHeaders(zeroSkillCand.token)
    });
    assert.strictEqual(res.status, 200, `Expected 200, got ${res.status} (${res.rawText})`);
    assert.strictEqual(res.body.score, 0);
    assert.strictEqual(res.body.belowMinimum, true);
    assert.strictEqual(res.body.met.length, 0);
    assert.strictEqual(res.body.missing.length, 5);
    const javaItem = res.body.missing.find((item) => item.skillCode === 'JAVA');
    assert.ok(javaItem, 'JAVA must appear in missing even though self_score=95');
    assert.strictEqual(javaItem.candidateScore, 0, 'SELF-only score must contribute 0');
    assert.strictEqual(javaItem.gap, 75);
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN06-03: Ephemeral JD PUT /skills cache invalidation (stale=TRUE -> recomputed score) & SELF skill = 0
  // --------------------------------------------------------------------------
  it('TC-T1-DN06-03: Should invalidate match_scores (stale=TRUE) on PUT /jobs/{id}/skills and ignore SELF-only COMMUNICATION skill', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');

    const javaId = skillsByCode.get('JAVA');
    const commId = skillsByCode.get('COMMUNICATION');
    assert.ok(javaId && commId, 'JAVA and COMMUNICATION skill ids must exist');

    const createRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/jobs`,
      {
        title: `E2E DN06 Match Invalidation ${crypto.randomBytes(4).toString('hex')}`,
        position: 'Java Engineer',
        level: 'JUNIOR',
        type: 'FULLTIME',
        quantity: 1,
        city: 'Đà Nẵng',
        address: 'FPT Complex',
        workMode: 'ONSITE',
        deadline: FUTURE_DEADLINE,
        description: 'E2E DN-06 cache invalidation verification.'
      },
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(createRes.status, 201, `Create job failed: ${createRes.rawText}`);
    const jobId = createRes.body.id;
    createdJobIds.push(jobId);

    // Initial required skill: JAVA minScore=80 -> candidate2 (JAVA verified=65) -> score=81
    const put1 = await http.put(
      `${BACKEND_BASE_URL}/api/v1/jobs/${jobId}/skills`,
      [{ skillId: javaId, required: true, minScore: 80 }],
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(put1.status, 200);

    const match1 = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${jobId}/match/${cand2.user.id}`, {
      headers: authHeaders(hr2.token)
    });
    assert.strictEqual(match1.status, 200, `Initial match failed: ${match1.rawText}`);
    assert.strictEqual(match1.body.score, 81);
    assert.strictEqual(match1.body.belowMinimum, false);

    if (postgresAvailable) {
      const stale1 = await execPostgres(
        `SELECT stale FROM match_scores WHERE job_id = ${jobId} AND user_id = ${cand2.user.id};`
      );
      assert.strictEqual(stale1, 'f');
    }

    // Update skills: raise JAVA minScore to 100 and add preferred COMMUNICATION minScore=60
    // avgRequired = 65/100 = 0.65; avgPreferred = 0 (SELF-only = 0) -> 70*0.65 + 30*0 = 45.5 -> 46
    const put2 = await http.put(
      `${BACKEND_BASE_URL}/api/v1/jobs/${jobId}/skills`,
      [
        { skillId: javaId, required: true, minScore: 100 },
        { skillId: commId, required: false, minScore: 60 }
      ],
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(put2.status, 200);

    if (postgresAvailable) {
      const staleAfterUpdate = await execPostgres(
        `SELECT stale FROM match_scores WHERE job_id = ${jobId} AND user_id = ${cand2.user.id};`
      );
      assert.strictEqual(staleAfterUpdate, 't', 'PUT /jobs/{id}/skills must immediately set stale = TRUE');
    }

    const match2 = await http.get(`${FRONTEND_BASE_URL}/api/v1/jobs/${jobId}/match/${cand2.user.id}`, {
      headers: authHeaders(hr2.token)
    });
    assert.strictEqual(match2.status, 200);
    assert.strictEqual(match2.body.score, 46);
    assert.strictEqual(match2.body.belowMinimum, false);
    const commItem = match2.body.missing.find((item) => item.skillCode === 'COMMUNICATION');
    assert.ok(commItem, 'COMMUNICATION must appear in missing');
    assert.strictEqual(commItem.candidateScore, 0, 'SELF-only COMMUNICATION must contribute 0');
    assert.strictEqual(commItem.gap, 60);

    if (postgresAvailable) {
      const staleAfterRecompute = await execPostgres(
        `SELECT stale FROM match_scores WHERE job_id = ${jobId} AND user_id = ${cand2.user.id};`
      );
      assert.strictEqual(staleAfterRecompute, 'f');
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN06-04: Candidate skill_scores adjustment -> stale=TRUE -> immediate recomputed score
  // --------------------------------------------------------------------------
  it('TC-T1-DN06-04: Should invalidate match_scores (stale=TRUE) when candidate verified skill score changes and recompute immediately', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    if (!postgresAvailable) return;

    assert.ok(zeroSkillCand, 'Ephemeral zero-skill candidate must exist from TC-T1-DN06-02');
    const dockerId = skillsByCode.get('DOCKER');
    assert.ok(dockerId, 'DOCKER skill id must exist');

    // Admin adjusts DOCKER verified score to 80 -> fires CandidateSkillsChangedEvent -> stale = TRUE
    const adjRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/admin/users/${zeroSkillCand.userId}/skills/${dockerId}/score`,
      { score: 80, reason: 'DN-06 E2E verified skill adjustment' },
      { headers: authHeaders(admin1.token) }
    );
    assert.strictEqual(adjRes.status, 204, `Admin score adjust failed: ${adjRes.status} ${adjRes.rawText}`);

    const staleAfterAdj = await execPostgres(
      `SELECT stale FROM match_scores WHERE job_id = 1 AND user_id = ${zeroSkillCand.userId};`
    );
    assert.strictEqual(staleAfterAdj, 't', 'Admin skill score adjustment must mark match_scores stale=TRUE');

    const recomputedRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/me`, {
      headers: authHeaders(zeroSkillCand.token)
    });
    assert.strictEqual(recomputedRes.status, 200);
    assert.ok(recomputedRes.body.score > 0, `Expected recomputed score > 0 after DOCKER=80, got ${recomputedRes.body.score}`);
    const dockerMet = recomputedRes.body.met.find((item) => item.skillCode === 'DOCKER');
    assert.ok(dockerMet, 'DOCKER=80 must now be in met');
    assert.strictEqual(dockerMet.candidateScore, 80);
    assert.strictEqual(dockerMet.gap, 0);

    // Cleanly remove adjustment -> stale=TRUE -> recomputed back to 0
    const delAdjRes = await http.delete(
      `${BACKEND_BASE_URL}/api/v1/admin/users/${zeroSkillCand.userId}/skills/${dockerId}/score`,
      { headers: authHeaders(admin1.token) }
    );
    assert.strictEqual(delAdjRes.status, 204);

    const staleAfterDel = await execPostgres(
      `SELECT stale FROM match_scores WHERE job_id = 1 AND user_id = ${zeroSkillCand.userId};`
    );
    assert.strictEqual(staleAfterDel, 't');

    const revertedRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/me`, {
      headers: authHeaders(zeroSkillCand.token)
    });
    assert.strictEqual(revertedRes.status, 200);
    assert.strictEqual(revertedRes.body.score, 0);
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN06-05: RBAC, 400 validation, non-APPROVED/locked-company 404, privacy & anti-IDOR
  // --------------------------------------------------------------------------
  it('TC-T1-DN06-05: Should enforce RBAC, 400 validation, DRAFT/PENDING/EXPIRED/locked-company 404 parity, and HS-05 privacy', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(mailpitOnline, 'Mailpit service must be reachable');

    // Unauthenticated -> 401
    assertErrorContract(await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/me`), 401, 'UNAUTHORIZED', 'Anon /match/me');
    assertErrorContract(await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/1`), 401, 'UNAUTHORIZED', 'Anon /match/1');

    // Invalid IDs (0, -1) -> 400 VALIDATION_ERROR
    for (const invalidId of [0, -1]) {
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${invalidId}/match/me`, { headers: authHeaders(cand1.token) }),
        400,
        'VALIDATION_ERROR',
        `Invalid jobId=${invalidId} /match/me`
      );
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${invalidId}/match/1`, { headers: authHeaders(staff1.token) }),
        400,
        'VALIDATION_ERROR',
        `Invalid jobId=${invalidId} /match/1`
      );
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/${invalidId}`, { headers: authHeaders(staff1.token) }),
        400,
        'VALIDATION_ERROR',
        `Invalid userId=${invalidId}`
      );
    }

    // Wrong roles -> 403 FORBIDDEN
    for (const [label, caller] of [['HR', hr2], ['STAFF', staff1], ['MENTOR', mentor1], ['ADMIN', admin1]]) {
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/me`, { headers: authHeaders(caller.token) }),
        403,
        'FORBIDDEN',
        `${label} /match/me`
      );
    }
    for (const [label, caller] of [['CANDIDATE', cand1], ['MENTOR', mentor1], ['ADMIN', admin1]]) {
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/1`, { headers: authHeaders(caller.token) }),
        403,
        'FORBIDDEN',
        `${label} /match/1`
      );
    }

    // hr1 MUST_CHANGE_PASSWORD -> 403 MUST_CHANGE_PASSWORD
    assertErrorContract(
      await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/1`, { headers: authHeaders(hr1.token) }),
      403,
      'MUST_CHANGE_PASSWORD',
      'hr1 /match/1'
    );

    // Candidate /match/me: missing (999999), DRAFT (11), EXPIRED (12) -> byte-identical 404
    const missingMe = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/999999/match/me`, { headers: authHeaders(cand1.token) });
    const draftMe = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/11/match/me`, { headers: authHeaders(cand1.token) });
    const expiredMe = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/12/match/me`, { headers: authHeaders(cand1.token) });
    assertErrorContract(missingMe, 404, 'NOT_FOUND', 'Missing /match/me');
    assertErrorContract(draftMe, 404, 'NOT_FOUND', 'DRAFT /match/me');
    assertErrorContract(expiredMe, 404, 'NOT_FOUND', 'EXPIRED /match/me');
    assert.strictEqual(draftMe.rawText, missingMe.rawText, 'DRAFT 404 must be byte-identical to missing');
    assert.strictEqual(expiredMe.rawText, missingMe.rawText, 'EXPIRED 404 must be byte-identical to missing');

    // Ephemeral PENDING, REJECTED, and LOCKED-company APPROVED job -> byte-identical 404 on /match/me
    const javaId = skillsByCode.get('JAVA');
    const ephBundle = await provisionCompanyAndHr(BACKEND_BASE_URL, MAILPIT_BASE_URL, staff1.token, { activateHr: true });
    createdUserIds.push(ephBundle.hrAccount.userId);
    createdCompanyIds.push(ephBundle.company.id);

    const ephJobRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/jobs`,
      {
        title: `E2E DN06 Guard JD ${crypto.randomBytes(4).toString('hex')}`,
        position: 'Backend Developer',
        level: 'JUNIOR',
        type: 'FULLTIME',
        quantity: 1,
        city: 'Hà Nội',
        address: 'Tòa nhà Handico',
        workMode: 'HYBRID',
        deadline: FUTURE_DEADLINE,
        description: 'E2E DN-06 status & locked company guard.',
        requirements: 'Java',
        benefits: 'Bảo hiểm'
      },
      { headers: authHeaders(ephBundle.hrToken) }
    );
    assert.strictEqual(ephJobRes.status, 201, `Create guard job failed: ${ephJobRes.rawText}`);
    const ephJobId = ephJobRes.body.id;
    createdJobIds.push(ephJobId);

    const attachSkillsRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/jobs/${ephJobId}/skills`,
      [{ skillId: javaId, required: true, minScore: 70 }],
      { headers: authHeaders(ephBundle.hrToken) }
    );
    assert.strictEqual(attachSkillsRes.status, 200, `Attach skills failed: ${attachSkillsRes.rawText}`);

    const submitRes = await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/${ephJobId}/submit`, {}, { headers: authHeaders(ephBundle.hrToken) });
    assert.strictEqual(submitRes.status, 200, `Submit guard job failed: ${submitRes.rawText}`);
    const pendingMe = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${ephJobId}/match/me`, { headers: authHeaders(cand1.token) });
    assertErrorContract(pendingMe, 404, 'NOT_FOUND', 'PENDING /match/me');
    assert.strictEqual(pendingMe.rawText, missingMe.rawText);

    if (postgresAvailable) {
      await execPostgres(`UPDATE jobs SET status = 'REJECTED' WHERE id = ${ephJobId};`);
      const rejectedMe = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${ephJobId}/match/me`, { headers: authHeaders(cand1.token) });
      assertErrorContract(rejectedMe, 404, 'NOT_FOUND', 'REJECTED /match/me');
      assert.strictEqual(rejectedMe.rawText, missingMe.rawText);

      // Approve job -> 200, then lock its ephemeral company -> 404 byte-identical
      await execPostgres(`UPDATE jobs SET status = 'APPROVED' WHERE id = ${ephJobId};`);
      const approvedMe = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${ephJobId}/match/me`, { headers: authHeaders(cand1.token) });
      assert.strictEqual(approvedMe.status, 200);

      await execPostgres(`UPDATE companies SET status = 'LOCKED' WHERE id = ${ephBundle.company.id};`);
      const lockedCoMe = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${ephJobId}/match/me`, { headers: authHeaders(cand1.token) });
      assertErrorContract(lockedCoMe, 404, 'NOT_FOUND', 'Locked company /match/me');
      assert.strictEqual(lockedCoMe.rawText, missingMe.rawText);
    }

    // Owning HR (activated temp HR on Company 1) vs cross-company hr2 vs STAFF privacy checks
    const comp1Hr = await provisionActivatedHrOnCompany(1, staff1.token, 'dn06-comp1-hr');
    createdUserIds.push(comp1Hr.userId);

    const hrAppliedRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/${cand1.user.id}`, {
      headers: authHeaders(comp1Hr.token)
    });
    assert.strictEqual(hrAppliedRes.status, 200);
    assert.strictEqual(hrAppliedRes.body.score, cand1Job1Score);

    const hrPublicRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/${cand2.user.id}`, {
      headers: authHeaders(comp1Hr.token)
    });
    assert.strictEqual(hrPublicRes.status, 200);

    // candidate3 is private and NOT applied to Job #1 -> 404 for Company 1 HR, 200 for STAFF
    const hrPrivateRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/${cand3.user.id}`, {
      headers: authHeaders(comp1Hr.token)
    });
    const hrNonCandRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/${mentor1.user.id}`, {
      headers: authHeaders(comp1Hr.token)
    });
    assertErrorContract(hrPrivateRes, 404, 'NOT_FOUND', 'HR private non-applicant /match/3');
    assertErrorContract(hrNonCandRes, 404, 'NOT_FOUND', 'HR non-candidate target');
    assert.strictEqual(hrPrivateRes.rawText, hrNonCandRes.rawText, 'Private non-applicant 404 must be byte-identical to non-candidate');

    const staffPrivateRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/${cand3.user.id}`, {
      headers: authHeaders(staff1.token)
    });
    assert.strictEqual(staffPrivateRes.status, 200);

    // Cross-company hr2 on Company 1 Job #1 -> 404 byte-identical to missing job 999999
    const crossHrRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/match/${cand2.user.id}`, {
      headers: authHeaders(hr2.token)
    });
    const missingJobHrRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/999999/match/${cand2.user.id}`, {
      headers: authHeaders(hr2.token)
    });
    assertErrorContract(crossHrRes, 404, 'NOT_FOUND', 'Cross-company HR /match/2');
    assertErrorContract(missingJobHrRes, 404, 'NOT_FOUND', 'Missing job HR /match/2');
    assert.strictEqual(crossHrRes.rawText, missingJobHrRes.rawText);
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN06-06: Frontend SPA deep links on :3000
  // --------------------------------------------------------------------------
  it('TC-T1-DN06-06: Should serve SPA routes /jobs/1, /candidate/jobs/1, and /hr/applications/1 on :3000 with 200 text/html', async () => {
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');

    for (const spaPath of ['/jobs/1', '/candidate/jobs/1', '/hr/applications/1']) {
      const res = await http.get(`${FRONTEND_BASE_URL}${spaPath}`, { timeoutMs: 8000 });
      assert.strictEqual(res.status, 200, `Expected 200 for ${spaPath}, got ${res.status}`);
      assert.ok((res.headers.get('content-type') || '').includes('text/html'));
      assert.ok(res.rawText.includes('<div id="root">'));
    }
  });
});
