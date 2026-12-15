// Tier 1: Feature Coverage — DT-03 Supplementary Learning Path (Opaque-Box).
// Verifies V60 seeds (candidate1 PENDING + history, candidate2 DONE + readinessAtStart=14),
// 404 when target/path is absent, step ordering (mandatory first, gap descending, 1-2 courses per skill),
// archive-on-regenerate, DT-02 enrollment/completion -> DONE + doneAt + % & currentReadiness lift,
// auto-archive on PUT /me/target, 401/403 RBAC, and concurrent POST /me/learning-path serialization.
// Restores candidate1 V60 seed, cleans candidate3 test rows, and preserves candidate2 V60 seed in after().

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { BACKEND_BASE_URL, FRONTEND_BASE_URL, MOCK_BASE_URL, isReachable } from '../config.mjs';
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

const DOCKER_COURSE = 'LMS-C-DOCKER-01';
const DOCKER_SKILL_ID = 9;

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

describe('Tier 1: DT-03 Supplementary Learning Path (Opaque-Box)', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let mockOnline = false;
  let postgresAvailable = false;

  let cand1 = null;
  let cand2 = null;
  let cand3 = null;
  let hr1 = null;
  let hr2 = null;
  let mentor1 = null;
  let staff1 = null;
  let admin1 = null;

  async function restoreCandidate1AndCandidate3() {
    try {
      if (await isReachable(`${MOCK_BASE_URL}/mock/requests`, 500)) {
        await http.post(`${MOCK_BASE_URL}/mock/reset`, {});
      }
    } finally {
      if (postgresAvailable && cand1?.user?.id && cand3?.user?.id) {
        const cand1Id = Number(cand1.user.id);
        const cand3Id = Number(cand3.user.id);
        await execPostgres(`
          DELETE FROM enrollments WHERE user_id IN (${cand1Id}, ${cand3Id});
          DELETE FROM external_records
          WHERE user_id = ${cand1Id} AND source = 'LMS' AND source_code LIKE 'LMS-C-%';
          DELETE FROM skill_evidences
          WHERE user_id = ${cand1Id} AND source = 'LMS' AND source_ref LIKE 'LMS-C-%';
          DELETE FROM gap_results WHERE user_id IN (${cand1Id}, ${cand3Id});
          DELETE FROM learning_path_steps
          WHERE path_id IN (SELECT id FROM learning_paths WHERE user_id = ${cand1Id} AND id > 2);
          DELETE FROM learning_paths WHERE user_id = ${cand1Id} AND id > 2;
          UPDATE learning_paths SET status = 'ACTIVE' WHERE id = 2 AND user_id = ${cand1Id};
          UPDATE learning_path_steps SET status = 'PENDING', done_at = NULL WHERE path_id = 2;
          DELETE FROM learning_path_steps
          WHERE path_id IN (SELECT id FROM learning_paths WHERE user_id = ${cand3Id});
          DELETE FROM learning_paths WHERE user_id = ${cand3Id};
          DELETE FROM candidate_targets WHERE user_id IN (${cand1Id}, ${cand3Id});
        `);
      }

      if (backendOnline && cand1?.token && cand3?.token) {
        const [recompute1, recompute3] = await Promise.all([
          http.post(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills/recompute`, {}, { headers: authHeaders(cand1.token) }),
          http.post(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills/recompute`, {}, { headers: authHeaders(cand3.token) })
        ]);
        assert.strictEqual(recompute1.status, 200, `cand1 recompute failed: ${recompute1.status}`);
        assert.strictEqual(recompute3.status, 200, `cand3 recompute failed: ${recompute3.status}`);
      }
    }
  }

  before(async () => {
    [backendOnline, frontendOnline, mockOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL),
      isReachable(`${MOCK_BASE_URL}/mock/requests`)
    ]);

    try {
      const check = await execPostgres('SELECT 1;');
      postgresAvailable = check === '1';
    } catch {
      postgresAvailable = false;
    }

    if (!backendOnline || !frontendOnline || !mockOnline) {
      return;
    }

    [cand1, cand2, cand3, hr1, hr2, mentor1, staff1, admin1] = await Promise.all([
      loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'candidate2@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'candidate3@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'hr1@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'mentor1@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'staff1@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'admin1@rikkeijobs.test', DEV_SEED_PASSWORD)
    ]);

    assert.strictEqual(cand1.user?.email, 'candidate1@rikkeijobs.test');
    assert.strictEqual(cand2.user?.email, 'candidate2@rikkeijobs.test');
    assert.strictEqual(cand3.user?.email, 'candidate3@rikkeijobs.test');

    await restoreCandidate1AndCandidate3();
  });

  after(async () => {
    await restoreCandidate1AndCandidate3();
  });

  it('TC-T1-DT03-01: Should preserve V60 seeds for candidate2 (DONE, readinessAtStart=14) and candidate1 (PENDING, readinessAtStart=71, history) across :8080 and :3000', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    // candidate2 V60 seed: ACTIVE POSITION 1, readiness_at_start = 14, DONE step with doneAt, 7 radarSkills
    const [c2Direct, c2Proxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, { headers: authHeaders(cand2.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/me/learning-path`, { headers: authHeaders(cand2.token) })
    ]);
    assert.strictEqual(c2Direct.status, 200, `candidate2 GET /me/learning-path failed: ${c2Direct.status}`);
    assert.strictEqual(c2Proxy.status, 200);
    assert.deepStrictEqual(c2Direct.body, c2Proxy.body, 'candidate2 learning path must match across :8080 and :3000');
    assert.strictEqual(c2Direct.body.status, 'ACTIVE');
    assert.strictEqual(c2Direct.body.targetType, 'POSITION');
    assert.strictEqual(c2Direct.body.targetId, 1);
    assert.strictEqual(c2Direct.body.targetCode, 'JAVA_BACKEND_FRESHER');
    assert.strictEqual(c2Direct.body.readinessAtStart, 14);
    assert.strictEqual(c2Direct.body.completionPercent, 100);
    assert.ok(Array.isArray(c2Direct.body.steps) && c2Direct.body.steps.length === 1);
    assert.strictEqual(c2Direct.body.steps[0].skillCode, 'DOCKER');
    assert.strictEqual(c2Direct.body.steps[0].lmsCourseId, DOCKER_COURSE);
    assert.strictEqual(c2Direct.body.steps[0].status, 'DONE');
    assert.ok(c2Direct.body.steps[0].doneAt, 'candidate2 V60 DONE step must include doneAt');
    assert.strictEqual(c2Direct.body.radarSkills?.length, 7, 'JAVA_BACKEND_FRESHER must expose 7 radar axes');

    // candidate1 V60 seed: ACTIVE POSITION 1, readiness_at_start = 71, PENDING DOCKER step, ARCHIVED POSITION 2 history
    // (GET /me/learning-path succeeds with 200 even when candidate_targets is absent)
    const c1Seed = await http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, {
      headers: authHeaders(cand1.token)
    });
    assert.strictEqual(c1Seed.status, 200, `candidate1 GET /me/learning-path failed: ${c1Seed.status}`);
    assert.strictEqual(c1Seed.body.status, 'ACTIVE');
    assert.strictEqual(c1Seed.body.targetType, 'POSITION');
    assert.strictEqual(c1Seed.body.targetId, 1);
    assert.strictEqual(c1Seed.body.readinessAtStart, 71);
    assert.strictEqual(c1Seed.body.radarSkills?.length, 7);
    const c1Satisfied = c1Seed.body.radarSkills.filter((r) => Number(r.gap) === 0).length;
    assert.strictEqual(
      c1Seed.body.currentReadiness,
      Math.round((100 * c1Satisfied) / c1Seed.body.radarSkills.length),
      'currentReadiness must match satisfied ratio of radarSkills'
    );
    assert.strictEqual(c1Seed.body.completionPercent, 0);
    assert.strictEqual(c1Seed.body.steps[0]?.skillCode, 'DOCKER');
    assert.strictEqual(c1Seed.body.steps[0]?.status, 'PENDING');
    assert.strictEqual(c1Seed.body.steps[0]?.doneAt, null);
    assert.ok(
      (c1Seed.body.history || []).some(
        (h) => h.status === 'ARCHIVED' && h.targetId === 2 && h.readinessAtStart === 20
      ),
      'candidate1 V60 seed must include ARCHIVED POSITION 2 history entry'
    );
  });

  it('TC-T1-DT03-02: Should return 404 when target or path is missing and order generated steps by mandatory-first, descending gap, and 1-2 courses per skill', async () => {
    assert.ok(backendOnline && frontendOnline && mockOnline, 'Backend, frontend proxy, and mock must be reachable');
    const cand3Headers = authHeaders(cand3.token);

    try {
      // candidate3 starts with no learning path and no target -> both GET and POST return 404 NOT_FOUND
      const [missingGet, missingPost] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, { headers: cand3Headers }),
        http.post(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, {}, { headers: cand3Headers })
      ]);
      assertErrorContract(missingGet, 404, 'NOT_FOUND', 'candidate3 GET without active path');
      assertErrorContract(missingPost, 404, 'NOT_FOUND', 'candidate3 POST without target');

      // Choose JOB 1 (has both mandatory=true: JAVA gap ~25, SPRING_BOOT gap 70 and mandatory=false: DOCKER gap 60)
      const putJob = await http.put(
        `${BACKEND_BASE_URL}/api/v1/me/target`,
        { jobId: 1 },
        { headers: cand3Headers }
      );
      assert.strictEqual(putJob.status, 200, `candidate3 PUT /me/target jobId=1 failed: ${putJob.status}`);

      const jobPathRes = await http.post(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, {}, { headers: cand3Headers });
      assert.strictEqual(jobPathRes.status, 201, `candidate3 POST JOB 1 path failed: ${jobPathRes.rawText}`);
      const jobPath = jobPathRes.body;
      assert.strictEqual(jobPath.targetType, 'JOB');
      assert.strictEqual(jobPath.targetId, 1);
      assert.strictEqual(jobPath.status, 'ACTIVE');
      assert.ok(Array.isArray(jobPath.radarSkills) && jobPath.radarSkills.length === 5, 'JOB 1 must expose 5 radar axes');
      assert.ok(jobPath.steps.length >= 3, `Expected >= 3 steps for candidate3 JOB 1, got ${jobPath.steps.length}`);

      const radarBySkillId = new Map(jobPath.radarSkills.map((r) => [r.skillId, r]));
      const stepCountBySkill = new Map();
      let seenOptional = false;
      let prevMandatory = null;
      let prevGap = Number.POSITIVE_INFINITY;

      for (let idx = 0; idx < jobPath.steps.length; idx++) {
        const step = jobPath.steps[idx];
        assert.strictEqual(step.stepOrder, idx + 1, 'stepOrder must be sequential starting at 1');
        const radar = radarBySkillId.get(step.skillId);
        assert.ok(radar, `Radar must include skill ${step.skillCode}`);
        assert.ok(Number(radar.required) >= 0 && Number(radar.current) >= 0);

        stepCountBySkill.set(step.skillId, (stepCountBySkill.get(step.skillId) || 0) + 1);
        assert.ok(stepCountBySkill.get(step.skillId) <= 2, `At most 2 courses allowed per skill (${step.skillCode})`);

        if (radar.mandatory) {
          assert.strictEqual(seenOptional, false, `Mandatory skill ${step.skillCode} must precede optional skills`);
        } else {
          seenOptional = true;
        }
        if (prevMandatory === radar.mandatory) {
          assert.ok(
            Number(radar.gap) <= prevGap,
            `Within mandatory=${radar.mandatory}, gap must be descending (${prevGap} -> ${radar.gap})`
          );
        }
        prevMandatory = radar.mandatory;
        prevGap = Number(radar.gap);
      }

      const javaIdx = jobPath.steps.findIndex((s) => s.skillCode === 'JAVA');
      const dockerIdx = jobPath.steps.findIndex((s) => s.skillCode === 'DOCKER');
      assert.ok(javaIdx >= 0 && dockerIdx > javaIdx, 'Mandatory JAVA (smaller gap) must appear before optional DOCKER (larger gap)');

      // Switch target to POSITION 1 -> verify descending gap across all 5 mapped missing skills
      const putPos = await http.put(
        `${BACKEND_BASE_URL}/api/v1/me/target`,
        { positionId: 1 },
        { headers: cand3Headers }
      );
      assert.strictEqual(putPos.status, 200, `candidate3 PUT /me/target positionId=1 failed: ${putPos.status}`);

      const posPathRes = await http.post(`${FRONTEND_BASE_URL}/api/v1/me/learning-path`, {}, { headers: cand3Headers });
      assert.strictEqual(posPathRes.status, 201, `candidate3 POST POSITION 1 path failed: ${posPathRes.rawText}`);
      const posPath = posPathRes.body;
      assert.strictEqual(posPath.targetType, 'POSITION');
      assert.strictEqual(posPath.targetId, 1);
      assert.ok(posPath.steps.length >= 4, `Expected >= 4 mapped steps for candidate3 POSITION 1, got ${posPath.steps.length}`);
      assert.ok(
        (posPath.history || []).some((h) => h.targetType === 'JOB' && h.targetId === 1 && h.status === 'ARCHIVED'),
        'Switching target must archive JOB 1 path into history'
      );

      const posRadarBySkill = new Map(posPath.radarSkills.map((r) => [r.skillId, r]));
      const posCounts = new Map();
      let prevPosGap = Number.POSITIVE_INFINITY;
      for (let idx = 0; idx < posPath.steps.length; idx++) {
        const step = posPath.steps[idx];
        assert.strictEqual(step.stepOrder, idx + 1);
        const count = (posCounts.get(step.skillId) || 0) + 1;
        posCounts.set(step.skillId, count);
        assert.ok(count <= 2, `Max 2 courses per skill (${step.skillCode})`);
        const gapVal = Number(posRadarBySkill.get(step.skillId)?.gap ?? 0);
        assert.ok(gapVal <= prevPosGap, `POSITION 1 steps must sort by descending gap (${prevPosGap} -> ${gapVal})`);
        prevPosGap = gapVal;
      }
    } finally {
      if (postgresAvailable && cand3?.user?.id) {
        const cand3Id = Number(cand3.user.id);
        await execPostgres(`
          DELETE FROM gap_results WHERE user_id = ${cand3Id};
          DELETE FROM learning_path_steps
          WHERE path_id IN (SELECT id FROM learning_paths WHERE user_id = ${cand3Id});
          DELETE FROM learning_paths WHERE user_id = ${cand3Id};
          DELETE FROM candidate_targets WHERE user_id = ${cand3Id};
        `);
      }
    }
  });

  it('TC-T1-DT03-03: Should generate an ordered path from the DT-01 gap and archive the previous path on regenerate', async () => {
    assert.ok(backendOnline && mockOnline, 'Backend and Mock must be reachable');
    const headers = authHeaders(cand1.token);

    const putTarget = await http.put(
      `${BACKEND_BASE_URL}/api/v1/me/target`,
      { positionId: 1 },
      { headers }
    );
    assert.strictEqual(putTarget.status, 200, `PUT /me/target failed: ${putTarget.status}`);

    const gap = await http.get(`${BACKEND_BASE_URL}/api/v1/me/gap-analysis`, { headers });
    assert.strictEqual(gap.status, 200);
    const dockerDeficit = gap.body.items.find((i) => i.skillCode === 'DOCKER');
    assert.ok(dockerDeficit, 'DOCKER must be a deficit for candidate1 on POSITION 1');

    const first = await http.post(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, {}, { headers });
    assert.strictEqual(first.status, 201, `Generate path failed: ${first.status} ${first.rawText}`);
    assert.strictEqual(first.body?.status, 'ACTIVE');
    assert.strictEqual(first.body?.targetType, 'POSITION');
    assert.strictEqual(first.body?.targetId, 1);
    assert.strictEqual(first.body?.readinessAtStart, gap.body.readiness);
    assert.strictEqual(first.body?.currentReadiness, gap.body.readiness);
    assert.strictEqual(first.body?.completionPercent, 0);
    assert.ok(Array.isArray(first.body?.steps) && first.body.steps.length >= 1);
    assert.ok(
      first.body.steps.some((s) => s.skillCode === 'DOCKER' && s.lmsCourseId === DOCKER_COURSE && s.status === 'PENDING'),
      'Generated path must contain PENDING DOCKER step with LMS-C-DOCKER-01'
    );
    assert.strictEqual(first.body.radarSkills?.length, 7);

    const second = await http.post(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, {}, { headers });
    assert.strictEqual(second.status, 201, `Second generate failed: ${second.status} ${second.rawText}`);
    assert.notStrictEqual(second.body.id, first.body.id, 'Regeneration must create a new path');
    assert.ok(
      (second.body.history || []).some((h) => h.id === first.body.id && h.status === 'ARCHIVED'),
      'Previous ACTIVE path must be archived in history'
    );

    const read = await http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, { headers });
    assert.strictEqual(read.status, 200);
    assert.strictEqual(read.body.id, second.body.id, 'GET must return the newest ACTIVE path');
    assert.strictEqual(read.body.status, 'ACTIVE');
  });

  it('TC-T1-DT03-04: Should transition step PENDING -> DOING -> DONE with doneAt on DT-02 enrollment + completion refresh and raise currentReadiness', async () => {
    assert.ok(backendOnline && frontendOnline && mockOnline, 'Backend, frontend proxy, and Mock must be reachable');
    const headers = authHeaders(cand1.token);

    const before = await http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, { headers });
    assert.strictEqual(before.status, 200);
    const readinessAtStart = before.body.readinessAtStart;
    assert.strictEqual(before.body.completionPercent, 0);

    const enroll = await http.post(
      `${BACKEND_BASE_URL}/api/v1/me/enrollments`,
      { lmsCourseId: DOCKER_COURSE, skillId: DOCKER_SKILL_ID },
      { headers }
    );
    assert.strictEqual(enroll.status, 201, `Enroll failed: ${enroll.status} ${enroll.rawText}`);

    const inProgress = await http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, { headers });
    assert.strictEqual(inProgress.status, 200);
    const doingStep = inProgress.body.steps.find((s) => s.skillCode === 'DOCKER');
    assert.ok(doingStep, 'DOCKER step must exist');
    assert.strictEqual(doingStep.status, 'DOING', 'Enrolled step must transition to DOING');
    assert.strictEqual(doingStep.doneAt, null, 'DOING step must not have doneAt');

    const patched = await http.patch(`${MOCK_BASE_URL}/mock/enrollments`, {
      lmsUserId: 'lms-sv-001',
      courseId: DOCKER_COURSE,
      progress: 100,
      score: 9.2,
      status: 'COMPLETED'
    });
    assert.strictEqual(patched.status, 200, `Mock PATCH failed: ${patched.status}`);

    const refresh = await http.post(`${BACKEND_BASE_URL}/api/v1/me/enrollments/refresh`, {}, { headers });
    assert.strictEqual(refresh.status, 200, `Refresh failed: ${refresh.status} ${refresh.rawText}`);
    assert.strictEqual(refresh.body?.completed, 1);

    const [afterDirect, afterProxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, { headers }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/me/learning-path`, { headers })
    ]);
    assert.strictEqual(afterDirect.status, 200);
    assert.strictEqual(afterProxy.status, 200);
    assert.deepStrictEqual(afterDirect.body, afterProxy.body, 'Completed path must match across :8080 and :3000');

    const doneStep = afterDirect.body.steps.find((s) => s.skillCode === 'DOCKER');
    assert.ok(doneStep, 'DOCKER step must exist');
    assert.strictEqual(doneStep.status, 'DONE', 'Completed enrollment must transition step to DONE');
    assert.ok(doneStep.doneAt && !Number.isNaN(Date.parse(doneStep.doneAt)), 'DONE step must carry valid doneAt');
    assert.strictEqual(doneStep.progress, 100);
    const doneCount = afterDirect.body.steps.filter((s) => s.status === 'DONE').length;
    const expectedCompletionPercent = Math.round((100 * doneCount) / afterDirect.body.steps.length);
    assert.ok(afterDirect.body.completionPercent > 0, `Completion percent must rise above 0, got ${afterDirect.body.completionPercent}`);
    assert.strictEqual(afterDirect.body.completionPercent, expectedCompletionPercent, 'Completion percent must match DONE step ratio');
    assert.strictEqual(afterDirect.body.readinessAtStart, readinessAtStart, 'readinessAtStart must stay frozen');
    assert.ok(
      afterDirect.body.currentReadiness > readinessAtStart,
      `currentReadiness must rise above readinessAtStart: ${readinessAtStart} -> ${afterDirect.body.currentReadiness}`
    );
    const dockerRadar = afterDirect.body.radarSkills.find((r) => r.skillCode === 'DOCKER');
    assert.ok(dockerRadar && Number(dockerRadar.gap) === 0, 'DOCKER radar gap must drop to 0 after completion');
  });

  it('TC-T1-DT03-05: Should move previous path to ARCHIVED in history and create a new ACTIVE path when switching target via PUT /api/v1/me/target', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');
    const headers = authHeaders(cand1.token);

    const beforeSwitch = await http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, { headers });
    assert.strictEqual(beforeSwitch.status, 200);
    const prevPathId = beforeSwitch.body.id;
    const prevCompletionPercent = beforeSwitch.body.completionPercent;
    const prevDoneCount = beforeSwitch.body.steps.filter((s) => s.status === 'DONE').length;

    const putTarget2 = await http.put(
      `${FRONTEND_BASE_URL}/api/v1/me/target`,
      { positionId: 2 },
      { headers }
    );
    assert.strictEqual(putTarget2.status, 200, `Switch target to POSITION 2 failed: ${putTarget2.status}`);
    assert.strictEqual(putTarget2.body?.code, 'FRONTEND_REACTJS_FRESHER');

    const afterSwitch = await http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, { headers });
    assert.strictEqual(afterSwitch.status, 200);
    assert.notStrictEqual(afterSwitch.body.id, prevPathId, 'Target switch must produce a new ACTIVE path');
    assert.strictEqual(afterSwitch.body.status, 'ACTIVE');
    assert.strictEqual(afterSwitch.body.targetType, 'POSITION');
    assert.strictEqual(afterSwitch.body.targetId, 2);
    assert.strictEqual(afterSwitch.body.targetCode, 'FRONTEND_REACTJS_FRESHER');
    assert.strictEqual(afterSwitch.body.radarSkills?.length, 5);
    assert.ok(
      afterSwitch.body.steps.some((s) => s.skillCode === 'REACTJS'),
      'New POSITION 2 path must include REACTJS step'
    );

    const archivedPrev = (afterSwitch.body.history || []).find((h) => h.id === prevPathId);
    assert.ok(archivedPrev, 'Previous POSITION 1 path must appear in history');
    assert.strictEqual(archivedPrev.status, 'ARCHIVED');
    assert.strictEqual(archivedPrev.targetId, 1);
    assert.strictEqual(archivedPrev.completionPercent, prevCompletionPercent);
    assert.strictEqual(archivedPrev.completedSteps, prevDoneCount);
    assert.ok(archivedPrev.archivedAt, 'Archived history entry must include archivedAt');
  });

  it('TC-T1-DT03-06: Should enforce 401/403 RBAC across :8080 and :3000 and serialize concurrent POST /api/v1/me/learning-path calls cleanly', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    for (const [originLabel, baseUrl] of [
      [':8080', BACKEND_BASE_URL],
      [':3000', FRONTEND_BASE_URL]
    ]) {
      assertErrorContract(
        await http.get(`${baseUrl}/api/v1/me/learning-path`),
        401,
        'UNAUTHORIZED',
        `${originLabel} anonymous GET /me/learning-path`
      );
      assertErrorContract(
        await http.post(`${baseUrl}/api/v1/me/learning-path`, {}),
        401,
        'UNAUTHORIZED',
        `${originLabel} anonymous POST /me/learning-path`
      );
    }

    for (const [roleName, actor] of [
      ['HR', hr2],
      ['MENTOR', mentor1],
      ['STAFF', staff1],
      ['ADMIN', admin1]
    ]) {
      const h = authHeaders(actor.token);
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, { headers: h }),
        403,
        'FORBIDDEN',
        `${roleName} GET /me/learning-path`
      );
      assertErrorContract(
        await http.post(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, {}, { headers: h }),
        403,
        'FORBIDDEN',
        `${roleName} POST /me/learning-path`
      );
    }

    assertErrorContract(
      await http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, { headers: authHeaders(hr1.token) }),
      403,
      'MUST_CHANGE_PASSWORD',
      'hr1 GET /me/learning-path'
    );
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, {}, { headers: authHeaders(hr1.token) }),
      403,
      'MUST_CHANGE_PASSWORD',
      'hr1 POST /me/learning-path'
    );

    // Concurrent POST /me/learning-path calls must serialize under advisory lock without 409/500
    const cand1Headers = authHeaders(cand1.token);
    const concurrentResponses = await Promise.all([
      http.post(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, {}, { headers: cand1Headers }),
      http.post(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, {}, { headers: cand1Headers }),
      http.post(`${FRONTEND_BASE_URL}/api/v1/me/learning-path`, {}, { headers: cand1Headers })
    ]);
    for (let i = 0; i < concurrentResponses.length; i++) {
      assert.strictEqual(
        concurrentResponses[i].status,
        201,
        `Concurrent POST #${i + 1} expected 201, got ${concurrentResponses[i].status} (${concurrentResponses[i].rawText})`
      );
    }

    const activeAfterConcurrent = await http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, {
      headers: cand1Headers
    });
    assert.strictEqual(activeAfterConcurrent.status, 200);
    assert.strictEqual(activeAfterConcurrent.body.status, 'ACTIVE');

    if (postgresAvailable) {
      const activeCount = await execPostgres(
        `SELECT COUNT(*) FROM learning_paths WHERE user_id = ${Number(cand1.user.id)} AND status = 'ACTIVE';`
      );
      assert.strictEqual(activeCount, '1', 'Only 1 ACTIVE learning path must exist after concurrent generation');
    }

    // candidate2 V60 seed must remain completely untouched
    const c2Verify = await http.get(`${BACKEND_BASE_URL}/api/v1/me/learning-path`, {
      headers: authHeaders(cand2.token)
    });
    assert.strictEqual(c2Verify.status, 200);
    assert.strictEqual(c2Verify.body.readinessAtStart, 14);
    assert.strictEqual(c2Verify.body.steps[0]?.status, 'DONE');
  });
});
