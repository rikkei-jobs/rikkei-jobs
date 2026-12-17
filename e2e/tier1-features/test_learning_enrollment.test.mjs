// Tier 1: Feature Coverage — DT-02 Supplementary LMS Course Suggestions, Enrollment & Tracking
// (Opaque-Box). Verifies mapping-driven suggestions from the DT-01 gap, LMS outage 503 persistence
// isolation, duplicate enrollment 409 ALREADY_ENROLLED, unmapped pair 400 VALIDATION_ERROR, and
// the IN_PROGRESS/COMPLETED refresh -> LMS verified evidence -> skill score -> gap-shrink loop.
// Restores mock memory and PostgreSQL candidate1 seed state in after() so Tier 2-4 stay clean.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { BACKEND_BASE_URL, FRONTEND_BASE_URL, MOCK_BASE_URL, SERVICE_KEY, isReachable } from '../config.mjs';
import { http } from '../helpers/http-client.mjs';
import {
  VIETNAMESE_DIACRITIC_REGEX,
  EMOJI_REGEX,
  authHeaders,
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

async function isMockContainerRunning() {
  try {
    const { stdout } = await execFileAsync('docker', ['inspect', '-f', '{{.State.Running}}', 'rikkei-mock']);
    return stdout.trim() === 'true';
  } catch {
    return false;
  }
}

async function ensureMockContainerUnpaused() {
  try {
    const { stdout } = await execFileAsync('docker', ['inspect', '-f', '{{.State.Paused}}', 'rikkei-mock']);
    if (stdout.trim() === 'true') {
      await execFileAsync('docker', ['unpause', 'rikkei-mock']);
    }
  } catch {
    // Ignore when not running inside Docker
  }
}

async function waitForMockReachable(maxAttempts = 30) {
  for (let i = 0; i < maxAttempts; i++) {
    if (await isReachable(`${MOCK_BASE_URL}/mock/requests`, 500)) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return false;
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

async function loginViaMockSso(lmsUserId) {
  const ticketRes = await http.post(
    `${MOCK_BASE_URL}/lms/sso/tickets`,
    { lmsUserId },
    { headers: { 'X-Service-Key': SERVICE_KEY } }
  );
  assert.strictEqual(ticketRes.status, 201, `Mock SSO ticket failed for ${lmsUserId}: ${ticketRes.status}`);
  assert.ok(ticketRes.body?.ticket, 'Mock SSO response must include ticket');

  const ssoRes = await http.post(`${BACKEND_BASE_URL}/api/v1/auth/sso`, { ticket: ticketRes.body.ticket });
  assert.strictEqual(ssoRes.status, 200, `Backend SSO login failed for ${lmsUserId}: ${ssoRes.status}`);
  assert.ok(ssoRes.body?.accessToken, `Missing SSO accessToken for ${lmsUserId}`);
  return { token: ssoRes.body.accessToken, user: ssoRes.body.user };
}

async function resetTransientState() {
  await http.post(`${MOCK_BASE_URL}/mock/reset`, {});
}

describe('Tier 1: DT-02 Supplementary LMS Course Suggestions (Opaque-Box)', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let mockOnline = false;
  let postgresAvailable = false;
  let mockContainerAvailable = false;
  let cand1;
  let originalTarget = null;

  before(async () => {
    backendOnline = await isReachable(`${BACKEND_BASE_URL}/api/v1/health`);
    frontendOnline = await isReachable(FRONTEND_BASE_URL);
    mockOnline = await isReachable(`${MOCK_BASE_URL}/mock/requests`);

    try {
      const check = await execPostgres('SELECT 1;');
      postgresAvailable = check === '1';
    } catch {
      postgresAvailable = false;
    }

    mockContainerAvailable = await isMockContainerRunning();

    if (!backendOnline || !frontendOnline || !mockOnline) {
      return;
    }

    cand1 = await loginViaMockSso('lms-sv-001');
    assert.strictEqual(cand1.user?.email, 'candidate1@rikkeijobs.test', 'SSO must sign in candidate1');

    const prevTargetRes = await http.get(`${BACKEND_BASE_URL}/api/v1/me/target`, {
      headers: authHeaders(cand1.token)
    });
    if (prevTargetRes.status === 200) {
      originalTarget = prevTargetRes.body;
    }

    // Deterministic target: Java Backend Fresher whose gap includes DOCKER.
    const putTarget = await http.put(
      `${BACKEND_BASE_URL}/api/v1/me/target`,
      { positionId: 1 },
      { headers: authHeaders(cand1.token) }
    );
    assert.strictEqual(putTarget.status, 200, `PUT /me/target failed: ${putTarget.status}`);

    // Keep transient enrollment state isolated per run.
    await resetTransientState();
  });

  after(async () => {
    try {
      if (mockContainerAvailable) {
        await ensureMockContainerUnpaused();
        if (!(await isReachable(`${MOCK_BASE_URL}/mock/requests`, 500))) {
          await execFileAsync('docker', ['start', 'rikkei-mock']);
          await waitForMockReachable();
        }
      }
      if (await isReachable(`${MOCK_BASE_URL}/mock/requests`, 500)) {
        await resetTransientState();
      }
    } finally {
      if (postgresAvailable && cand1?.user?.id) {
        const userId = Number(cand1.user.id);
        await execPostgres(`
          DELETE FROM enrollments WHERE user_id = ${userId};
          DELETE FROM external_records
          WHERE user_id = ${userId} AND source = 'LMS' AND source_code LIKE 'LMS-C-%';
          DELETE FROM skill_evidences
          WHERE user_id = ${userId} AND source = 'LMS' AND source_ref LIKE 'LMS-C-%';
          DELETE FROM gap_results WHERE user_id = ${userId};
        `);

        if (originalTarget?.type === 'POSITION' && originalTarget.id) {
          await http.put(
            `${BACKEND_BASE_URL}/api/v1/me/target`,
            { positionId: originalTarget.id },
            { headers: authHeaders(cand1.token) }
          );
        } else if (originalTarget?.type === 'JOB' && originalTarget.id) {
          await http.put(
            `${BACKEND_BASE_URL}/api/v1/me/target`,
            { jobId: originalTarget.id },
            { headers: authHeaders(cand1.token) }
          );
        } else {
          await execPostgres(`DELETE FROM candidate_targets WHERE user_id = ${userId};`);
        }
      }

      if (backendOnline && cand1?.token) {
        const recomputeRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/profiles/me/skills/recompute`,
          {},
          { headers: authHeaders(cand1.token) }
        );
        assert.strictEqual(
          recomputeRes.status,
          200,
          `Skill recompute cleanup failed: ${recomputeRes.status} (${recomputeRes.rawText})`
        );
      }
    }
  });

  it('TC-T1-DT02-01: Should suggest mapping-seeded LMS courses for missing skills with level bands across :8080 and :3000', async () => {
    assert.ok(backendOnline && frontendOnline && mockOnline, 'Backend, frontend proxy, and Mock must be reachable');

    const [res, proxyRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/me/course-suggestions`, {
        headers: authHeaders(cand1.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/me/course-suggestions`, {
        headers: authHeaders(cand1.token)
      })
    ]);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(proxyRes.status, 200);
    assert.deepStrictEqual(res.body, proxyRes.body, 'Course suggestions must match across :8080 and :3000');
    assert.ok(Array.isArray(res.body?.skills), 'Skills must be an array');

    const docker = res.body.skills.find((s) => s.skillCode === 'DOCKER');
    assert.ok(docker, 'DOCKER must be a missing skill for Java Backend Fresher');
    assert.strictEqual(docker.skillId, DOCKER_SKILL_ID);
    assert.strictEqual(docker.currentLevel, 'BASIC');
    assert.ok(docker.courses.length >= 1, 'DOCKER must have at least one suggested course');

    const course = docker.courses.find((c) => c.lmsCourseId === DOCKER_COURSE);
    assert.ok(course, 'Docker căn bản must be suggested for DOCKER');
    assert.strictEqual(course.courseName, 'Docker căn bản');
    assert.strictEqual(course.levelFrom, 'BASIC');
    assert.strictEqual(course.levelTo, 'INTERMEDIATE');
    assert.ok(course.lessonHint && course.lessonHint.length > 0, 'Lesson hint must be present');
    assert.strictEqual(course.enrollmentStatus, null, 'No enrollment must exist before enrolling');
  });

  it('TC-T1-DT02-02: Should return 503 EXTERNAL_UNAVAILABLE and persist zero enrollments when LMS is unavailable', async () => {
    assert.ok(backendOnline && mockOnline, 'Backend and Mock must be reachable');
    assert.ok(mockContainerAvailable, 'Docker rikkei-mock container must be available for outage test');

    const headers = authHeaders(cand1.token);

    try {
      await execFileAsync('docker', ['pause', 'rikkei-mock']);

      const failRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/enrollments`,
        { lmsCourseId: DOCKER_COURSE, skillId: DOCKER_SKILL_ID },
        { headers, timeoutMs: 25000 }
      );
      assertErrorContract(failRes, 503, 'EXTERNAL_UNAVAILABLE', 'Enroll while LMS unreachable');

      const listAfterFail = await http.get(`${BACKEND_BASE_URL}/api/v1/me/enrollments`, { headers });
      assert.strictEqual(listAfterFail.status, 200);
      assert.strictEqual(
        listAfterFail.body.some((e) => e.lmsCourseId === DOCKER_COURSE),
        false,
        'Failed LMS enrollment must never be persisted to Postgres'
      );
    } finally {
      await ensureMockContainerUnpaused();
      const recovered = await waitForMockReachable();
      assert.ok(recovered, 'rikkei-mock must become reachable again after outage test');
      await resetTransientState();
    }
  });

  it('TC-T1-DT02-03: Should enroll cleanly, reject a duplicate enrollment with 409 ALREADY_ENROLLED, and keep one row', async () => {
    assert.ok(backendOnline && frontendOnline && mockOnline, 'Backend, frontend proxy, and Mock must be reachable');
    const headers = authHeaders(cand1.token);

    const first = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/me/enrollments`,
      { lmsCourseId: DOCKER_COURSE, skillId: DOCKER_SKILL_ID },
      { headers }
    );
    assert.strictEqual(first.status, 201, `First enrollment must succeed: ${first.status} ${first.rawText}`);
    assert.strictEqual(first.body?.lmsCourseId, DOCKER_COURSE);
    assert.strictEqual(first.body?.skillId, DOCKER_SKILL_ID);
    assert.strictEqual(first.body?.status, 'ENROLLED');
    assert.strictEqual(first.body?.progress, 0);
    assert.strictEqual(first.body?.score, null);
    assert.strictEqual(first.body?.completedAt, null);

    const duplicate = await http.post(
      `${BACKEND_BASE_URL}/api/v1/me/enrollments`,
      { lmsCourseId: DOCKER_COURSE, skillId: DOCKER_SKILL_ID },
      { headers }
    );
    assertErrorContract(duplicate, 409, 'ALREADY_ENROLLED', 'Duplicate enrollment');

    const [listDirect, listProxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/me/enrollments`, { headers }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/me/enrollments`, { headers })
    ]);
    assert.strictEqual(listDirect.status, 200);
    assert.strictEqual(listProxy.status, 200);
    assert.deepStrictEqual(listDirect.body, listProxy.body, 'Enrollments list must match across :8080 and :3000');

    const rows = listDirect.body.filter((e) => e.lmsCourseId === DOCKER_COURSE);
    assert.strictEqual(rows.length, 1, 'Exactly one enrollment row must exist');
    assert.strictEqual(rows[0].status, 'ENROLLED');

    const suggestions = await http.get(`${BACKEND_BASE_URL}/api/v1/me/course-suggestions`, { headers });
    assert.strictEqual(suggestions.status, 200);
    const dockerCourse = suggestions.body.skills
      .find((s) => s.skillCode === 'DOCKER')
      ?.courses.find((c) => c.lmsCourseId === DOCKER_COURSE);
    assert.strictEqual(dockerCourse?.enrollmentStatus, 'ENROLLED');
  });

  it('TC-T1-DT02-04: Should reject an unmapped course/skill pair and invalid inputs with 400 VALIDATION_ERROR', async () => {
    assert.ok(backendOnline, 'Backend must be reachable');
    const headers = authHeaders(cand1.token);

    for (const [label, payload] of [
      ['unmapped pair', { lmsCourseId: 'LMS-C-GIT-01', skillId: DOCKER_SKILL_ID }],
      ['blank lmsCourseId', { lmsCourseId: '   ', skillId: DOCKER_SKILL_ID }],
      ['non-positive skillId', { lmsCourseId: DOCKER_COURSE, skillId: 0 }]
    ]) {
      const res = await http.post(`${BACKEND_BASE_URL}/api/v1/me/enrollments`, payload, { headers });
      assertErrorContract(res, 400, 'VALIDATION_ERROR', `Invalid enrollment [${label}]`);
    }

    const list = await http.get(`${BACKEND_BASE_URL}/api/v1/me/enrollments`, { headers });
    assert.strictEqual(list.status, 200);
    assert.strictEqual(
      list.body.some((e) => e.lmsCourseId === 'LMS-C-GIT-01'),
      false,
      'Unmapped course must never be persisted'
    );
  });

  it('TC-T1-DT02-05: Should track IN_PROGRESS, create LMS evidence on COMPLETED refresh, raise DOCKER verified score, and shrink gap', async () => {
    assert.ok(backendOnline && frontendOnline && mockOnline, 'Backend, frontend proxy, and Mock must be reachable');
    const headers = authHeaders(cand1.token);

    // Ensure exactly one enrollment exists.
    const listBefore = await http.get(`${BACKEND_BASE_URL}/api/v1/me/enrollments`, { headers });
    if (!listBefore.body.some((e) => e.lmsCourseId === DOCKER_COURSE)) {
      await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/enrollments`,
        { lmsCourseId: DOCKER_COURSE, skillId: DOCKER_SKILL_ID },
        { headers }
      );
    }

    const gapBefore = await http.get(`${BACKEND_BASE_URL}/api/v1/me/gap-analysis`, { headers });
    assert.strictEqual(gapBefore.status, 200);
    const readinessBefore = gapBefore.body.readiness;
    const dockerItemBefore = gapBefore.body.items.find((i) => i.skillCode === 'DOCKER');
    assert.ok(dockerItemBefore, 'DOCKER must be a deficit before completion');

    // Intermediate progress update: 50% IN_PROGRESS does not record completion evidence.
    const inProgressPatch = await http.patch(`${MOCK_BASE_URL}/mock/enrollments`, {
      lmsUserId: 'lms-sv-001',
      courseId: DOCKER_COURSE,
      progress: 50,
      status: 'IN_PROGRESS'
    });
    assert.strictEqual(inProgressPatch.status, 200);

    const midRefresh = await http.post(`${FRONTEND_BASE_URL}/api/v1/me/enrollments/refresh`, {}, { headers });
    assert.strictEqual(midRefresh.status, 200, `Midterm refresh failed: ${midRefresh.status} ${midRefresh.rawText}`);
    assert.strictEqual(midRefresh.body?.updated, 1);
    assert.strictEqual(midRefresh.body?.completed, 0);
    assert.deepStrictEqual(midRefresh.body?.skillDeltas, []);

    const midCourse = midRefresh.body.enrollments.find((e) => e.lmsCourseId === DOCKER_COURSE);
    assert.strictEqual(midCourse?.status, 'IN_PROGRESS');
    assert.strictEqual(midCourse?.progress, 50);

    // Mock LMS reports the course completed with a raw 9.2 score.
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

    const dockerDelta = refresh.body.skillDeltas.find((d) => d.skillCode === 'DOCKER');
    assert.ok(dockerDelta, 'DOCKER skill delta must be reported');
    assert.strictEqual(Number(dockerDelta.after), 92, 'Raw 9.2 must normalize to 92/100');

    // Verify LMS evidence was recorded and DOCKER verified score increased.
    const skillsAfter = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills`, { headers });
    assert.strictEqual(skillsAfter.status, 200);
    const dockerSkill = skillsAfter.body.find((s) => s.skill?.code === 'DOCKER');
    assert.ok(dockerSkill, 'DOCKER must appear in candidate skills after completion');
    assert.strictEqual(Number(dockerSkill.verifiedScore), 92);
    assert.ok(
      (dockerSkill.evidences || []).some(
        (ev) =>
          ev.source === 'LMS' &&
          ev.verified === true &&
          ev.title === 'Docker căn bản' &&
          Number(ev.score) === 92
      ),
      'DOCKER skill must include verified LMS evidence from Docker căn bản (92)'
    );

    const gapAfter = await http.get(`${BACKEND_BASE_URL}/api/v1/me/gap-analysis`, { headers });
    assert.strictEqual(gapAfter.status, 200);
    assert.ok(
      gapAfter.body.readiness > readinessBefore,
      `Readiness must rise: ${readinessBefore} -> ${gapAfter.body.readiness}`
    );
    assert.strictEqual(
      gapAfter.body.items.some((i) => i.skillCode === 'DOCKER'),
      false,
      'DOCKER must no longer be a deficit'
    );

    const suggestions = await http.get(`${BACKEND_BASE_URL}/api/v1/me/course-suggestions`, { headers });
    assert.strictEqual(
      suggestions.body.skills.some((s) => s.skillCode === 'DOCKER'),
      false,
      'DOCKER must drop out of suggestions once satisfied'
    );
  });
});
