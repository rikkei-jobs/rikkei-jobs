// Tier 1: Feature Coverage — DG-03 Composite Competency Score, Verified Badges & Admin Overrides (Opaque-Box)
// Verifies:
// 1. Hand-calculated 3-source composite score (JAVA = 80.33) & sourceContributions + OverallCompetency (POSITION 1)
// 2. Dynamic score_weights mutation (INTERNSHIP=50) -> recompute updates JAVA & OverallCompetency, restored in try-finally
// 3. Verified badge lifecycle (initial IOC_COMPLETED active=true, JAVA_MASTER grant on PUT 88 -> revoke with history on 2nd PUT 72 -> DELETE restores 80.33)
// 4. Zero-evidence skill (DOCKER) admin PUT -> DELETE cleans up skill_scores without orphan rows
// 5. Validation & lookup boundaries (400 missing/blank reason, score=-1/101, skillId=0/overflow; 404 unknown user/skill/override)
// 6. HS-05 Two-Key Door on /profiles/{userId}/competency & /badges across :8080 and :3000

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { BACKEND_BASE_URL, FRONTEND_BASE_URL, isReachable } from '../config.mjs';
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

const POSITION_1_SKILL_CODES = [
  'JAVA',
  'SPRING_BOOT',
  'SQL',
  'REST_API',
  'DOCKER',
  'GIT',
  'CLEAN_CODE'
];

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
    `${label}: error message must contain zero emoji`
  );
}

function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

describe('Tier 1: DG-03 Composite Competency & Verified Badges (Opaque-Box)', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let postgresAvailable = false;

  let cand1 = null;
  let cand2 = null;
  let cand3 = null;
  let hr2 = null;
  let admin1 = null;

  let javaSkillId = null;
  let dockerSkillId = null;
  let initialCand1TargetPositionId = null;

  async function restoreSeedState() {
    if (postgresAvailable) {
      await execPostgres(`
        UPDATE score_weights SET weight = 30 WHERE source = 'LMS';
        UPDATE score_weights SET weight = 20 WHERE source = 'EXAM';
        UPDATE score_weights SET weight = 25 WHERE source = 'INTERNSHIP';
        UPDATE score_weights SET weight = 25 WHERE source = 'MENTOR';
        DELETE FROM score_adjustments WHERE id > 1;
        DELETE FROM user_badges WHERE user_id IN (1, 2, 3);
        DELETE FROM candidate_targets WHERE user_id IN (1, 3);
      `);
      if (initialCand1TargetPositionId !== null) {
        await execPostgres(`
          INSERT INTO candidate_targets (user_id, position_id, chosen_at)
          VALUES (1, ${Number(initialCand1TargetPositionId)}, NOW())
          ON CONFLICT (user_id) DO UPDATE SET position_id = EXCLUDED.position_id, job_id = NULL;
        `);
      }
    }

    if (backendOnline && cand1?.token && cand3?.token) {
      const [r1, r3] = await Promise.all([
        http.post(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills/recompute`, {}, { headers: authHeaders(cand1.token) }),
        http.post(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills/recompute`, {}, { headers: authHeaders(cand3.token) })
      ]);
      assert.strictEqual(r1.status, 200, `cand1 restore recompute failed: ${r1.status}`);
      assert.strictEqual(r3.status, 200, `cand3 restore recompute failed: ${r3.status}`);
    }
  }

  before(async () => {
    [backendOnline, frontendOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL)
    ]);

    try {
      const check = await execPostgres('SELECT 1;');
      postgresAvailable = check === '1';
    } catch {
      postgresAvailable = false;
    }

    if (!backendOnline || !frontendOnline) {
      return;
    }

    [cand1, cand2, cand3, hr2, admin1] = await Promise.all([
      loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'candidate2@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'candidate3@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'admin1@rikkeijobs.test', DEV_SEED_PASSWORD)
    ]);

    if (postgresAvailable) {
      const existingTarget = await execPostgres('SELECT position_id FROM candidate_targets WHERE user_id = 1;');
      initialCand1TargetPositionId = /^\d+$/.test(existingTarget) ? Number(existingTarget) : null;
      javaSkillId = Number(await execPostgres("SELECT id FROM skills WHERE code = 'JAVA';"));
      dockerSkillId = Number(await execPostgres("SELECT id FROM skills WHERE code = 'DOCKER';"));
    }

    await restoreSeedState();
  });

  after(async () => {
    await restoreSeedState();
  });

  it('TC-T1-DG03-01: Should match hand-calculated 3-source JAVA (80.33), sourceContributions, and OverallCompetency for POSITION 1 across :8080 and :3000', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    // Establish the no-target precondition explicitly: DT-04 (V85) seeds a saved target for
    // candidate1, and restoreSeedState() in before() puts that initial target back. The PUT to
    // POSITION 1 later in this test (and restoreSeedState() in after()) re-establish it.
    if (postgresAvailable) {
      await execPostgres('DELETE FROM candidate_targets WHERE user_id = 1;');
    }

    // Without a DT-01 target selected, overall competency returns (null, null) on both :8080 and :3000
    const [empty8080, empty3000] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/competency`, { headers: authHeaders(cand1.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/profiles/me/competency`, { headers: authHeaders(cand1.token) })
    ]);
    assert.strictEqual(empty8080.status, 200);
    assert.strictEqual(empty3000.status, 200);
    assert.deepStrictEqual(empty8080.body, empty3000.body);
    assert.strictEqual(empty8080.body.score, null);
    assert.strictEqual(empty8080.body.level, null);

    // Verify 3-source JAVA score: (LMS 76.67 * 30 + EXAM 80.00 * 20 + INTERNSHIP 85.00 * 25) / 75 = 80.33
    const skillsRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills`, {
      headers: authHeaders(cand1.token)
    });
    assert.strictEqual(skillsRes.status, 200);
    const javaItem = skillsRes.body.find((s) => s.skill?.code === 'JAVA');
    assert.ok(javaItem, 'candidate1 must have JAVA skill item');
    assert.strictEqual(javaItem.verifiedScore, 80.33, `Expected JAVA verifiedScore 80.33, got ${javaItem.verifiedScore}`);
    assert.strictEqual(javaItem.level, 'ADVANCED');
    assert.strictEqual(javaItem.manuallyAdjusted, false);

    if (javaSkillId === null) {
      javaSkillId = javaItem.skill.id;
    }

    assert.ok(Array.isArray(javaItem.sourceContributions), 'sourceContributions must be an array');
    assert.strictEqual(javaItem.sourceContributions.length, 3, 'JAVA must have 3 verified source contributions');

    const bySource = new Map(javaItem.sourceContributions.map((c) => [c.source, c]));
    const lms = bySource.get('LMS');
    const exam = bySource.get('EXAM');
    const internship = bySource.get('INTERNSHIP');
    assert.ok(lms && exam && internship, 'JAVA must have LMS, EXAM, and INTERNSHIP contributions');

    assert.strictEqual(lms.score, 76.67);
    assert.strictEqual(lms.weight, 30);
    assert.strictEqual(lms.contribution, 30.67);

    assert.strictEqual(exam.score, 80);
    assert.strictEqual(exam.weight, 20);
    assert.strictEqual(exam.contribution, 21.33);

    assert.strictEqual(internship.score, 85);
    assert.strictEqual(internship.weight, 25);
    assert.strictEqual(internship.contribution, 28.33);

    const handComposite = round2(
      (lms.score * lms.weight + exam.score * exam.weight + internship.score * internship.weight) /
        (lms.weight + exam.weight + internship.weight)
    );
    assert.strictEqual(handComposite, 80.33);

    // Select POSITION 1 (Java Backend Fresher) and verify OverallCompetency matches mean of 7 target skills
    const positionsRes = await http.get(`${BACKEND_BASE_URL}/api/v1/target-positions`, {
      headers: authHeaders(cand1.token)
    });
    assert.strictEqual(positionsRes.status, 200);
    const javaBackendPos = positionsRes.body.find((p) => p.code === 'JAVA_BACKEND_FRESHER');
    assert.ok(javaBackendPos, 'JAVA_BACKEND_FRESHER target position must exist');

    const putTargetRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/me/target`,
      { positionId: javaBackendPos.id },
      { headers: authHeaders(cand1.token) }
    );
    assert.strictEqual(putTargetRes.status, 200);

    const skillScoreByCode = new Map(
      skillsRes.body.map((item) => [item.skill?.code, Number(item.verifiedScore ?? 0)])
    );
    const expectedOverall = round2(
      POSITION_1_SKILL_CODES.reduce((sum, code) => sum + (skillScoreByCode.get(code) ?? 0), 0) /
        POSITION_1_SKILL_CODES.length
    );

    const [comp8080, comp3000, selfById8080] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/competency`, { headers: authHeaders(cand1.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/profiles/me/competency`, { headers: authHeaders(cand1.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/${cand1.user.id}/competency`, { headers: authHeaders(cand1.token) })
    ]);
    assert.strictEqual(comp8080.status, 200);
    assert.strictEqual(comp3000.status, 200);
    assert.strictEqual(selfById8080.status, 200);
    assert.deepStrictEqual(comp8080.body, comp3000.body);
    assert.deepStrictEqual(comp8080.body, selfById8080.body);
    assert.strictEqual(comp8080.body.score, expectedOverall);
    assert.strictEqual(comp8080.body.score, 57.84);
    assert.strictEqual(comp8080.body.level, 'INTERMEDIATE');
  });

  it('TC-T1-DG03-02: Should reflect score_weights changes on recompute and restore 30/20/25/25 cleanly in try-finally', async () => {
    assert.ok(backendOnline && postgresAvailable, 'Backend and PostgreSQL container must be reachable');

    try {
      // Update INTERNSHIP weight from 25 -> 50 (active total weight = 30 + 20 + 50 = 100)
      await execPostgres("UPDATE score_weights SET weight = 50 WHERE source = 'INTERNSHIP';");

      const recomputeRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/profiles/me/skills/recompute`,
        {},
        { headers: authHeaders(cand1.token) }
      );
      assert.strictEqual(recomputeRes.status, 200);

      const javaItem = recomputeRes.body.find((s) => s.skill?.code === 'JAVA');
      assert.ok(javaItem, 'Recomputed skills must include JAVA');
      // (76.67 * 30 + 80.00 * 20 + 85.00 * 50) / 100 = 81.50
      assert.strictEqual(javaItem.verifiedScore, 81.5, `Expected weighted JAVA 81.5, got ${javaItem.verifiedScore}`);

      const bySource = new Map(javaItem.sourceContributions.map((c) => [c.source, c]));
      assert.strictEqual(bySource.get('LMS')?.contribution, 23);
      assert.strictEqual(bySource.get('EXAM')?.contribution, 16);
      assert.strictEqual(bySource.get('INTERNSHIP')?.weight, 50);
      assert.strictEqual(bySource.get('INTERNSHIP')?.contribution, 42.5);

      const compAfterWeight = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/competency`, {
        headers: authHeaders(cand1.token)
      });
      assert.strictEqual(compAfterWeight.status, 200);
      assert.ok(compAfterWeight.body.score > 57.84, 'Overall competency must increase after raising INTERNSHIP weight');
      assert.strictEqual(compAfterWeight.body.score, 58.25);
    } finally {
      await execPostgres(`
        UPDATE score_weights SET weight = 30 WHERE source = 'LMS';
        UPDATE score_weights SET weight = 20 WHERE source = 'EXAM';
        UPDATE score_weights SET weight = 25 WHERE source = 'INTERNSHIP';
        UPDATE score_weights SET weight = 25 WHERE source = 'MENTOR';
      `);
      const restoreRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/profiles/me/skills/recompute`,
        {},
        { headers: authHeaders(cand1.token) }
      );
      assert.strictEqual(restoreRes.status, 200);
      const restoredJava = restoreRes.body.find((s) => s.skill?.code === 'JAVA');
      assert.strictEqual(restoredJava?.verifiedScore, 80.33, 'JAVA must return to 80.33 after restoring weights');
    }
  });

  it('TC-T1-DG03-03: Should keep IOC_COMPLETED active initially, grant/revoke JAVA_MASTER with history across Admin 1st & 2nd PUT, and revert cleanly on DELETE', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');
    assert.ok(javaSkillId > 0, 'JAVA skillId must be resolved');

    // Initial badges: IOC_COMPLETED active=true from V34 final_score=8.5 >= 7; no JAVA_MASTER
    const [initBadges8080, initBadges3000] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/1/badges`, { headers: authHeaders(cand1.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/profiles/1/badges`, { headers: authHeaders(cand1.token) })
    ]);
    assert.strictEqual(initBadges8080.status, 200);
    assert.strictEqual(initBadges3000.status, 200);
    assert.deepStrictEqual(initBadges8080.body, initBadges3000.body);

    const iocBadge = initBadges8080.body.find((b) => b.code === 'IOC_COMPLETED');
    assert.ok(iocBadge, 'candidate1 must have IOC_COMPLETED badge initially');
    assert.strictEqual(iocBadge.active, true);
    assert.ok(typeof iocBadge.grantedAt === 'string' && iocBadge.grantedAt.length > 0);
    assert.strictEqual(iocBadge.revokedAt, null);
    assert.strictEqual(initBadges8080.body.some((b) => b.code === 'JAVA_MASTER'), false);

    // Admin 1st PUT: 88 -> 204, manuallyAdjusted=true, survives recompute, grants JAVA_MASTER
    const put1Res = await http.put(
      `${BACKEND_BASE_URL}/api/v1/admin/users/1/skills/${javaSkillId}/score`,
      { score: 88, reason: 'E2E verification override' },
      { headers: authHeaders(admin1.token) }
    );
    assert.strictEqual(put1Res.status, 204, `1st Admin PUT expected 204, got ${put1Res.status} (${put1Res.rawText})`);

    const afterPut1Skills = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills`, {
      headers: authHeaders(cand1.token)
    });
    assert.strictEqual(afterPut1Skills.status, 200);
    const javaPut1 = afterPut1Skills.body.find((s) => s.skill?.code === 'JAVA');
    assert.strictEqual(javaPut1?.verifiedScore, 88);
    assert.strictEqual(javaPut1?.manuallyAdjusted, true);
    assert.strictEqual(javaPut1?.level, 'EXPERT');

    const recomputeAfterPut1 = await http.post(
      `${BACKEND_BASE_URL}/api/v1/profiles/me/skills/recompute`,
      {},
      { headers: authHeaders(cand1.token) }
    );
    assert.strictEqual(recomputeAfterPut1.status, 200);
    assert.strictEqual(
      recomputeAfterPut1.body.find((s) => s.skill?.code === 'JAVA')?.verifiedScore,
      88,
      'Manual adjustment must persist across recompute'
    );

    const badgesAfterPut1 = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/1/badges`, {
      headers: authHeaders(cand1.token)
    });
    assert.strictEqual(badgesAfterPut1.status, 200);
    const javaMasterActive = badgesAfterPut1.body.find((b) => b.code === 'JAVA_MASTER');
    assert.ok(javaMasterActive, 'JAVA_MASTER must be granted when JAVA >= 85 from >= 2 sources');
    assert.strictEqual(javaMasterActive.active, true);
    assert.ok(typeof javaMasterActive.grantedAt === 'string' && javaMasterActive.grantedAt.length > 0);
    assert.strictEqual(javaMasterActive.revokedAt, null);

    // Admin 2nd PUT on same (1, javaSkillId): 72 -> must return 204 (no 500 unique index collision) & revoke JAVA_MASTER keeping history
    const put2Res = await http.put(
      `${FRONTEND_BASE_URL}/api/v1/admin/users/1/skills/${javaSkillId}/score`,
      { score: 72, reason: 'E2E lower score' },
      { headers: authHeaders(admin1.token) }
    );
    assert.strictEqual(put2Res.status, 204, `2nd Admin PUT expected 204, got ${put2Res.status} (${put2Res.rawText})`);

    const afterPut2Skills = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills`, {
      headers: authHeaders(cand1.token)
    });
    assert.strictEqual(afterPut2Skills.status, 200);
    const javaPut2 = afterPut2Skills.body.find((s) => s.skill?.code === 'JAVA');
    assert.strictEqual(javaPut2?.verifiedScore, 72);
    assert.strictEqual(javaPut2?.manuallyAdjusted, true);

    const badgesAfterPut2 = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/1/badges`, {
      headers: authHeaders(cand1.token)
    });
    assert.strictEqual(badgesAfterPut2.status, 200);
    const javaMasterRevoked = badgesAfterPut2.body.find((b) => b.code === 'JAVA_MASTER');
    assert.ok(javaMasterRevoked, 'Revoked JAVA_MASTER must remain in badge history');
    assert.strictEqual(javaMasterRevoked.active, false);
    assert.ok(typeof javaMasterRevoked.grantedAt === 'string' && javaMasterRevoked.grantedAt.length > 0);
    assert.ok(typeof javaMasterRevoked.revokedAt === 'string' && javaMasterRevoked.revokedAt.length > 0);

    if (postgresAvailable) {
      const adjCount = Number(
        await execPostgres(
          `SELECT COUNT(*) FROM score_adjustments WHERE user_id = 1 AND skill_id = ${javaSkillId} AND id > 1;`
        )
      );
      assert.strictEqual(adjCount, 2, 'Both 1st and 2nd adjustment rows must be recorded in audit history');
    }

    // Admin DELETE -> 204, returns JAVA to 80.33 (manuallyAdjusted=false); 2nd DELETE -> 404
    const del1Res = await http.delete(
      `${BACKEND_BASE_URL}/api/v1/admin/users/1/skills/${javaSkillId}/score`,
      { headers: authHeaders(admin1.token) }
    );
    assert.strictEqual(del1Res.status, 204, `Admin DELETE expected 204, got ${del1Res.status} (${del1Res.rawText})`);

    const afterDelSkills = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills`, {
      headers: authHeaders(cand1.token)
    });
    assert.strictEqual(afterDelSkills.status, 200);
    const javaAfterDel = afterDelSkills.body.find((s) => s.skill?.code === 'JAVA');
    assert.strictEqual(javaAfterDel?.verifiedScore, 80.33);
    assert.strictEqual(javaAfterDel?.manuallyAdjusted, false);

    const del2Res = await http.delete(
      `${BACKEND_BASE_URL}/api/v1/admin/users/1/skills/${javaSkillId}/score`,
      { headers: authHeaders(admin1.token) }
    );
    assertErrorContract(del2Res, 404, 'NOT_FOUND', '2nd DELETE on removed adjustment');
  });

  it('TC-T1-DG03-04: Should clean up skill_scores without orphan rows when Admin PUT & DELETE target a 0-evidence skill (DOCKER)', async () => {
    assert.ok(backendOnline && postgresAvailable, 'Backend and PostgreSQL container must be reachable');
    assert.ok(dockerSkillId > 0, 'DOCKER skillId must be resolved');

    for (const [label, actor] of [
      ['candidate1', cand1],
      ['candidate3', cand3]
    ]) {
      const userId = actor.user.id;
      const beforeCount = Number(
        await execPostgres(`SELECT COUNT(*) FROM skill_scores WHERE user_id = ${userId} AND skill_id = ${dockerSkillId};`)
      );
      assert.strictEqual(beforeCount, 0, `${label} must start with 0 skill_scores rows for DOCKER`);

      const putDocker = await http.put(
        `${BACKEND_BASE_URL}/api/v1/admin/users/${userId}/skills/${dockerSkillId}/score`,
        { score: 78, reason: `E2E zero-evidence override for ${label}` },
        { headers: authHeaders(admin1.token) }
      );
      assert.strictEqual(putDocker.status, 204, `Admin PUT DOCKER for ${label} expected 204, got ${putDocker.status}`);

      const midCount = Number(
        await execPostgres(`SELECT COUNT(*) FROM skill_scores WHERE user_id = ${userId} AND skill_id = ${dockerSkillId};`)
      );
      assert.strictEqual(midCount, 1, `${label} must create 1 skill_scores row for DOCKER override`);

      const skillsMid = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills`, {
        headers: authHeaders(actor.token)
      });
      assert.strictEqual(skillsMid.status, 200);
      const dockerItem = skillsMid.body.find((s) => s.skill?.code === 'DOCKER');
      assert.strictEqual(dockerItem?.verifiedScore, 78);
      assert.strictEqual(dockerItem?.manuallyAdjusted, true);

      const delDocker = await http.delete(
        `${BACKEND_BASE_URL}/api/v1/admin/users/${userId}/skills/${dockerSkillId}/score`,
        { headers: authHeaders(admin1.token) }
      );
      assert.strictEqual(delDocker.status, 204, `Admin DELETE DOCKER for ${label} expected 204, got ${delDocker.status}`);

      const afterCount = Number(
        await execPostgres(`SELECT COUNT(*) FROM skill_scores WHERE user_id = ${userId} AND skill_id = ${dockerSkillId};`)
      );
      assert.strictEqual(afterCount, 0, `${label} DOCKER skill_scores row must be deleted cleanly with no orphan`);
    }
  });

  it('TC-T1-DG03-05: Should enforce 400 VALIDATION_ERROR and 404 NOT_FOUND boundaries on Admin score adjustment endpoints', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(javaSkillId > 0, 'JAVA skillId must be resolved');

    const badRequests = [
      ['missing reason', javaSkillId, { score: 85 }],
      ['blank reason', javaSkillId, { score: 85, reason: '   ' }],
      ['score -1', javaSkillId, { score: -1, reason: 'Negative score boundary' }],
      ['score 101', javaSkillId, { score: 101, reason: 'Exceeds max score boundary' }],
      ['skillId 0', 0, { score: 85, reason: 'Zero skillId boundary' }],
      ['skillId overflow', 9999999999, { score: 85, reason: 'Overflow skillId boundary' }]
    ];

    for (const [label, skillParam, body] of badRequests) {
      const res = await http.put(
        `${BACKEND_BASE_URL}/api/v1/admin/users/1/skills/${skillParam}/score`,
        body,
        { headers: authHeaders(admin1.token) }
      );
      assertErrorContract(res, 400, 'VALIDATION_ERROR', `Admin PUT (${label})`);
    }

    const missingUserRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/admin/users/999999/skills/${javaSkillId}/score`,
      { score: 85, reason: 'Missing candidate boundary' },
      { headers: authHeaders(admin1.token) }
    );
    assertErrorContract(missingUserRes, 404, 'NOT_FOUND', 'Admin PUT userId=999999');

    const missingSkillRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/admin/users/1/skills/999/score`,
      { score: 85, reason: 'Missing skill boundary' },
      { headers: authHeaders(admin1.token) }
    );
    assertErrorContract(missingSkillRes, 404, 'NOT_FOUND', 'Admin PUT skillId=999');
  });

  it('TC-T1-DG03-06: Should enforce HS-05 Two-Key Door (PRIVATE/REJECTED 404 vs PUBLIC 200) and cross-candidate 404 on /competency and /badges across :8080 and :3000', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    // hr2 reading missing 999999 establishes canonical byte-identical 404 reference
    const [hr2MissingComp, hr2MissingBadges] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/999999/competency`, { headers: authHeaders(hr2.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/999999/badges`, { headers: authHeaders(hr2.token) })
    ]);
    assertErrorContract(hr2MissingComp, 404, 'NOT_FOUND', 'hr2->999999 competency');
    assertErrorContract(hr2MissingBadges, 404, 'NOT_FOUND', 'hr2->999999 badges');

    // hr2 reading PRIVATE candidate1 (1) & REJECTED candidate3 (3) -> 404 NOT_FOUND on :8080 and :3000
    for (const [label, targetId] of [
      ['PRIVATE candidate1', 1],
      ['REJECTED candidate3', 3]
    ]) {
      for (const baseUrl of [BACKEND_BASE_URL, FRONTEND_BASE_URL]) {
        const compRes = await http.get(`${baseUrl}/api/v1/profiles/${targetId}/competency`, {
          headers: authHeaders(hr2.token)
        });
        const badgeRes = await http.get(`${baseUrl}/api/v1/profiles/${targetId}/badges`, {
          headers: authHeaders(hr2.token)
        });
        assertErrorContract(compRes, 404, 'NOT_FOUND', `${label} competency (${baseUrl})`);
        assertErrorContract(badgeRes, 404, 'NOT_FOUND', `${label} badges (${baseUrl})`);
        assert.strictEqual(compRes.rawText, hr2MissingComp.rawText);
        assert.strictEqual(badgeRes.rawText, hr2MissingBadges.rawText);
      }
    }

    // hr2 reading PUBLIC candidate2 (2) -> 200 OK with :8080 and :3000 parity
    const [pubComp8080, pubComp3000, pubBadges8080, pubBadges3000] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/2/competency`, { headers: authHeaders(hr2.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/profiles/2/competency`, { headers: authHeaders(hr2.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/2/badges`, { headers: authHeaders(hr2.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/profiles/2/badges`, { headers: authHeaders(hr2.token) })
    ]);
    assert.strictEqual(pubComp8080.status, 200);
    assert.strictEqual(pubComp3000.status, 200);
    assert.deepStrictEqual(pubComp8080.body, pubComp3000.body);

    assert.strictEqual(pubBadges8080.status, 200);
    assert.strictEqual(pubBadges3000.status, 200);
    assert.ok(Array.isArray(pubBadges8080.body));
    assert.deepStrictEqual(pubBadges8080.body, pubBadges3000.body);

    // Cross-candidate isolation: cand1 -> PUBLIC cand2 returns byte-identical 404 NOT_FOUND
    const [c1MissingComp, c1MissingBadges, c1ToC2Comp, c1ToC2Badges] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/999999/competency`, { headers: authHeaders(cand1.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/999999/badges`, { headers: authHeaders(cand1.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/2/competency`, { headers: authHeaders(cand1.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/2/badges`, { headers: authHeaders(cand1.token) })
    ]);
    assertErrorContract(c1ToC2Comp, 404, 'NOT_FOUND', 'cand1->cand2 competency');
    assertErrorContract(c1ToC2Badges, 404, 'NOT_FOUND', 'cand1->cand2 badges');
    assert.strictEqual(c1ToC2Comp.rawText, c1MissingComp.rawText);
    assert.strictEqual(c1ToC2Badges.rawText, c1MissingBadges.rawText);
  });
});
