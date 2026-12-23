// Tier 1: Feature Coverage — AI-03 AI Interview Practice by JD
// Exercises POST /api/v1/me/interview-practices, POST .../questions/{qid}/answer,
// POST .../finish, GET list/detail under AI_PROVIDER=mock, plus blank-answer no-AI guard,
// history reopen, pagination, RBAC/ownership and JD validation.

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
const PRACTICES = '/api/v1/me/interview-practices';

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

describe('Tier 1: AI-03 AI Interview Practice by JD', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let postgresAvailable = false;
  let maxAiLogIdBefore = 0;
  const createdPracticeIds = [];

  let candidate1Auth = null;
  let candidate2Auth = null;
  let hr1Auth = null;
  let hr2Auth = null;
  let mentor1Auth = null;
  let staff1Auth = null;
  let admin1Auth = null;

  before(async () => {
    [backendOnline, frontendOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL)
    ]);

    try {
      const check = await queryPostgresScalar('SELECT 1;');
      postgresAvailable = check === '1';
      if (postgresAvailable) {
        maxAiLogIdBefore = Number(
          await queryPostgresScalar('SELECT COALESCE(MAX(id), 0) FROM ai_logs;')
        );
      }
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
    }
  });

  after(async () => {
    if (!postgresAvailable) return;

    const idsToDelete = [...new Set(createdPracticeIds)]
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 1);
    if (idsToDelete.length > 0) {
      const joined = idsToDelete.join(',');
      await queryPostgresScalar(`DELETE FROM practice_questions WHERE practice_id IN (${joined});`);
      await queryPostgresScalar(`DELETE FROM interview_practices WHERE id IN (${joined});`);
    }

    if (Number.isInteger(maxAiLogIdBefore) && maxAiLogIdBefore >= 0) {
      await queryPostgresScalar(`
        WITH deleted_logs AS (
          DELETE FROM ai_logs
          WHERE id > ${maxAiLogIdBefore} AND feature = 'PRACTICE'
          RETURNING user_id, (created_at AT TIME ZONE 'UTC')::date AS log_date, status
        ),
        deltas AS (
          SELECT user_id, log_date, count(*)::int AS used
          FROM deleted_logs
          WHERE status <> 'BLOCKED'
          GROUP BY user_id, log_date
        )
        UPDATE ai_usage u
        SET count = GREATEST(0, u.count - d.used)
        FROM deltas d
        WHERE u.user_id = d.user_id AND u.date = d.log_date;
        DELETE FROM ai_usage WHERE count <= 0;
      `);
    }
  });

  async function startPractice(auth, jobId = 1, baseUrl = BACKEND_BASE_URL) {
    const res = await http.post(
      `${baseUrl}${PRACTICES}`,
      { jobId },
      { headers: authHeaders(auth.token) }
    );
    assert.strictEqual(res.status, 201, `create practice failed: ${res.rawText}`);
    if (Number.isInteger(res.body?.id)) {
      createdPracticeIds.push(res.body.id);
    }
    return res.body;
  }

  it('TC-T1-AI03-01: generates exactly 5 questions (3 TECH + 2 BEHAVIOR) for an open JD under mock provider', async () => {
    assert.ok(backendOnline, 'Backend must be reachable');
    const practice = await startPractice(candidate1Auth, 1);

    assert.ok(Number.isInteger(practice.id) && practice.id > 0);
    assert.strictEqual(practice.jobId, 1);
    assert.ok(practice.jobTitle.length > 0, 'jobTitle must be populated');
    assert.strictEqual(practice.status, 'IN_PROGRESS');
    assert.strictEqual(practice.overallScore, null);
    assert.strictEqual(practice.summary, null);
    assert.strictEqual(practice.questions.length, 5);

    const tech = practice.questions.filter((q) => q.type === 'TECH');
    const behavior = practice.questions.filter((q) => q.type === 'BEHAVIOR');
    assert.strictEqual(tech.length, 3, 'Expected 3 TECH questions');
    assert.strictEqual(behavior.length, 2, 'Expected 2 BEHAVIOR questions');
    for (const [idx, question] of practice.questions.entries()) {
      assert.strictEqual(question.qOrder, idx + 1);
      assert.ok(question.question.length > 10);
      assert.strictEqual(question.answer, null);
      assert.strictEqual(question.score, null);
      assert.strictEqual(EMOJI_REGEX.test(question.question), false);
    }

    // GET detail matches the create payload.
    const detail = await http.get(`${BACKEND_BASE_URL}${PRACTICES}/${practice.id}`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assert.strictEqual(detail.status, 200);
    assert.strictEqual(detail.body.questions.length, 5);
    assert.strictEqual(detail.body.jobId, 1);
  });

  it('TC-T1-AI03-02: rejects a blank answer with 400 VALIDATION_ERROR without calling AI', async () => {
    assert.ok(backendOnline, 'Backend must be reachable');
    const practice = await startPractice(candidate1Auth, 1);
    const questionId = practice.questions[0].id;

    const logsBefore = Number(
      await queryPostgresScalar("SELECT count(*) FROM ai_logs WHERE feature = 'PRACTICE'")
    );
    const usageBefore = Number(
      await queryPostgresScalar('SELECT COALESCE(sum(count), 0) FROM ai_usage')
    );

    const blankRes = await http.post(
      `${BACKEND_BASE_URL}${PRACTICES}/${practice.id}/questions/${questionId}/answer`,
      { answer: '   ' },
      { headers: authHeaders(candidate1Auth.token) }
    );
    assertErrorContract(blankRes, 400, 'VALIDATION_ERROR', 'blank practice answer');

    const missingRes = await http.post(
      `${BACKEND_BASE_URL}${PRACTICES}/${practice.id}/questions/${questionId}/answer`,
      {},
      { headers: authHeaders(candidate1Auth.token) }
    );
    assertErrorContract(missingRes, 400, 'VALIDATION_ERROR', 'missing practice answer');

    const logsAfter = Number(
      await queryPostgresScalar("SELECT count(*) FROM ai_logs WHERE feature = 'PRACTICE'")
    );
    const usageAfter = Number(
      await queryPostgresScalar('SELECT COALESCE(sum(count), 0) FROM ai_usage')
    );
    assert.strictEqual(logsAfter, logsBefore, 'Blank answer must not create an AI log');
    assert.strictEqual(usageAfter, usageBefore, 'Blank answer must not consume AI quota');

    const detail = await http.get(`${BACKEND_BASE_URL}${PRACTICES}/${practice.id}`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assert.strictEqual(detail.status, 200);
    assert.strictEqual(detail.body.questions[0].answer, null);
    assert.strictEqual(detail.body.questions[0].score, null);
  });

  it('TC-T1-AI03-03: scores all 5 answers (0-10 + feedback/suggestion), finishes with average/summary, and reopens history', async () => {
    assert.ok(backendOnline, 'Backend must be reachable');
    const practice = await startPractice(candidate1Auth, 1);

    for (const [idx, question] of practice.questions.entries()) {
      const res = await http.post(
        `${BACKEND_BASE_URL}${PRACTICES}/${practice.id}/questions/${question.id}/answer`,
        { answer: `Câu trả lời chi tiết số ${idx + 1} cho câu hỏi phỏng vấn.` },
        { headers: authHeaders(candidate1Auth.token) }
      );
      assert.strictEqual(res.status, 200, `answer ${idx + 1} failed: ${res.rawText}`);
      assert.strictEqual(res.body.answer, `Câu trả lời chi tiết số ${idx + 1} cho câu hỏi phỏng vấn.`);
      assert.ok(
        typeof res.body.score === 'number' && res.body.score >= 0 && res.body.score <= 10,
        'score must be a number in [0, 10]'
      );
      assert.ok(res.body.feedback.length > 0);
      assert.ok(res.body.feedback.includes('Đúng:'), 'feedback must include the 3-criteria breakdown');
      assert.ok(res.body.feedback.includes('Đủ:'));
      assert.ok(res.body.feedback.includes('Rõ ràng:'));
      assert.ok(res.body.suggestion.length > 0);
      assert.strictEqual(EMOJI_REGEX.test(res.body.feedback), false);
      assert.strictEqual(EMOJI_REGEX.test(res.body.suggestion), false);
    }

    const doneRes = await http.post(
      `${BACKEND_BASE_URL}${PRACTICES}/${practice.id}/finish`,
      {},
      { headers: authHeaders(candidate1Auth.token) }
    );
    assert.strictEqual(doneRes.status, 200, `finish failed: ${doneRes.rawText}`);
    assert.strictEqual(doneRes.body.status, 'DONE');
    assert.strictEqual(doneRes.body.overallScore, 7.5);
    assert.ok(doneRes.body.summary.includes('Điểm mạnh'));
    assert.ok(doneRes.body.summary.includes('Điểm cần cải thiện'));
    assert.strictEqual(doneRes.body.questions.length, 5);

    // Idempotent finish.
    const doneAgain = await http.post(
      `${BACKEND_BASE_URL}${PRACTICES}/${practice.id}/finish`,
      {},
      { headers: authHeaders(candidate1Auth.token) }
    );
    assert.strictEqual(doneAgain.status, 200);
    assert.strictEqual(doneAgain.body.overallScore, 7.5);

    // Answering after finish is rejected.
    const afterDone = await http.post(
      `${BACKEND_BASE_URL}${PRACTICES}/${practice.id}/questions/${practice.questions[0].id}/answer`,
      { answer: 'Không được trả lời sau khi kết thúc' },
      { headers: authHeaders(candidate1Auth.token) }
    );
    assertErrorContract(afterDone, 409, 'PRACTICE_ALREADY_DONE', 'answer after finish');

    // Reopen history: every question has answer, score, feedback, suggestion.
    const reopened = await http.get(`${BACKEND_BASE_URL}${PRACTICES}/${practice.id}`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assert.strictEqual(reopened.status, 200);
    assert.strictEqual(reopened.body.status, 'DONE');
    assert.strictEqual(reopened.body.overallScore, 7.5);
    assert.strictEqual(reopened.body.questions.length, 5);
    for (const question of reopened.body.questions) {
      assert.ok(question.answer && question.answer.length > 0);
      assert.ok(typeof question.score === 'number');
      assert.ok(question.feedback && question.feedback.length > 0);
      assert.ok(question.suggestion && question.suggestion.length > 0);
    }

    // History list + frontend proxy + pagination boundaries.
    const listRes = await http.get(`${BACKEND_BASE_URL}${PRACTICES}?page=1&size=20`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assert.strictEqual(listRes.status, 200);
    const listed = listRes.body.items.find((item) => item.id === practice.id);
    assert.ok(listed, 'Created practice must appear in history');
    assert.strictEqual(listed.status, 'DONE');
    assert.strictEqual(listed.overallScore, 7.5);
    assert.strictEqual(listed.answeredCount, 5);
    assert.strictEqual(listed.totalQuestions, 5);

    const proxyList = await http.get(`${FRONTEND_BASE_URL}${PRACTICES}?page=1&size=20`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assert.strictEqual(proxyList.status, 200);
    assert.ok(proxyList.body.items.some((item) => item.id === practice.id));

    const badPage = await http.get(`${BACKEND_BASE_URL}${PRACTICES}?page=0`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assertErrorContract(badPage, 400, 'VALIDATION_ERROR', 'page=0');
    const badSize = await http.get(`${BACKEND_BASE_URL}${PRACTICES}?size=101`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assertErrorContract(badSize, 400, 'VALIDATION_ERROR', 'size=101');
  });

  it('TC-T1-AI03-04: enforces owner-scoped 404, RBAC 403, anonymous 401, and open-JD validation', async () => {
    assert.ok(backendOnline, 'Backend must be reachable');
    const practice = await startPractice(candidate1Auth, 1);
    const questionId = practice.questions[0].id;

    for (const jobId of [11, 12, 999]) {
      const res = await http.post(
        `${BACKEND_BASE_URL}${PRACTICES}`,
        { jobId },
        { headers: authHeaders(candidate1Auth.token) }
      );
      assertErrorContract(res, 404, 'NOT_FOUND', `closed/missing jobId=${jobId}`);
    }
    const invalidJob = await http.post(
      `${BACKEND_BASE_URL}${PRACTICES}`,
      { jobId: 0 },
      { headers: authHeaders(candidate1Auth.token) }
    );
    assertErrorContract(invalidJob, 400, 'VALIDATION_ERROR', 'jobId=0');
    const missingJob = await http.post(
      `${BACKEND_BASE_URL}${PRACTICES}`,
      {},
      { headers: authHeaders(candidate1Auth.token) }
    );
    assertErrorContract(missingJob, 400, 'VALIDATION_ERROR', 'missing jobId');

    // Candidate2 cannot see, answer, or finish candidate1's practice.
    const foreignDetail = await http.get(`${BACKEND_BASE_URL}${PRACTICES}/${practice.id}`, {
      headers: authHeaders(candidate2Auth.token)
    });
    assertErrorContract(foreignDetail, 404, 'NOT_FOUND', 'foreign detail');
    const foreignAnswer = await http.post(
      `${BACKEND_BASE_URL}${PRACTICES}/${practice.id}/questions/${questionId}/answer`,
      { answer: 'Không phải bài của tôi' },
      { headers: authHeaders(candidate2Auth.token) }
    );
    assertErrorContract(foreignAnswer, 404, 'NOT_FOUND', 'foreign answer');
    const foreignFinish = await http.post(
      `${BACKEND_BASE_URL}${PRACTICES}/${practice.id}/finish`,
      {},
      { headers: authHeaders(candidate2Auth.token) }
    );
    assertErrorContract(foreignFinish, 404, 'NOT_FOUND', 'foreign finish');
    const cand2List = await http.get(`${BACKEND_BASE_URL}${PRACTICES}?page=1&size=20`, {
      headers: authHeaders(candidate2Auth.token)
    });
    assert.strictEqual(cand2List.status, 200);
    assert.ok(!cand2List.body.items.some((item) => item.id === practice.id));

    const endCalls = [
      (token) =>
        http.get(`${BACKEND_BASE_URL}${PRACTICES}/${practice.id}`, {
          headers: authHeaders(token)
        }),
      (token) =>
        http.post(
          `${BACKEND_BASE_URL}${PRACTICES}`,
          { jobId: 1 },
          { headers: authHeaders(token) }
        ),
      (token) =>
        http.post(
          `${BACKEND_BASE_URL}${PRACTICES}/${practice.id}/questions/${questionId}/answer`,
          { answer: 'Đáp án' },
          { headers: authHeaders(token) }
        ),
      (token) =>
        http.post(
          `${BACKEND_BASE_URL}${PRACTICES}/${practice.id}/finish`,
          {},
          { headers: authHeaders(token) }
        )
    ];

    for (const roleAuth of [hr2Auth, staff1Auth, mentor1Auth, admin1Auth]) {
      for (const call of endCalls) {
        const res = await call(roleAuth.token);
        assertErrorContract(res, 403, 'FORBIDDEN', `role ${roleAuth.user?.role ?? 'non-candidate'}`);
      }
    }
    const hr1Res = await endCalls[0](hr1Auth.token);
    assertErrorContract(hr1Res, 403, 'MUST_CHANGE_PASSWORD', 'hr1 must change password');

    for (const call of endCalls) {
      const res = await call(null);
      assert.strictEqual(res.status, 401, `anonymous expected 401, got ${res.status}`);
      assert.strictEqual(res.body.code, 'UNAUTHORIZED');
    }
  });

  it('TC-T1-AI03-05: frontend route and API proxy are available for candidates', async () => {
    assert.ok(backendOnline, 'Backend must be reachable');
    assert.ok(frontendOnline, 'Frontend must be reachable');
    const page = await http.get(`${FRONTEND_BASE_URL}/candidate/interview-practice`);
    assert.strictEqual(page.status, 200);
    assert.ok(page.rawText.includes('<div id="root"') || page.rawText.includes('<!doctype html>'));
    const practice = await startPractice(candidate1Auth, 1, FRONTEND_BASE_URL);
    assert.strictEqual(practice.questions.length, 5);
    const blank = await http.post(
      `${FRONTEND_BASE_URL}${PRACTICES}/${practice.id}/questions/${practice.questions[0].id}/answer`,
      { answer: '' },
      { headers: authHeaders(candidate1Auth.token) }
    );
    assertErrorContract(blank, 400, 'VALIDATION_ERROR', 'frontend proxy blank answer');
  });

  it('TC-T1-AI03-06: blocks LOCKED-company JDs with 404 NOT_FOUND and rejects NUL control chars (\\u0000) with 400 without AI logging', async () => {
    assert.ok(backendOnline, 'Backend must be reachable');
    assert.ok(postgresAvailable, 'Postgres must be reachable for LOCKED-company & ai_logs check');

    const practice = await startPractice(candidate1Auth, 1);
    const questionId = practice.questions[0].id;

    // 1. NUL byte (\u0000) in answer -> 400 VALIDATION_ERROR without hitting DB or AI
    const logsBefore = Number(
      await queryPostgresScalar("SELECT count(*) FROM ai_logs WHERE feature = 'PRACTICE';")
    );
    const nulRes = await http.post(
      `${BACKEND_BASE_URL}${PRACTICES}/${practice.id}/questions/${questionId}/answer`,
      { answer: 'Câu trả lời có ký tự NUL \u0000 không hợp lệ' },
      { headers: authHeaders(candidate1Auth.token) }
    );
    assertErrorContract(nulRes, 400, 'VALIDATION_ERROR', 'NUL control character in answer');
    const logsAfter = Number(
      await queryPostgresScalar("SELECT count(*) FROM ai_logs WHERE feature = 'PRACTICE';")
    );
    assert.strictEqual(logsAfter, logsBefore, 'NUL-byte validation error must not create an AI log');

    // 2. CompanyStatus.LOCKED JD -> 404 NOT_FOUND, always restore ACTIVE in finally
    const company2Id = Number(
      await queryPostgresScalar('SELECT company_id FROM jobs WHERE id = 2;')
    );
    assert.ok(Number.isInteger(company2Id) && company2Id > 0, 'Job 2 must belong to a valid company');
    try {
      await queryPostgresScalar(`UPDATE companies SET status = 'LOCKED' WHERE id = ${company2Id};`);
      const lockedRes = await http.post(
        `${BACKEND_BASE_URL}${PRACTICES}`,
        { jobId: 2 },
        { headers: authHeaders(candidate1Auth.token) }
      );
      assertErrorContract(lockedRes, 404, 'NOT_FOUND', 'LOCKED company jobId=2');
    } finally {
      await queryPostgresScalar(`UPDATE companies SET status = 'ACTIVE' WHERE id = ${company2Id};`);
    }
  });
});
