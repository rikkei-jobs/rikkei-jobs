// Tier 1: Feature Coverage — DG-04 Mentor Evaluation Tasks & Evaluation Form
// Verifies DG-04 acceptance criteria A1, A2, A3, A5 and fixes K8/K9/K10/K12/K13/K14/K16
// across :8080 and :3000 within sign-in budget (+1 password, +1 SSO).
// Ephemeral internship fixtures use E2E-DG04- prefix and are cleaned up by ID in after().

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  BACKEND_BASE_URL,
  FRONTEND_BASE_URL,
  MOCK_BASE_URL,
  SERVICE_KEY,
  isReachable
} from '../config.mjs';
import { http } from '../helpers/http-client.mjs';
import {
  DEV_SEED_PASSWORD,
  authHeaders,
  loginUser,
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);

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

async function loginMentor1ViaMockSso() {
  const ticketRes = await http.post(
    `${MOCK_BASE_URL}/lms/sso/tickets`,
    { lmsUserId: 'lms-mt-001' },
    { headers: { 'X-Service-Key': SERVICE_KEY } }
  );
  assert.strictEqual(ticketRes.status, 201, `Mock SSO ticket failed for lms-mt-001: ${ticketRes.status}`);
  assert.ok(ticketRes.body?.ticket, 'Mock SSO response must include ticket for lms-mt-001');

  const ssoRes = await http.post(`${BACKEND_BASE_URL}/api/v1/auth/sso`, { ticket: ticketRes.body.ticket });
  assert.strictEqual(ssoRes.status, 200, `Backend SSO login failed for lms-mt-001: ${ssoRes.status}`);
  assert.ok(ssoRes.body?.accessToken, 'Missing SSO accessToken for lms-mt-001');
  return {
    token: ssoRes.body.accessToken,
    user: ssoRes.body.user
  };
}

describe('Tier 1: DG-04 Mentor Evaluation Tasks & Evaluation Form', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let mockOnline = false;

  let mentor1Auth = null;
  let mentor2Auth = null;
  let internshipTemplate = null;

  const insertedInternshipIds = [];
  const insertedTaskIds = [];
  const suiteRunPrefix = `E2E-DG04-N-${crypto.randomBytes(6).toString('hex')}`;
  let batchAlpha = null;
  let batchBeta = null;
  let batchMentor2 = null;

  async function insertEphemeralInternship({ userId, batchId, batchName, mentorEmail, endDateSql, tasks = [] }) {
    assert.ok(batchId.startsWith('E2E-DG04-'), `Refusing non-ephemeral batchId ${batchId}`);
    const sql = `
      WITH ins AS (
        INSERT INTO internships (user_id, batch_id, batch_name, mentor_email, start_date, end_date)
        VALUES (${Number(userId)}, '${batchId.replace(/'/g, "''")}', '${batchName.replace(/'/g, "''")}', '${mentorEmail.replace(/'/g, "''")}', DATE '2026-10-01', ${endDateSql})
        RETURNING id
      )
      SELECT id FROM ins;
    `;
    const rawId = await execPostgres(sql);
    const idLine = rawId.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^\d+$/.test(l)).pop();
    const internshipId = Number(idLine);
    assert.ok(Number.isInteger(internshipId) && internshipId > 0, `Expected inserted internship id, got "${rawId}"`);
    insertedInternshipIds.push(internshipId);

    for (const task of tasks) {
      const taskSql = `
        WITH ins AS (
          INSERT INTO internship_tasks (internship_id, title, accepted_score, accepted_at)
          VALUES (${internshipId}, '${task.title.replace(/'/g, "''")}', ${task.acceptedScore}, TIMESTAMPTZ '2026-10-20T09:00:00Z')
          RETURNING id
        )
        SELECT id FROM ins;
      `;
      const rawTaskId = await execPostgres(taskSql);
      const taskIdLine = rawTaskId.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^\d+$/.test(l)).pop();
      const taskId = Number(taskIdLine);
      assert.ok(Number.isInteger(taskId) && taskId > 0, `Expected inserted task id, got "${rawTaskId}"`);
      insertedTaskIds.push(taskId);
    }

    return batchId;
  }

  before(async () => {
    [backendOnline, frontendOnline, mockOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL),
      isReachable(`${MOCK_BASE_URL}/mock/requests`)
    ]);

    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');
    assert.ok(mockOnline, 'Mock LMS service must be reachable');

    const probe = await execPostgres('SELECT 1;');
    assert.strictEqual(probe, '1', 'rikkei-postgres must be reachable for DG-04 E2E fixture setup');

    // Within sign-in budget: +1 SSO (lms-mt-001) and +1 password (mentor2)
    mentor1Auth = await loginMentor1ViaMockSso();
    mentor2Auth = await loginUser(BACKEND_BASE_URL, 'mentor2@rikkeijobs.test', DEV_SEED_PASSWORD);

    const templatesRes = await http.get(`${BACKEND_BASE_URL}/api/v1/evaluation-templates?context=INTERNSHIP`, {
      headers: authHeaders(mentor1Auth.token)
    });
    assert.strictEqual(templatesRes.status, 200);
    internshipTemplate = templatesRes.body.find((t) => t.name === 'Java Backend – Thực tập');
    assert.ok(internshipTemplate && internshipTemplate.criteria.length === 5, 'Internship template required');

    batchAlpha = await insertEphemeralInternship({
      userId: 1,
      batchId: `${suiteRunPrefix}-ALPHA`,
      batchName: 'Đợt DG04 Alpha',
      mentorEmail: 'mentor1@rikkeijobs.test',
      endDateSql: "DATE '2026-12-20'",
      tasks: [
        { title: 'Xây dựng API chấm điểm DG04', acceptedScore: 9.0 },
        { title: 'Viết test tích hợp Flyway V25', acceptedScore: 8.5 }
      ]
    });
    batchBeta = await insertEphemeralInternship({
      userId: 2,
      batchId: `${suiteRunPrefix}-BETA`,
      batchName: 'Đợt DG04 Beta',
      mentorEmail: 'mentor1@rikkeijobs.test',
      endDateSql: 'NULL'
    });
    batchMentor2 = await insertEphemeralInternship({
      userId: 1,
      batchId: `${suiteRunPrefix}-M2`,
      batchName: 'Đợt DG04 Mentor2',
      mentorEmail: 'mentor2@rikkeijobs.test',
      endDateSql: "DATE '2026-12-25'"
    });
  });

  after(async () => {
    if (insertedTaskIds.length > 0) {
      await execPostgres(`DELETE FROM internship_tasks WHERE id IN (${insertedTaskIds.join(', ')});`);
    }
    if (insertedInternshipIds.length > 0) {
      await execPostgres(`DELETE FROM internships WHERE id IN (${insertedInternshipIds.join(', ')});`);
    }
    if (backendOnline) {
      const remaining = await execPostgres("SELECT count(*) FROM internships WHERE batch_id LIKE 'E2E-DG04-%';");
      assert.strictEqual(remaining, '0', `Expected 0 remaining E2E-DG04- internship rows, found ${remaining}`);
    }
  });

  it('TC-T1-DG04-01: A1 & K13 — Mentors see only own internship/interview tasks with roundNo, roundName, deadline, batchId filter, and strict query validation', async () => {
    const m1InterviewRes = await http.get(`${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks?context=INTERVIEW`, {
      headers: authHeaders(mentor1Auth.token)
    });
    assert.strictEqual(m1InterviewRes.status, 200, `mentor1 INTERVIEW tasks failed: ${m1InterviewRes.rawText}`);
    assert.strictEqual(m1InterviewRes.body.context, 'INTERVIEW');
    const m1RoundIds = m1InterviewRes.body.items.map((item) => item.interviewRoundId);
    assert.ok(m1RoundIds.includes(1) && m1RoundIds.includes(2) && m1RoundIds.includes(3), 'mentor1 must see rounds 1, 2, 3');
    assert.ok(!m1RoundIds.includes(4) && !m1RoundIds.includes(5) && !m1RoundIds.includes(6), 'mentor1 must NOT see rounds 4, 5, 6');
    for (const item of m1InterviewRes.body.items) {
      assert.ok(Number.isInteger(item.roundNo) && item.roundNo >= 1, 'INTERVIEW item must include roundNo');
      assert.ok(typeof item.roundName === 'string' && item.roundName.length > 0, 'INTERVIEW item must include roundName');
      assert.ok(typeof item.deadline === 'string' && item.deadline.length > 0, 'INTERVIEW item must include deadline');
    }

    const m2InterviewRes = await http.get(`${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks?context=INTERVIEW`, {
      headers: authHeaders(mentor2Auth.token)
    });
    assert.strictEqual(m2InterviewRes.status, 200);
    assert.strictEqual(m2InterviewRes.body.total, 1, 'mentor2 must see exactly 1 interview round');
    assert.strictEqual(m2InterviewRes.body.items[0].interviewRoundId, 4);
    assert.strictEqual(m2InterviewRes.body.items[0].roundNo, 2);
    assert.strictEqual(m2InterviewRes.body.items[0].roundName, 'Vòng 2: Phỏng vấn quản lý kỹ thuật');

    const m1InternRes = await http.get(`${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks?context=INTERNSHIP`, {
      headers: authHeaders(mentor1Auth.token)
    });
    assert.strictEqual(m1InternRes.status, 200);
    const m1Batches = new Map(m1InternRes.body.items.map((i) => [i.batchId, i]));
    assert.ok(m1Batches.has(batchAlpha), 'mentor1 must see batchAlpha');
    assert.ok(m1Batches.has(batchBeta), 'mentor1 must see batchBeta');
    assert.ok(!m1Batches.has(batchMentor2), 'mentor1 must NOT see batchMentor2');
    assert.strictEqual(m1Batches.get(batchAlpha).batchName, 'Đợt DG04 Alpha');
    assert.strictEqual(m1Batches.get(batchAlpha).deadline, '2026-12-20');
    assert.strictEqual(m1Batches.get(batchBeta).deadline, null);

    const m1FilteredRes = await http.get(
      `${FRONTEND_BASE_URL}/api/v1/mentor/evaluation-tasks?context=INTERNSHIP&batchId=${encodeURIComponent(batchAlpha)}`,
      { headers: authHeaders(mentor1Auth.token) }
    );
    assert.strictEqual(m1FilteredRes.status, 200);
    assert.strictEqual(m1FilteredRes.body.total, 1);
    assert.strictEqual(m1FilteredRes.body.items[0].batchId, batchAlpha);

    const m2InternRes = await http.get(`${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks?context=INTERNSHIP`, {
      headers: authHeaders(mentor2Auth.token)
    });
    assert.strictEqual(m2InternRes.status, 200);
    const m2BatchIds = m2InternRes.body.items.map((i) => i.batchId);
    assert.ok(m2BatchIds.includes(batchMentor2), 'mentor2 must see batchMentor2');
    assert.ok(!m2BatchIds.includes(batchAlpha) && !m2BatchIds.includes(batchBeta), 'mentor2 must NOT see mentor1 batches');

    // K13 validation: batchId with INTERVIEW -> 400; missing/invalid context -> 400
    for (const badQuery of [
      '?context=INTERVIEW&batchId=IOC-JB-2026-09',
      '?context=INVALID',
      ''
    ]) {
      const badRes = await http.get(`${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks${badQuery}`, {
        headers: authHeaders(mentor1Auth.token)
      });
      assert.strictEqual(badRes.status, 400, `Expected 400 for query "${badQuery}", got ${badRes.status}`);
      assertUnifiedErrorResponse(badRes);
      assert.strictEqual(badRes.body.code, 'VALIDATION_ERROR');
    }
  });

  it('TC-T1-DG04-02: A2, A3, A5 & K16 — Draft persistence (score 0), remainingCount tracking, duplicate 409, and submit immutability across :8080 and :3000', async () => {
    const beforeTasks = await http.get(`${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks?context=INTERNSHIP`, {
      headers: authHeaders(mentor1Auth.token)
    });
    assert.strictEqual(beforeTasks.status, 200);
    const remainingBefore = beforeTasks.body.remainingCount;
    const alphaBefore = beforeTasks.body.items.find((i) => i.batchId === batchAlpha);
    assert.strictEqual(alphaBefore?.status, 'NOT_STARTED');

    // Create draft
    const createRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/evaluations`,
      {
        templateId: internshipTemplate.id,
        userId: 1,
        context: 'INTERNSHIP',
        batchId: batchAlpha,
        overallComment: 'Khởi tạo nháp DG-04',
        scores: []
      },
      { headers: authHeaders(mentor1Auth.token) }
    );
    assert.strictEqual(createRes.status, 201, `Create draft failed: ${createRes.rawText}`);
    const evalId = createRes.body.id;
    assert.strictEqual(createRes.body.status, 'DRAFT');
    assert.ok(Array.isArray(createRes.body.templateCriteria) && createRes.body.templateCriteria.length === 5, 'K16 templateCriteria required');

    // K10/D3: Duplicate create for same (mentor, task) -> 409 CONFLICT
    const dupRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/evaluations`,
      {
        templateId: internshipTemplate.id,
        userId: 1,
        context: 'INTERNSHIP',
        batchId: batchAlpha,
        scores: []
      },
      { headers: authHeaders(mentor1Auth.token) }
    );
    assert.strictEqual(dupRes.status, 409);
    assertUnifiedErrorResponse(dupRes);
    assert.strictEqual(dupRes.body.code, 'CONFLICT');

    // Save draft with score 0 via :3000 and verify GET /evaluations/{id} persists (A2)
    const firstCriterion = internshipTemplate.criteria[0];
    const putDraftRes = await http.put(
      `${FRONTEND_BASE_URL}/api/v1/evaluations/${evalId}`,
      {
        overallComment: 'Nháp đã lưu có điểm 0',
        scores: [{ criterionId: firstCriterion.id, score: 0, comment: 'Điểm 0 hợp lệ' }]
      },
      { headers: authHeaders(mentor1Auth.token) }
    );
    assert.strictEqual(putDraftRes.status, 200);

    const getDraftRes = await http.get(`${FRONTEND_BASE_URL}/api/v1/evaluations/${evalId}`, {
      headers: authHeaders(mentor1Auth.token)
    });
    assert.strictEqual(getDraftRes.status, 200);
    assert.strictEqual(getDraftRes.body.status, 'DRAFT');
    assert.strictEqual(getDraftRes.body.overallComment, 'Nháp đã lưu có điểm 0');
    const savedZero = getDraftRes.body.scores.find((s) => s.criterionId === firstCriterion.id);
    assert.strictEqual(savedZero?.score, 0, 'Score 0 must persist in draft');

    const draftTasks = await http.get(`${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks?context=INTERNSHIP`, {
      headers: authHeaders(mentor1Auth.token)
    });
    assert.strictEqual(draftTasks.status, 200);
    assert.strictEqual(draftTasks.body.remainingCount, remainingBefore, 'DRAFT task must still count in remainingCount');
    const alphaDraft = draftTasks.body.items.find((i) => i.batchId === batchAlpha);
    assert.strictEqual(alphaDraft?.status, 'DRAFT');
    assert.strictEqual(alphaDraft?.evaluationId, evalId);

    // F1 / D6: Clearing score with null must persist on server while null comment preserves stored comment
    const putClearRes = await http.put(
      `${FRONTEND_BASE_URL}/api/v1/evaluations/${evalId}`,
      {
        overallComment: null,
        scores: [{ criterionId: firstCriterion.id, score: null, comment: null }]
      },
      { headers: authHeaders(mentor1Auth.token) }
    );
    assert.strictEqual(putClearRes.status, 200);

    const getClearedRes = await http.get(`${BACKEND_BASE_URL}/api/v1/evaluations/${evalId}`, {
      headers: authHeaders(mentor1Auth.token)
    });
    assert.strictEqual(getClearedRes.status, 200);
    const clearedFirst = getClearedRes.body.scores.find((s) => s.criterionId === firstCriterion.id);
    assert.strictEqual(clearedFirst?.score, null, 'Score null must clear stored score in draft');
    assert.strictEqual(
      clearedFirst?.comment,
      'Điểm 0 hợp lệ',
      'Null comment must preserve stored comment'
    );

    // Complete all criteria & submit (A3 & A5)
    const putFullRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/evaluations/${evalId}`,
      {
        overallComment: 'Hoàn tất đánh giá DG-04',
        scores: internshipTemplate.criteria.map((c, idx) => ({
          criterionId: c.id,
          score: idx === 0 ? 0 : 75,
          comment: `Tiêu chí ${idx + 1}`
        }))
      },
      { headers: authHeaders(mentor1Auth.token) }
    );
    assert.strictEqual(putFullRes.status, 200);

    const submitRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/evaluations/${evalId}/submit`,
      {},
      { headers: authHeaders(mentor1Auth.token) }
    );
    assert.strictEqual(submitRes.status, 200);

    const afterSubmitTasks = await http.get(`${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks?context=INTERNSHIP`, {
      headers: authHeaders(mentor1Auth.token)
    });
    assert.strictEqual(afterSubmitTasks.status, 200);
    assert.strictEqual(
      afterSubmitTasks.body.remainingCount,
      remainingBefore - 1,
      'Submitting task must decrement remainingCount by 1'
    );
    const alphaSubmitted = afterSubmitTasks.body.items.find((i) => i.batchId === batchAlpha);
    assert.strictEqual(alphaSubmitted?.status, 'SUBMITTED');

    // Subsequent PUT after submit -> 409 CONFLICT (A3)
    const putAfterSubmitRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/evaluations/${evalId}`,
      { overallComment: 'Cố sửa sau khi gửi', scores: [] },
      { headers: authHeaders(mentor1Auth.token) }
    );
    assert.strictEqual(putAfterSubmitRes.status, 409);
    assert.strictEqual(putAfterSubmitRes.body?.code, 'CONFLICT');
  });

  it('TC-T1-DG04-03: K8 & K14 — Server-side assignment guard (400/404) and candidate-summary without PII', async () => {
    // Missing batchId on INTERNSHIP -> 400
    const missingBatchCreate = await http.post(
      `${BACKEND_BASE_URL}/api/v1/evaluations`,
      { templateId: internshipTemplate.id, userId: 1, context: 'INTERNSHIP', scores: [] },
      { headers: authHeaders(mentor1Auth.token) }
    );
    assert.strictEqual(missingBatchCreate.status, 400);
    assert.strictEqual(missingBatchCreate.body?.code, 'VALIDATION_ERROR');

    // Foreign task (mentor1 -> batchMentor2) vs nonexistent batch -> indistinguishable 404
    const foreignCreate = await http.post(
      `${BACKEND_BASE_URL}/api/v1/evaluations`,
      { templateId: internshipTemplate.id, userId: 1, context: 'INTERNSHIP', batchId: batchMentor2, scores: [] },
      { headers: authHeaders(mentor1Auth.token) }
    );
    const missingCreate = await http.post(
      `${BACKEND_BASE_URL}/api/v1/evaluations`,
      { templateId: internshipTemplate.id, userId: 1, context: 'INTERNSHIP', batchId: 'NONEXISTENT-BATCH', scores: [] },
      { headers: authHeaders(mentor1Auth.token) }
    );
    assert.strictEqual(foreignCreate.status, 404);
    assert.strictEqual(missingCreate.status, 404);
    assert.strictEqual(foreignCreate.rawText, missingCreate.rawText);

    // K14: candidate-summary for assigned INTERNSHIP task (via :3000)
    const summaryRes = await http.get(
      `${FRONTEND_BASE_URL}/api/v1/mentor/evaluation-tasks/candidate-summary?context=INTERNSHIP&userId=1&batchId=${encodeURIComponent(batchAlpha)}`,
      { headers: authHeaders(mentor1Auth.token) }
    );
    assert.strictEqual(summaryRes.status, 200, `candidate-summary failed: ${summaryRes.rawText}`);
    assert.strictEqual(summaryRes.body.userId, 1);
    assert.ok(Array.isArray(summaryRes.body.skills) && summaryRes.body.skills.length > 0, 'candidate-summary must include skills');
    assert.ok(Array.isArray(summaryRes.body.internshipTasks) && summaryRes.body.internshipTasks.length === 2, 'candidate-summary must include batch tasks');
    assert.strictEqual(summaryRes.body.email, undefined, 'candidate-summary must NOT expose email PII');
    assert.strictEqual(summaryRes.body.phone, undefined, 'candidate-summary must NOT expose phone PII');

    // K14: unassigned batch -> indistinguishable 404
    const foreignSummary = await http.get(
      `${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks/candidate-summary?context=INTERNSHIP&userId=1&batchId=${encodeURIComponent(batchMentor2)}`,
      { headers: authHeaders(mentor1Auth.token) }
    );
    const missingSummary = await http.get(
      `${BACKEND_BASE_URL}/api/v1/mentor/evaluation-tasks/candidate-summary?context=INTERNSHIP&userId=1&batchId=NONEXISTENT-BATCH`,
      { headers: authHeaders(mentor1Auth.token) }
    );
    assert.strictEqual(foreignSummary.status, 404);
    assert.strictEqual(missingSummary.status, 404);
    assert.strictEqual(foreignSummary.rawText, missingSummary.rawText);
  });

  it('TC-T1-DG04-04: D5 — Frontend Nginx :3000 serves SPA shell for /mentor/evaluations routes', async () => {
    for (const spaPath of ['/mentor/evaluations', '/mentor/evaluations/new', '/mentor/evaluations/1']) {
      const res = await http.get(`${FRONTEND_BASE_URL}${spaPath}`);
      assert.strictEqual(res.status, 200, `${spaPath} expected 200, got ${res.status}`);
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      assert.ok(contentType.includes('text/html'), `${spaPath} expected text/html, got ${contentType}`);
      assert.ok(res.rawText.includes('id="root"'), `${spaPath} must serve React SPA index.html`);
    }
  });
});
