// Tier 1: Feature Coverage — UT-06 Interview Scheduling, Rikkei Meet, .ics & HR Weekly Calendar (Opaque-Box)
// Verifies seeded V66 baseline (candidate1 round 2 with 3 OPEN slots & round 1 with 1 PICKED + 1 DONE schedule) read-only,
// complete 5-endpoint RBAC matrix (401/403 incl. hr1 MUST_CHANGE_PASSWORD) and byte-identical 404 IDOR,
// slot validation (400 past/<30m/overlap/0/>5) and state guards (409 ROUND_ALREADY_EVALUATED/INVALID_APPLICATION_STATE/APPLICATION_TERMINAL),
// candidate pick -> mock POST /meet/rooms + sibling OPEN slots CANCELLED + Mailpit Vietnamese HTML-escaped emails & .ics for BOTH parties,
// picking CANCELLED/confirmed slot (409), parallel pickSlot single-winner concurrency (1x 200 + 1x 409, 0x 500),
// HR reschedule lifecycle (201) + dual cancellation notices + new meetUrl on re-pick, and HR weekly calendar filtering (200/400).

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  BACKEND_BASE_URL,
  FRONTEND_BASE_URL,
  MOCK_BASE_URL,
  MAILPIT_BASE_URL,
  SERVICE_KEY,
  isReachable
} from '../config.mjs';
import { http, fetchMailpitMessagesWithRetry } from '../helpers/http-client.mjs';
import {
  DEV_SEED_PASSWORD,
  VIETNAMESE_DIACRITIC_REGEX,
  EMOJI_REGEX,
  authHeaders,
  loginUser,
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);

const CANDIDATE2_USER_ID = 2;
const CANDIDATE3_USER_ID = 3;
const CANDIDATE3_EMAIL = 'candidate3@rikkeijobs.test';
const COMPANY2_OPEN_JOB_ID = 2;
const COMPANY2_SECOND_JOB_ID = 8;

async function loginViaMockSso(lmsUserId) {
  const ticketRes = await http.post(
    `${MOCK_BASE_URL}/lms/sso/tickets`,
    { lmsUserId },
    { headers: { 'X-Service-Key': SERVICE_KEY } }
  );
  assert.strictEqual(ticketRes.status, 201, `Mock SSO ticket failed for ${lmsUserId}: ${ticketRes.status}`);
  assert.ok(ticketRes.body?.ticket, `Mock SSO response must include ticket for ${lmsUserId}`);

  const ssoRes = await http.post(`${BACKEND_BASE_URL}/api/v1/auth/sso`, { ticket: ticketRes.body.ticket });
  assert.strictEqual(ssoRes.status, 200, `Backend SSO login failed for ${lmsUserId}: ${ssoRes.status}`);
  assert.ok(ssoRes.body?.accessToken, `Missing SSO accessToken for ${lmsUserId}`);

  const meRes = await http.get(`${BACKEND_BASE_URL}/api/v1/auth/me`, {
    headers: authHeaders(ssoRes.body.accessToken)
  });
  assert.strictEqual(meRes.status, 200, `GET /api/v1/auth/me failed for ${lmsUserId}: ${meRes.status}`);

  return {
    token: ssoRes.body.accessToken,
    user: meRes.body
  };
}

function assertErrorResponse(res, expectedStatus, expectedCode, label, requireVietnamese = true) {
  assert.strictEqual(
    res.status,
    expectedStatus,
    `${label}: expected HTTP ${expectedStatus}, got ${res.status} (${res.rawText})`
  );
  assertUnifiedErrorResponse(res);
  if (expectedCode) {
    assert.strictEqual(res.body.code, expectedCode, `${label}: expected code "${expectedCode}", got "${res.body.code}"`);
  }
  if (requireVietnamese) {
    assert.ok(VIETNAMESE_DIACRITIC_REGEX.test(res.body.message), `${label}: error message must have Vietnamese diacritics`);
  }
  assert.strictEqual(EMOJI_REGEX.test(res.body.message), false, `${label}: error message must contain zero emoji`);
}

function futureIsoOffset(hoursFromNow) {
  return new Date(Date.now() + hoursFromNow * 60 * 60 * 1000).toISOString();
}

function futureSlot(startHoursFromNow, durationMinutes = 60) {
  const startMs = Date.now() + startHoursFromNow * 60 * 60 * 1000;
  const endMs = startMs + durationMinutes * 60 * 1000;
  return {
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(endMs).toISOString()
  };
}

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

async function fetchMailpitDetailWithIcs(msgId) {
  const detailRes = await http.get(`${MAILPIT_BASE_URL}/api/v1/message/${msgId}`);
  assert.strictEqual(detailRes.status, 200, `Mailpit message detail ${msgId} failed: ${detailRes.status}`);
  const attachments = Array.isArray(detailRes.body?.Attachments) ? detailRes.body.Attachments : [];
  const icsMeta = attachments.find((a) => String(a.FileName || '').toLowerCase().endsWith('.ics'));
  let icsContent = null;
  if (icsMeta && icsMeta.PartID) {
    const partRes = await http.get(`${MAILPIT_BASE_URL}/api/v1/message/${msgId}/part/${icsMeta.PartID}`);
    assert.strictEqual(partRes.status, 200, `Mailpit attachment part ${icsMeta.PartID} failed: ${partRes.status}`);
    icsContent = partRes.rawText;
  }
  return {
    detail: detailRes.body,
    attachments,
    icsMeta,
    icsContent
  };
}

describe('Tier 1: UT-06 Interview Scheduling & Rikkei Meet', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let mockOnline = false;
  let mailpitOnline = false;
  let postgresAvailable = false;

  let cand1;
  let cand2;
  let cand3;
  let hr1;
  let hr2;
  let mentor1;
  let staff1;
  let admin1;

  const createdAppIds = [];

  async function createTempApplication({
    jobId = COMPANY2_OPEN_JOB_ID,
    userId = CANDIDATE3_USER_ID,
    status = 'INTERVIEW',
    coverLetter = 'Hồ sơ kiểm thử E2E UT-06'
  } = {}) {
    assert.ok(postgresAvailable, 'rikkei-postgres must be reachable for UT-06 fixture setup');
    const escapedCover = coverLetter.replace(/'/g, "''");
    const sql = `
      WITH next_id AS (
        SELECT nextval('applications_id_seq') AS id
      ),
      inserted AS (
        INSERT INTO applications (id, job_id, user_id, cv_id, cv_snapshot_url, cover_letter, status, version, created_at, updated_at)
        SELECT next_id.id, ${jobId}, ${userId}, 1, '/api/v1/me/applications/' || next_id.id || '/cv-snapshot', '${escapedCover}', '${status}', 0, NOW(), NOW()
        FROM next_id
        RETURNING id, status, user_id, created_at
      ),
      hist AS (
        INSERT INTO application_status_history (application_id, from_status, to_status, actor_id, note, created_at)
        SELECT id, NULL, status, user_id, 'Ứng viên nộp hồ sơ ứng tuyển.', created_at
        FROM inserted
      ),
      snap AS (
        INSERT INTO application_cv_snapshots (application_id, original_filename, content_type, file_data, file_size, sha256)
        SELECT inserted.id, s.original_filename, s.content_type, s.file_data, s.file_size, s.sha256
        FROM inserted
        CROSS JOIN application_cv_snapshots s
        WHERE s.application_id = 1
      )
      SELECT id FROM inserted;
    `;
    const rawId = await execPostgres(sql);
    const idLine = rawId.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).pop();
    const appId = Number(idLine);
    assert.ok(Number.isInteger(appId) && appId > 7, `Expected created appId > 7, got "${rawId}"`);
    createdAppIds.push(appId);
    return appId;
  }

  async function deleteTempApplications(appIds) {
    if (!postgresAvailable || appIds.length === 0) return;
    const idList = appIds.join(',');
    await execPostgres(
      `DELETE FROM interview_schedules WHERE round_id IN (SELECT id FROM interview_rounds WHERE application_id IN (${idList})); ` +
        `DELETE FROM interview_slots WHERE round_id IN (SELECT id FROM interview_rounds WHERE application_id IN (${idList})); ` +
        `DELETE FROM interview_rounds WHERE application_id IN (${idList}); ` +
        `DELETE FROM application_status_history WHERE application_id IN (${idList}); ` +
        `DELETE FROM application_cv_snapshots WHERE application_id IN (${idList}); ` +
        `DELETE FROM applications WHERE id IN (${idList});`
    );
  }

  async function withTempRound({
    jobId = COMPANY2_OPEN_JOB_ID,
    userId = CANDIDATE3_USER_ID,
    status = 'INTERVIEW',
    roundName = 'Vòng 1: Phỏng vấn kỹ thuật UT-06',
    interviewerEmail = 'interviewer-ut06@rikkeijobs.test'
  } = {}, fn) {
    const appId = await createTempApplication({ jobId, userId, status });
    try {
      let round = null;
      if (status === 'SCREENING' || status === 'INTERVIEW') {
        const roundRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/applications/${appId}/rounds`,
          {
            name: roundName,
            interviewerEmail,
            scheduledAt: futureIsoOffset(48)
          },
          { headers: authHeaders(hr2.token) }
        );
        assert.strictEqual(roundRes.status, 201, `Create interview round failed: ${roundRes.rawText}`);
        round = roundRes.body;
      }
      return await fn({ appId, round });
    } finally {
      await deleteTempApplications([appId]);
    }
  }

  before(async () => {
    [backendOnline, frontendOnline, mockOnline, mailpitOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL),
      isReachable(`${MOCK_BASE_URL}/mock/requests`),
      isReachable(`${MAILPIT_BASE_URL}/api/v1/info`)
    ]);

    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');
    assert.ok(mockOnline, 'Mock LMS service must be reachable');
    assert.ok(mailpitOnline, 'Mailpit service must be reachable');

    const probe = await execPostgres('SELECT 1;');
    postgresAvailable = probe === '1';
    assert.ok(postgresAvailable, 'rikkei-postgres must be reachable');

    [cand1, cand2, mentor1, staff1, admin1, hr1, hr2, cand3] = await Promise.all([
      loginViaMockSso('lms-sv-001'),
      loginViaMockSso('lms-sv-002'),
      loginViaMockSso('lms-mt-001'),
      loginViaMockSso('lms-st-001'),
      loginViaMockSso('lms-ad-001'),
      // Never mutate hr1's password so subsequent suites keep must_change_password=true
      loginUser(BACKEND_BASE_URL, 'hr1@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, CANDIDATE3_EMAIL, DEV_SEED_PASSWORD)
    ]);

    assert.strictEqual(hr1.mustChangePassword, true, 'hr1 must retain mustChangePassword=true');
    assert.strictEqual(hr2.mustChangePassword, false, 'hr2 must have mustChangePassword=false');
    assert.strictEqual(cand2.user.id, CANDIDATE2_USER_ID, 'candidate2 must resolve to user_id=2');
    assert.strictEqual(cand3.user.id, CANDIDATE3_USER_ID, 'candidate3 must resolve to user_id=3');
  });

  after(async () => {
    if (!postgresAvailable) return;
    try {
      await deleteTempApplications(createdAppIds);
    } catch {
      // Best-effort cleanup when postgres container is reachable
    }
  });

  it('TC-T1-UT06-01: Should preserve V66 seeded interviews baseline for candidate1 with :3000 proxy parity', async () => {
    const [cand1Backend, cand1Proxy, cand2Backend] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/me/interviews`, { headers: authHeaders(cand1.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/me/interviews`, { headers: authHeaders(cand1.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/me/interviews`, { headers: authHeaders(cand2.token) })
    ]);

    assert.strictEqual(cand1Backend.status, 200, `GET /me/interviews failed: ${cand1Backend.rawText}`);
    assert.strictEqual(cand1Proxy.status, 200);
    assert.deepStrictEqual(cand1Backend.body, cand1Proxy.body, ':8080 and :3000 GET /me/interviews must match');
    assert.ok(Array.isArray(cand1Backend.body), 'GET /me/interviews must return an array');

    const round1Inv = cand1Backend.body.find((inv) => inv.roundId === 1);
    const round2Inv = cand1Backend.body.find((inv) => inv.roundId === 2);
    assert.ok(round1Inv, 'candidate1 must see V66 seeded round_id = 1');
    assert.ok(round2Inv, 'candidate1 must see V66 seeded round_id = 2');

    assert.strictEqual(round2Inv.applicationId, 3);
    assert.strictEqual(round2Inv.roundNo, 2);
    assert.strictEqual(round2Inv.applicationStatus, 'INTERVIEW');
    assert.strictEqual(round2Inv.activeSchedule, null);
    assert.strictEqual(round2Inv.slots.length, 3, 'V66 round_id = 2 must have 3 OPEN slots');
    assert.deepStrictEqual(
      round2Inv.slots.map((s) => s.id).sort((a, b) => a - b),
      [1, 2, 3]
    );
    assert.ok(round2Inv.slots.every((s) => s.status === 'OPEN'), 'All V66 round 2 slots must be OPEN');

    assert.strictEqual(round1Inv.applicationId, 3);
    assert.strictEqual(round1Inv.roundNo, 1);
    assert.ok(round1Inv.activeSchedule, 'V66 round_id = 1 must expose DONE schedule as activeSchedule');
    assert.strictEqual(round1Inv.activeSchedule.id, 1);
    assert.strictEqual(round1Inv.activeSchedule.status, 'DONE');
    assert.strictEqual(round1Inv.activeSchedule.meetUrl, 'https://meet.rikkei.edu.vn/room-seed0001');
    assert.strictEqual(round1Inv.slots.length, 1);
    assert.strictEqual(round1Inv.slots[0].id, 4);
    assert.strictEqual(round1Inv.slots[0].status, 'PICKED');
    assert.strictEqual(round1Inv.scheduleHistory.length, 1);
    assert.strictEqual(round1Inv.scheduleHistory[0].status, 'DONE');
    assert.strictEqual(round1Inv.scheduleHistory[0].meetUrl, 'https://meet.rikkei.edu.vn/room-seed0001');
    assert.ok(round1Inv.scheduleHistory[0].reminded24hAt, 'Seeded DONE schedule must expose reminded24hAt');
    assert.ok(round1Inv.scheduleHistory[0].reminded1hAt, 'Seeded DONE schedule must expose reminded1hAt');

    assert.strictEqual(cand2Backend.status, 200);
    assert.deepStrictEqual(cand2Backend.body, [], 'candidate2 must initially have empty interviews list');
  });

  it('TC-T1-UT06-02: Should enforce 401/403 RBAC matrix across all 5 UT-06 endpoints and byte-identical 404 cross-company & cross-candidate IDOR', async () => {
    await withTempRound({ userId: CANDIDATE3_USER_ID }, async ({ round }) => {
      const proposeRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
        { slots: [futureSlot(24), futureSlot(48)] },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(proposeRes.status, 201);
      const slotId = proposeRes.body[0].id;

      const hrEndpoints = [
        {
          name: 'POST /rounds/{roundId}/slots',
          send: (h) =>
            http.post(
              `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
              { slots: [futureSlot(72)] },
              { headers: h }
            )
        },
        {
          name: 'POST /rounds/{roundId}/reschedule',
          send: (h) =>
            http.post(
              `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/reschedule`,
              { slots: [futureSlot(72)] },
              { headers: h }
            )
        },
        {
          name: 'GET /companies/me/interviews',
          send: (h) => http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/interviews`, { headers: h })
        }
      ];

      const candidateEndpoints = [
        {
          name: 'GET /me/interviews',
          send: (h) => http.get(`${BACKEND_BASE_URL}/api/v1/me/interviews`, { headers: h })
        },
        {
          name: 'POST /me/interviews/{roundId}/pick',
          send: (h) =>
            http.post(
              `${BACKEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
              { slotId },
              { headers: h }
            )
        }
      ];

      // 401 UNAUTHORIZED & 403 MUST_CHANGE_PASSWORD (hr1) across all 5 endpoints
      for (const ep of [...hrEndpoints, ...candidateEndpoints]) {
        const anonRes = await ep.send({});
        assertErrorResponse(anonRes, 401, 'UNAUTHORIZED', `Anonymous ${ep.name}`);

        const hr1Res = await ep.send(authHeaders(hr1.token));
        assertErrorResponse(hr1Res, 403, 'MUST_CHANGE_PASSWORD', `hr1 MUST_CHANGE_PASSWORD ${ep.name}`);
      }

      // Non-HR roles blocked from HR endpoints -> 403 FORBIDDEN
      for (const [roleName, actor] of [
        ['CANDIDATE(cand1)', cand1],
        ['CANDIDATE(cand3)', cand3],
        ['MENTOR', mentor1],
        ['STAFF', staff1],
        ['ADMIN', admin1]
      ]) {
        for (const ep of hrEndpoints) {
          const res = await ep.send(authHeaders(actor.token));
          assertErrorResponse(res, 403, 'FORBIDDEN', `${roleName} on ${ep.name}`);
        }
      }

      // Non-CANDIDATE roles blocked from Candidate endpoints -> 403 FORBIDDEN
      for (const [roleName, actor] of [
        ['HR(hr2)', hr2],
        ['MENTOR', mentor1],
        ['STAFF', staff1],
        ['ADMIN', admin1]
      ]) {
        for (const ep of candidateEndpoints) {
          const res = await ep.send(authHeaders(actor.token));
          assertErrorResponse(res, 403, 'FORBIDDEN', `${roleName} on ${ep.name}`);
        }
      }

      // Cross-company HR IDOR: hr2 (company 2) probing round 2 (company 1) vs missing 999999 & 0 -> byte-identical 404
      const [
        hrMissingPropose,
        hrCrossPropose,
        hrZeroPropose,
        hrMissingReschedule,
        hrCrossReschedule
      ] = await Promise.all([
        http.post(
          `${BACKEND_BASE_URL}/api/v1/rounds/999999/slots`,
          { slots: [futureSlot(24)] },
          { headers: authHeaders(hr2.token) }
        ),
        http.post(
          `${BACKEND_BASE_URL}/api/v1/rounds/2/slots`,
          { slots: [futureSlot(24)] },
          { headers: authHeaders(hr2.token) }
        ),
        http.post(
          `${BACKEND_BASE_URL}/api/v1/rounds/0/slots`,
          { slots: [futureSlot(24)] },
          { headers: authHeaders(hr2.token) }
        ),
        http.post(
          `${BACKEND_BASE_URL}/api/v1/rounds/999999/reschedule`,
          { slots: [futureSlot(24)] },
          { headers: authHeaders(hr2.token) }
        ),
        http.post(
          `${BACKEND_BASE_URL}/api/v1/rounds/2/reschedule`,
          { slots: [futureSlot(24)] },
          { headers: authHeaders(hr2.token) }
        )
      ]);
      assertErrorResponse(hrMissingPropose, 404, 'NOT_FOUND', 'hr2 missing round 999999 slots');
      assertErrorResponse(hrCrossPropose, 404, 'NOT_FOUND', 'hr2 cross-company round 2 slots');
      assertErrorResponse(hrZeroPropose, 404, 'NOT_FOUND', 'hr2 round 0 slots');
      assert.strictEqual(hrCrossPropose.rawText, hrMissingPropose.rawText, 'Cross-company proposeSlots 404 must be byte-identical');
      assert.strictEqual(hrZeroPropose.rawText, hrMissingPropose.rawText, 'Round 0 proposeSlots 404 must be byte-identical');

      assertErrorResponse(hrMissingReschedule, 404, 'NOT_FOUND', 'hr2 missing round 999999 reschedule');
      assertErrorResponse(hrCrossReschedule, 404, 'NOT_FOUND', 'hr2 cross-company round 2 reschedule');
      assert.strictEqual(hrCrossReschedule.rawText, hrMissingReschedule.rawText, 'Cross-company reschedule 404 must be byte-identical');

      // Cross-candidate IDOR: cand2 probing cand1's round 2 and cand3's round vs missing 999999 -> byte-identical 404
      const [candMissingPick, candCrossSeededPick, candCrossTempPick, candZeroPick] = await Promise.all([
        http.post(
          `${BACKEND_BASE_URL}/api/v1/me/interviews/999999/pick`,
          { slotId: 1 },
          { headers: authHeaders(cand2.token) }
        ),
        http.post(
          `${BACKEND_BASE_URL}/api/v1/me/interviews/2/pick`,
          { slotId: 1 },
          { headers: authHeaders(cand2.token) }
        ),
        http.post(
          `${BACKEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
          { slotId },
          { headers: authHeaders(cand2.token) }
        ),
        http.post(
          `${BACKEND_BASE_URL}/api/v1/me/interviews/0/pick`,
          { slotId },
          { headers: authHeaders(cand3.token) }
        )
      ]);
      assertErrorResponse(candMissingPick, 404, 'NOT_FOUND', 'cand2 missing round 999999 pick');
      assertErrorResponse(candCrossSeededPick, 404, 'NOT_FOUND', 'cand2 cross-candidate round 2 pick');
      assertErrorResponse(candCrossTempPick, 404, 'NOT_FOUND', 'cand2 cross-candidate temp round pick');
      assertErrorResponse(candZeroPick, 404, 'NOT_FOUND', 'cand3 round 0 pick');
      assert.strictEqual(candCrossSeededPick.rawText, candMissingPick.rawText, 'Cross-candidate round 2 pick 404 must be byte-identical');
      assert.strictEqual(candCrossTempPick.rawText, candMissingPick.rawText, 'Cross-candidate temp round pick 404 must be byte-identical');
      assert.strictEqual(candZeroPick.rawText, candMissingPick.rawText, 'Round 0 pick 404 must be byte-identical');
    });
  });

  it('TC-T1-UT06-03: Should reject invalid slot proposals (400), evaluated/non-interview rounds (409), and accept valid 2-3 future slots (201)', async () => {
    // 1. Validate 400 boundaries & 201 valid proposal on INTERVIEW round
    await withTempRound({ userId: CANDIDATE3_USER_ID }, async ({ appId, round }) => {
      const invalidPayloads = [
        ['empty slots array', { slots: [] }],
        [
          '6 slots (> 5 max)',
          {
            slots: [
              futureSlot(24),
              futureSlot(30),
              futureSlot(36),
              futureSlot(42),
              futureSlot(48),
              futureSlot(54)
            ]
          }
        ],
        ['past slot', { slots: [futureSlot(-2, 60)] }],
        ['short slot (< 30m)', { slots: [futureSlot(24, 29)] }],
        [
          'endAt before startAt',
          { slots: [{ startAt: futureIsoOffset(25), endAt: futureIsoOffset(24) }] }
        ],
        [
          'overlapping slots',
          {
            slots: [
              futureSlot(24, 60),
              { startAt: futureIsoOffset(24.5), endAt: futureIsoOffset(25.5) }
            ]
          }
        ]
      ];

      for (const [label, payload] of invalidPayloads) {
        const badRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
          payload,
          { headers: authHeaders(hr2.token) }
        );
        assertErrorResponse(badRes, 400, 'VALIDATION_ERROR', `proposeSlots ${label}`);
      }

      // Valid 3 non-overlapping future slots >= 30m -> 201 Created
      const slotA = futureSlot(24, 30); // Exact 30m boundary
      const slotB = futureSlot(48, 60);
      const slotC = futureSlot(72, 90);
      const validRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
        { slots: [slotC, slotA, slotB] },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(validRes.status, 201, `Expected 201 for valid 3 slots, got ${validRes.rawText}`);
      assert.strictEqual(validRes.body.length, 3);
      assert.ok(validRes.body.every((s) => s.roundId === round.id && s.status === 'OPEN'));
      assert.ok(
        Date.parse(validRes.body[0].startAt) < Date.parse(validRes.body[1].startAt) &&
          Date.parse(validRes.body[1].startAt) < Date.parse(validRes.body[2].startAt),
        'Returned slots must be sorted ascending by startAt'
      );

      // Application detail embeds slots inside rounds
      const appDetailRes = await http.get(`${BACKEND_BASE_URL}/api/v1/applications/${appId}`, {
        headers: authHeaders(hr2.token)
      });
      assert.strictEqual(appDetailRes.status, 200);
      assert.strictEqual(appDetailRes.body.rounds.length, 1);
      assert.strictEqual(appDetailRes.body.rounds[0].slots.length, 3);
      assert.strictEqual(appDetailRes.body.rounds[0].activeSchedule, null);

      // Evaluate round as PASS -> proposeSlots & rescheduleRound blocked with 409 ROUND_ALREADY_EVALUATED
      const evalRes = await http.put(
        `${BACKEND_BASE_URL}/api/v1/applications/${appId}/rounds/${round.id}`,
        { result: 'PASS', score: 87, note: 'Đạt chuyên môn', version: round.version },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(evalRes.status, 200);

      const postEvalPropose = await http.post(
        `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
        { slots: [futureSlot(96)] },
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(postEvalPropose, 409, 'ROUND_ALREADY_EVALUATED', 'proposeSlots on PASS round');

      const postEvalReschedule = await http.post(
        `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/reschedule`,
        { slots: [futureSlot(96)] },
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(postEvalReschedule, 409, 'ROUND_ALREADY_EVALUATED', 'reschedule on PASS round');
    });

    // 2. Non-INTERVIEW/terminal app states -> 409 INVALID_APPLICATION_STATE / APPLICATION_TERMINAL
    await withTempRound({ status: 'SCREENING', jobId: COMPANY2_SECOND_JOB_ID }, async ({ appId, round }) => {
      // Move app to REJECTED after round exists -> terminal blocks proposeSlots
      const rejRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appId}/transition`,
        { toStatus: 'REJECTED', note: 'Không phù hợp' },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(rejRes.status, 200);

      const terminalPropose = await http.post(
        `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
        { slots: [futureSlot(24)] },
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(terminalPropose, 409, 'APPLICATION_TERMINAL', 'proposeSlots on REJECTED app');
    });

    await withTempRound({ status: 'INTERVIEW', jobId: COMPANY2_SECOND_JOB_ID }, async ({ appId, round }) => {
      // Simulate OFFER status directly in DB while round remains PENDING -> 409 INVALID_APPLICATION_STATE
      await execPostgres(`UPDATE applications SET status = 'OFFER' WHERE id = ${appId};`);
      const offerStatePropose = await http.post(
        `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
        { slots: [futureSlot(24)] },
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(offerStatePropose, 409, 'INVALID_APPLICATION_STATE', 'proposeSlots on OFFER app');
    });
  });

  it('TC-T1-UT06-04: Should pick slot -> call mock POST /meet/rooms, cancel sibling OPEN slots, and send Vietnamese HTML-escaped emails with dual-attendee .ics to BOTH candidate and interviewer', async () => {
    const hostileRoundName = 'Vòng <script>alert("xss")</script> & Hệ thống';
    const interviewerEmail = 'interviewer-ut06@rikkeijobs.test';

    await withTempRound(
      { userId: CANDIDATE3_USER_ID, roundName: hostileRoundName, interviewerEmail },
      async ({ appId, round }) => {
        const proposeRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
          { slots: [futureSlot(24, 60), futureSlot(48, 60), futureSlot(72, 60)] },
          { headers: authHeaders(hr2.token) }
        );
        assert.strictEqual(proposeRes.status, 201);
        const [slot1, slot2, slot3] = proposeRes.body;

        // Candidate sees invitation + 3 OPEN slots via :8080 and :3000
        const [invBackend, invProxy] = await Promise.all([
          http.get(`${BACKEND_BASE_URL}/api/v1/me/interviews`, { headers: authHeaders(cand3.token) }),
          http.get(`${FRONTEND_BASE_URL}/api/v1/me/interviews`, { headers: authHeaders(cand3.token) })
        ]);
        assert.strictEqual(invBackend.status, 200);
        assert.strictEqual(invProxy.status, 200);
        assert.deepStrictEqual(invBackend.body, invProxy.body);

        const inv = invBackend.body.find((item) => item.roundId === round.id);
        assert.ok(inv, 'cand3 must see proposed interview invitation');
        assert.strictEqual(inv.applicationId, appId);
        assert.strictEqual(inv.roundName, hostileRoundName);
        assert.strictEqual(inv.interviewerEmail, interviewerEmail);
        assert.strictEqual(inv.activeSchedule, null);
        assert.strictEqual(inv.slots.length, 3);
        assert.ok(inv.slots.every((s) => s.status === 'OPEN'));

        // Clear Mailpit before pickSlot
        await http.delete(`${MAILPIT_BASE_URL}/api/v1/messages`);

        const pickRes = await http.post(
          `${FRONTEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
          { slotId: slot1.id },
          { headers: authHeaders(cand3.token) }
        );
        assert.strictEqual(pickRes.status, 200, `pickSlot failed: ${pickRes.rawText}`);
        assert.strictEqual(pickRes.body.roundId, round.id);
        assert.strictEqual(pickRes.body.slotId, slot1.id);
        assert.strictEqual(pickRes.body.status, 'SCHEDULED');
        assert.match(
          pickRes.body.meetUrl,
          /^https:\/\/meet\.rikkei\.edu\.vn\/room-[0-9a-f]+$/,
          `Expected Rikkei Meet room URL, got "${pickRes.body.meetUrl}"`
        );

        // Verify mock-external recorded POST /meet/rooms with X-Service-Key
        const mockReqRes = await http.get(`${MOCK_BASE_URL}/mock/requests`);
        assert.strictEqual(mockReqRes.status, 200);
        const meetCalls = (mockReqRes.body || []).filter(
          (entry) => entry.method === 'POST' && entry.path === '/meet/rooms'
        );
        assert.ok(meetCalls.length >= 1, 'Expected mock-external to log POST /meet/rooms');
        const matchedMeetCall = meetCalls.find(
          (entry) => entry.body?.title && entry.body.title.includes(hostileRoundName)
        );
        assert.ok(matchedMeetCall, 'POST /meet/rooms body.title must match the interview round');
        assert.strictEqual(matchedMeetCall.hasKey, true, 'POST /meet/rooms must send valid X-Service-Key');
        assert.ok(matchedMeetCall.body.startAt && matchedMeetCall.body.endAt);

        // Candidate view now reflects PICKED slot, CANCELLED siblings, and activeSchedule
        const invAfterRes = await http.get(`${BACKEND_BASE_URL}/api/v1/me/interviews`, {
          headers: authHeaders(cand3.token)
        });
        assert.strictEqual(invAfterRes.status, 200);
        const invAfter = invAfterRes.body.find((item) => item.roundId === round.id);
        assert.ok(invAfter?.activeSchedule, 'Candidate must see activeSchedule after pick');
        assert.strictEqual(invAfter.activeSchedule.meetUrl, pickRes.body.meetUrl);
        assert.strictEqual(invAfter.activeSchedule.status, 'SCHEDULED');
        const statusBySlotId = new Map(invAfter.slots.map((s) => [s.id, s.status]));
        assert.strictEqual(statusBySlotId.get(slot1.id), 'PICKED');
        assert.strictEqual(statusBySlotId.get(slot2.id), 'CANCELLED');
        assert.strictEqual(statusBySlotId.get(slot3.id), 'CANCELLED');

        // Mailpit receives Vietnamese HTML-escaped emails with .ics containing BOTH attendees for BOTH parties
        const [candMailList, interviewerMailList] = await Promise.all([
          fetchMailpitMessagesWithRetry(MAILPIT_BASE_URL, CANDIDATE3_EMAIL, {
            minCount: 1,
            maxRetries: 25,
            intervalMs: 200
          }),
          fetchMailpitMessagesWithRetry(MAILPIT_BASE_URL, interviewerEmail, {
            minCount: 1,
            maxRetries: 25,
            intervalMs: 200
          })
        ]);
        assert.ok(candMailList?.messages?.length >= 1, 'Expected confirmation email for candidate');
        assert.ok(interviewerMailList?.messages?.length >= 1, 'Expected confirmation email for interviewer');

        for (const [partyLabel, msgId] of [
          ['candidate', candMailList.messages[0].ID],
          ['interviewer', interviewerMailList.messages[0].ID]
        ]) {
          const { detail, icsMeta, icsContent } = await fetchMailpitDetailWithIcs(msgId);
          const subject = detail?.Subject || '';
          const textBody = typeof detail?.Text === 'string' ? detail.Text : '';
          const htmlBody = typeof detail?.HTML === 'string' ? detail.HTML : '';

          assert.ok(VIETNAMESE_DIACRITIC_REGEX.test(subject), `${partyLabel} subject must use Vietnamese diacritics`);
          assert.strictEqual(EMOJI_REGEX.test(subject), false, `${partyLabel} subject must contain zero emoji`);
          assert.ok(VIETNAMESE_DIACRITIC_REGEX.test(textBody), `${partyLabel} text body must use Vietnamese diacritics`);
          assert.strictEqual(EMOJI_REGEX.test(textBody), false, `${partyLabel} text body must contain zero emoji`);
          assert.strictEqual(EMOJI_REGEX.test(htmlBody), false, `${partyLabel} HTML body must contain zero emoji`);
          assert.ok(htmlBody.includes('(GMT+7)'), `${partyLabel} email must format interview time in GMT+7`);
          assert.ok(htmlBody.includes(pickRes.body.meetUrl), `${partyLabel} email must include Rikkei Meet URL`);
          assert.strictEqual(htmlBody.includes('<script>alert'), false, `${partyLabel} HTML must escape <script>`);
          assert.ok(htmlBody.includes('&lt;script&gt;alert'), `${partyLabel} HTML must contain &lt;script&gt;`);

          assert.ok(icsMeta, `${partyLabel} email must include .ics attachment`);
          assert.ok(icsContent, `${partyLabel} .ics attachment must be readable`);
          assert.ok(icsContent.includes('BEGIN:VCALENDAR'), `${partyLabel} .ics must contain VCALENDAR`);
          assert.ok(icsContent.includes('METHOD:REQUEST'), `${partyLabel} .ics must contain METHOD:REQUEST`);
          assert.ok(icsContent.includes('BEGIN:VEVENT'), `${partyLabel} .ics must contain VEVENT`);
          assert.ok(icsContent.includes('STATUS:CONFIRMED'), `${partyLabel} .ics must contain STATUS:CONFIRMED`);
          assert.ok(icsContent.includes(pickRes.body.meetUrl), `${partyLabel} .ics must contain Meet URL`);
          assert.ok(
            icsContent.includes(`MAILTO:${CANDIDATE3_EMAIL}`),
            `${partyLabel} .ics must include candidate attendee`
          );
          assert.ok(
            icsContent.includes(`MAILTO:${interviewerEmail}`),
            `${partyLabel} .ics must include interviewer attendee`
          );
        }
      }
    );
  });

  it('TC-T1-UT06-05: Should reject picking CANCELLED slot (409 SLOT_NOT_AVAILABLE), re-picking confirmed round (409 SCHEDULE_ALREADY_EXISTS), and invalid slotId (400/404)', async () => {
    await withTempRound({ userId: CANDIDATE3_USER_ID }, async ({ round }) => {
      // 1. Propose batch 1, then replace with batch 2 (no schedule yet -> batch 1 slots become CANCELLED)
      const batch1Res = await http.post(
        `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
        { slots: [futureSlot(24), futureSlot(48)] },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(batch1Res.status, 201);
      const cancelledSlotId = batch1Res.body[0].id;

      const batch2Res = await http.post(
        `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
        { slots: [futureSlot(72), futureSlot(96)] },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(batch2Res.status, 201);
      const [activeSlot1, activeSlot2] = batch2Res.body;

      // Pick cancelled slot from batch 1 -> 409 SLOT_NOT_AVAILABLE
      const pickCancelledRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
        { slotId: cancelledSlotId },
        { headers: authHeaders(cand3.token) }
      );
      assertErrorResponse(pickCancelledRes, 409, 'SLOT_NOT_AVAILABLE', 'Pick CANCELLED slot');

      // Invalid slotId = 0 -> 400 VALIDATION_ERROR; missing slotId = 999999 -> 404 NOT_FOUND
      const invalidSlotRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
        { slotId: 0 },
        { headers: authHeaders(cand3.token) }
      );
      assertErrorResponse(invalidSlotRes, 400, 'VALIDATION_ERROR', 'Pick slotId=0');

      const missingSlotRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
        { slotId: 999999 },
        { headers: authHeaders(cand3.token) }
      );
      assertErrorResponse(missingSlotRes, 404, 'NOT_FOUND', 'Pick missing slotId=999999');

      // Pick activeSlot1 -> 200 OK
      const pickOkRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
        { slotId: activeSlot1.id },
        { headers: authHeaders(cand3.token) }
      );
      assert.strictEqual(pickOkRes.status, 200);

      // Re-pick activeSlot2 (now CANCELLED on a confirmed round) -> 409 SCHEDULE_ALREADY_EXISTS
      const rePickRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
        { slotId: activeSlot2.id },
        { headers: authHeaders(cand3.token) }
      );
      assertErrorResponse(rePickRes, 409, 'SCHEDULE_ALREADY_EXISTS', 'Re-pick on already confirmed round');
    });
  });

  it('TC-T1-UT06-06: Should enforce single-winner concurrency on parallel pickSlot calls for 2 different OPEN slots (1x 200 + 1x 409, 0x 500)', async () => {
    await withTempRound({ userId: CANDIDATE3_USER_ID }, async ({ round }) => {
      const proposeRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
        { slots: [futureSlot(24, 60), futureSlot(48, 60)] },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(proposeRes.status, 201);
      const [slotA, slotB] = proposeRes.body;

      const raceResults = await Promise.all([
        http.post(
          `${BACKEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
          { slotId: slotA.id },
          { headers: authHeaders(cand3.token) }
        ),
        http.post(
          `${BACKEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
          { slotId: slotB.id },
          { headers: authHeaders(cand3.token) }
        )
      ]);

      const winners = raceResults.filter((r) => r.status === 200);
      const conflicts = raceResults.filter((r) => r.status === 409);
      const serverErrors = raceResults.filter((r) => r.status >= 500);

      assert.strictEqual(winners.length, 1, `Parallel pickSlot must have 1 winner (200), got statuses: ${raceResults.map((r) => r.status)}`);
      assert.strictEqual(conflicts.length, 1, `Parallel pickSlot must have 1 loser (409), got statuses: ${raceResults.map((r) => r.status)}`);
      assert.strictEqual(serverErrors.length, 0, 'Parallel pickSlot must emit 0 HTTP 500 errors');
      assertErrorResponse(conflicts[0], 409, null, 'Parallel pickSlot loser');

      const invRes = await http.get(`${BACKEND_BASE_URL}/api/v1/me/interviews`, {
        headers: authHeaders(cand3.token)
      });
      assert.strictEqual(invRes.status, 200);
      const inv = invRes.body.find((item) => item.roundId === round.id);
      assert.ok(inv?.activeSchedule, 'Winning schedule must exist');
      assert.strictEqual(inv.activeSchedule.meetUrl, winners[0].body.meetUrl);
      assert.strictEqual(inv.scheduleHistory.length, 1);
      assert.strictEqual(inv.slots.filter((s) => s.status === 'PICKED').length, 1);
      assert.strictEqual(inv.slots.filter((s) => s.status === 'CANCELLED').length, 1);
    });
  });

  it('TC-T1-UT06-07: Should reschedule active interview (201), cancel old schedule/slots, notify BOTH parties, and issue new meetUrl on re-pick (200)', async () => {
    const interviewerEmail = 'reschedule-hr@rikkeijobs.test';
    await withTempRound(
      { userId: CANDIDATE3_USER_ID, interviewerEmail },
      async ({ round }) => {
        // 1. Propose + pick initial slot
        const initialPropose = await http.post(
          `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
          { slots: [futureSlot(24, 60), futureSlot(48, 60)] },
          { headers: authHeaders(hr2.token) }
        );
        assert.strictEqual(initialPropose.status, 201);
        const initialSlotId = initialPropose.body[0].id;

        const initialPick = await http.post(
          `${BACKEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
          { slotId: initialSlotId },
          { headers: authHeaders(cand3.token) }
        );
        assert.strictEqual(initialPick.status, 200);
        const firstMeetUrl = initialPick.body.meetUrl;

        // The pick above mails both parties asynchronously; wait, or a late confirmation
        // survives the clear and is read as the reschedule notice.
        await Promise.all(
          [CANDIDATE3_EMAIL, interviewerEmail].map((email) =>
            fetchMailpitMessagesWithRetry(MAILPIT_BASE_URL, `to:${email} subject:"Xác nhận lịch"`, {
              minCount: 1,
              maxRetries: 25,
              intervalMs: 200
            })
          )
        );

        // Clear Mailpit before reschedule
        await http.delete(`${MAILPIT_BASE_URL}/api/v1/messages`);

        // 2. HR reschedules -> 201 Created with new OPEN slots
        const rescheduleRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/reschedule`,
          { slots: [futureSlot(72, 60), futureSlot(96, 60)] },
          { headers: authHeaders(hr2.token) }
        );
        assert.strictEqual(rescheduleRes.status, 201, `Reschedule failed: ${rescheduleRes.rawText}`);
        assert.strictEqual(rescheduleRes.body.length, 2);
        assert.ok(rescheduleRes.body.every((s) => s.status === 'OPEN'));
        const newSlot1 = rescheduleRes.body[0];

        // Old schedule is CANCELLED, activeSchedule is null, new slots are OPEN
        const midInvRes = await http.get(`${BACKEND_BASE_URL}/api/v1/me/interviews`, {
          headers: authHeaders(cand3.token)
        });
        assert.strictEqual(midInvRes.status, 200);
        const midInv = midInvRes.body.find((item) => item.roundId === round.id);
        assert.strictEqual(midInv.activeSchedule, null, 'activeSchedule must be null immediately after reschedule');
        assert.strictEqual(midInv.scheduleHistory.length, 1);
        assert.strictEqual(midInv.scheduleHistory[0].status, 'CANCELLED');
        assert.strictEqual(midInv.slots.filter((s) => s.status === 'CANCELLED').length, 2);
        assert.strictEqual(midInv.slots.filter((s) => s.status === 'OPEN').length, 2);

        // Both candidate and interviewer receive Vietnamese reschedule notification emails (no .ics)
        const [candNotices, interviewerNotices] = await Promise.all([
          fetchMailpitMessagesWithRetry(MAILPIT_BASE_URL, CANDIDATE3_EMAIL, {
            minCount: 1,
            maxRetries: 25,
            intervalMs: 200
          }),
          fetchMailpitMessagesWithRetry(MAILPIT_BASE_URL, interviewerEmail, {
            minCount: 1,
            maxRetries: 25,
            intervalMs: 200
          })
        ]);
        assert.ok(candNotices?.messages?.length >= 1, 'Expected reschedule email for candidate');
        assert.ok(interviewerNotices?.messages?.length >= 1, 'Expected reschedule email for interviewer');

        for (const [partyLabel, msgId] of [
          ['candidate', candNotices.messages[0].ID],
          ['interviewer', interviewerNotices.messages[0].ID]
        ]) {
          const { detail, icsMeta } = await fetchMailpitDetailWithIcs(msgId);
          assert.ok(
            (detail?.Subject || '').includes('Thay đổi lịch phỏng vấn'),
            `${partyLabel} reschedule subject mismatch: ${detail?.Subject}`
          );
          assert.strictEqual(EMOJI_REGEX.test(detail?.HTML || ''), false, `${partyLabel} reschedule email must contain zero emoji`);
          assert.strictEqual(icsMeta, undefined, `${partyLabel} reschedule notice must not attach .ics`);
        }

        // 3. Candidate picks new slot -> 200 OK with new meetUrl
        const rePickRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
          { slotId: newSlot1.id },
          { headers: authHeaders(cand3.token) }
        );
        assert.strictEqual(rePickRes.status, 200, `Re-pick after reschedule failed: ${rePickRes.rawText}`);
        assert.strictEqual(rePickRes.body.status, 'SCHEDULED');
        assert.strictEqual(rePickRes.body.slotId, newSlot1.id);
        assert.notStrictEqual(rePickRes.body.meetUrl, firstMeetUrl, 'Rescheduled pick must generate a new Meet room URL');
      }
    );
  });

  it('TC-T1-UT06-08: Should return HR company weekly interviews on GET /api/v1/companies/me/interviews?from=&to= with :3000 parity and reject invalid range with 400', async () => {
    await withTempRound(
      { userId: CANDIDATE2_USER_ID, jobId: COMPANY2_SECOND_JOB_ID, roundName: 'Vòng lịch tuần HR' },
      async ({ appId, round }) => {
        const slotInWindow = futureSlot(36, 60);
        const proposeRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/rounds/${round.id}/slots`,
          { slots: [slotInWindow, futureSlot(60, 60)] },
          { headers: authHeaders(hr2.token) }
        );
        assert.strictEqual(proposeRes.status, 201);

        const pickRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/me/interviews/${round.id}/pick`,
          { slotId: proposeRes.body[0].id },
          { headers: authHeaders(cand2.token) }
        );
        assert.strictEqual(pickRes.status, 200);

        const fromValid = futureIsoOffset(24);
        const toValid = futureIsoOffset(48);

        const [calBackend, calProxy, calEmptyRange] = await Promise.all([
          http.get(
            `${BACKEND_BASE_URL}/api/v1/companies/me/interviews?from=${encodeURIComponent(fromValid)}&to=${encodeURIComponent(toValid)}`,
            { headers: authHeaders(hr2.token) }
          ),
          http.get(
            `${FRONTEND_BASE_URL}/api/v1/companies/me/interviews?from=${encodeURIComponent(fromValid)}&to=${encodeURIComponent(toValid)}`,
            { headers: authHeaders(hr2.token) }
          ),
          http.get(
            `${BACKEND_BASE_URL}/api/v1/companies/me/interviews?from=${encodeURIComponent(futureIsoOffset(120))}&to=${encodeURIComponent(futureIsoOffset(144))}`,
            { headers: authHeaders(hr2.token) }
          )
        ]);

        assert.strictEqual(calBackend.status, 200, `GET /companies/me/interviews failed: ${calBackend.rawText}`);
        assert.strictEqual(calProxy.status, 200);
        assert.deepStrictEqual(calBackend.body, calProxy.body, ':8080 and :3000 HR calendar must match');

        const item = calBackend.body.find((x) => x.roundId === round.id);
        assert.ok(item, 'HR calendar must include the newly scheduled interview within [from, to]');
        assert.strictEqual(item.scheduleId, pickRes.body.id);
        assert.strictEqual(item.applicationId, appId);
        assert.strictEqual(item.candidateUserId, CANDIDATE2_USER_ID);
        assert.strictEqual(item.jobId, COMPANY2_SECOND_JOB_ID);
        assert.strictEqual(item.roundName, 'Vòng lịch tuần HR');
        assert.strictEqual(item.meetUrl, pickRes.body.meetUrl);
        assert.strictEqual(item.status, 'SCHEDULED');

        assert.strictEqual(calEmptyRange.status, 200);
        assert.strictEqual(
          calEmptyRange.body.some((x) => x.roundId === round.id),
          false,
          'HR calendar must exclude interviews outside [from, to]'
        );

        // Invalid range (from > to) and malformed ISO timestamp -> 400 VALIDATION_ERROR
        const reversedRangeRes = await http.get(
          `${BACKEND_BASE_URL}/api/v1/companies/me/interviews?from=${encodeURIComponent(toValid)}&to=${encodeURIComponent(fromValid)}`,
          { headers: authHeaders(hr2.token) }
        );
        assertErrorResponse(reversedRangeRes, 400, 'VALIDATION_ERROR', 'HR calendar from > to');

        const malformedDateRes = await http.get(
          `${BACKEND_BASE_URL}/api/v1/companies/me/interviews?from=not-a-timestamp`,
          { headers: authHeaders(hr2.token) }
        );
        assertErrorResponse(malformedDateRes, 400, 'VALIDATION_ERROR', 'HR calendar malformed from', false);
      }
    );
  });
});
