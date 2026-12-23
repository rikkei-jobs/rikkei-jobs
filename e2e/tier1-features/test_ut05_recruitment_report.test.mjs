// Tier 1: Feature Coverage — UT-05 Recruitment Analytics Report & Excel Export (T023804)
// Verifies across :8080 and :3000:
// 1. TC-T1-UT05-01: Seeded temporary JD (10 views, 5 applied, 3 interview, 1 offer, 1 hired) -> exact JSON counts,
//    rates (50.0%, 60.0%, 33.33%, 100.0%, 10.0%), funnel, byJob, byCompany, byDay, and valid OOXML .xlsx download
//    (PK zip containing 3 sheets: Tổng quan, Theo JD, Theo doanh nghiệp + whitespace-prefixed formula neutralization).
// 2. TC-T1-UT05-02: V85 seed baseline (45 views, 9 K25 applications) & Anti-IDOR (hr2 passing companyId=1 or jobId=1
//    never sees Company 1 data; hr1@rikkeijobs.test remains untouched; STAFF filters by companyId, jobId, courseName).
// 3. TC-T1-UT05-03: Empty date range (2099-01-01..2099-01-05 -> zeros, zero errors), 400 validation errors (from > to,
//    > 366 days, negative IDs, control char in courseName), full 5-role RBAC (401/403/MUST_CHANGE_PASSWORD), SPA :3000.
// Cleans up all temporary DB records in finally/after() while keeping V85 (1..45), applications (1..9), and hr1 intact.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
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
  nextEmail,
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);
const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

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
    `${label}: error message must contain Vietnamese diacritics, got "${res.body.message}"`
  );
  assert.strictEqual(
    EMOJI_REGEX.test(res.body.message),
    false,
    `${label}: error message must not contain emoji`
  );
}

/**
 * Dependency-free OOXML (.xlsx) ZIP reader parsing the Central Directory and inflating XML entries via node:zlib.
 */
function readZipXmlEntries(zipBuffer) {
  assert.ok(
    Buffer.isBuffer(zipBuffer) && zipBuffer.length > 22 && zipBuffer[0] === 0x50 && zipBuffer[1] === 0x4b,
    'Export payload must start with PK ZIP signature'
  );

  let centralDirEndOffset = -1;
  const searchStart = Math.max(0, zipBuffer.length - 65557);
  for (let offset = zipBuffer.length - 22; offset >= searchStart; offset--) {
    if (zipBuffer.readUInt32LE(offset) === 0x06054b50) {
      centralDirEndOffset = offset;
      break;
    }
  }
  assert.ok(centralDirEndOffset >= 0, 'Valid .xlsx ZIP must contain End of Central Directory');

  const totalEntries = zipBuffer.readUInt16LE(centralDirEndOffset + 10);
  const centralDirOffset = zipBuffer.readUInt32LE(centralDirEndOffset + 16);
  const entries = new Map();

  let cursor = centralDirOffset;
  for (let index = 0; index < totalEntries; index++) {
    assert.strictEqual(zipBuffer.readUInt32LE(cursor), 0x02014b50, 'Invalid ZIP central directory header');
    const compressionMethod = zipBuffer.readUInt16LE(cursor + 10);
    const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
    const fileNameLength = zipBuffer.readUInt16LE(cursor + 28);
    const extraLength = zipBuffer.readUInt16LE(cursor + 30);
    const commentLength = zipBuffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);
    const entryName = zipBuffer.subarray(cursor + 46, cursor + 46 + fileNameLength).toString('utf8');

    const localNameLength = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLength = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const rawEntry = zipBuffer.subarray(dataStart, dataStart + compressedSize);
    const text =
      compressionMethod === 0
        ? rawEntry.toString('utf8')
        : zlib.inflateRawSync(rawEntry).toString('utf8');
    entries.set(entryName, text);

    cursor += 46 + fileNameLength + extraLength + commentLength;
  }
  return entries;
}

describe('Tier 1: UT-05 Recruitment Analytics Report & Excel Export (T023804)', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let postgresAvailable = false;

  let hr1 = null;
  let hr2 = null;
  let cand1 = null;
  let mentor1 = null;
  let staff1 = null;
  let admin1 = null;

  const createdJobIds = [];
  const createdViewIds = [];
  const createdAppIds = [];
  const createdUserIds = [];

  async function cleanupTrackedRecords() {
    if (!postgresAvailable) return;

    if (createdAppIds.length > 0) {
      const appIds = [...new Set(createdAppIds)]
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 9);
      if (appIds.length > 0) {
        const joined = appIds.join(',');
        await execPostgres(`DELETE FROM application_status_history WHERE application_id IN (${joined});`);
        await execPostgres(`DELETE FROM applications WHERE id IN (${joined});`);
      }
      createdAppIds.length = 0;
    }

    if (createdViewIds.length > 0) {
      const viewIds = [...new Set(createdViewIds)]
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 45);
      if (viewIds.length > 0) {
        await execPostgres(`DELETE FROM job_views WHERE id IN (${viewIds.join(',')});`);
      }
      createdViewIds.length = 0;
    }

    if (createdJobIds.length > 0) {
      const jobIds = [...new Set(createdJobIds)]
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 14);
      if (jobIds.length > 0) {
        const joined = jobIds.join(',');
        await execPostgres(`DELETE FROM job_views WHERE job_id IN (${joined});`);
        await execPostgres(`DELETE FROM applications WHERE job_id IN (${joined});`);
        await execPostgres(`DELETE FROM jobs WHERE id IN (${joined});`);
      }
      createdJobIds.length = 0;
    }

    if (createdUserIds.length > 0) {
      const userIds = [...new Set(createdUserIds)]
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 9);
      if (userIds.length > 0) {
        const joined = userIds.join(',');
        await execPostgres(`DELETE FROM candidate_profiles WHERE user_id IN (${joined});`);
        await execPostgres(`DELETE FROM users WHERE id IN (${joined});`);
      }
      createdUserIds.length = 0;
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

    if (backendOnline) {
      [hr1, hr2, cand1, mentor1, staff1, admin1] = await Promise.all([
        loginUser(BACKEND_BASE_URL, 'hr1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'mentor1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'staff1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'admin1@rikkeijobs.test', DEV_SEED_PASSWORD)
      ]);
    }
  });

  after(async () => {
    await cleanupTrackedRecords();
  });

  // --------------------------------------------------------------------------
  // TC-T1-UT05-01: Known seeded metrics (10/5/3/1/1) + Excel 3-sheet export + formula neutralization
  // --------------------------------------------------------------------------
  it('TC-T1-UT05-01: Should compute exact funnel metrics (10 views, 5 applied, 3 interview, 1 offer, 1 hired) and export valid 3-sheet .xlsx with formula neutralization', async () => {
    assert.ok(backendOnline && frontendOnline && postgresAvailable, 'Backend, frontend proxy, and Postgres must be reachable');

    const formulaTitle = '=SUM(1,2) Java Report UT05';
    const createJobRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/jobs`,
      {
        title: formulaTitle,
        position: 'Java Backend Engineer',
        level: 'JUNIOR',
        type: 'FULLTIME',
        quantity: 2,
        deadline: '2027-12-31T23:59:59+07:00',
        description: 'E2E UT-05 seeded verification job.'
      },
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(createJobRes.status, 201, `Create temp job failed: ${createJobRes.rawText}`);
    const tempJobId = createJobRes.body.id;
    createdJobIds.push(tempJobId);

    try {
      await execPostgres(`UPDATE jobs SET status = 'APPROVED' WHERE id = ${tempJobId};`);

      // Create 2 temporary candidate users so 5 applications use 5 distinct user_ids (1, 2, 3, temp4, temp5)
      const tempUserIds = [];
      for (let i = 1; i <= 2; i++) {
        const email = nextEmail(`cand-ut05-${i}`);
        const rawUserId = await execPostgres(
          `INSERT INTO users (email, password_hash, full_name, role_id, status, must_change_password, failed_login_count, created_at, updated_at)
           SELECT '${email}', password_hash, 'Ứng viên Báo Cáo UT05 ${i}', role_id, 'ACTIVE', FALSE, 0, NOW(), NOW()
           FROM users WHERE id = 1
           RETURNING id;`
        );
        const uid = Number(rawUserId.split(/\r?\n/)[0].trim());
        assert.ok(Number.isInteger(uid) && uid > 9);
        createdUserIds.push(uid);
        tempUserIds.push(uid);
      }

      // Seed exactly 10 job_views within the last 3 days
      const viewRowsRaw = await execPostgres(
        `INSERT INTO job_views (job_id, viewer_user_id, viewed_at)
         SELECT ${tempJobId}, CASE WHEN gs <= 3 THEN gs ELSE NULL END, NOW() - ((gs % 3) * INTERVAL '1 day') - INTERVAL '1 hour'
         FROM generate_series(1, 10) AS gs
         RETURNING id;`
      );
      for (const line of viewRowsRaw.split(/\r?\n/)) {
        const vid = Number(line.trim());
        if (Number.isInteger(vid) && vid > 45) createdViewIds.push(vid);
      }

      // Seed 5 applications: #1 SUBMITTED, #2 SCREENING, #3 INTERVIEW, #4 INTERVIEW, #5 HIRED (via INTERVIEW -> OFFER -> HIRED)
      const applicantSpecs = [
        { userId: 1, status: 'SUBMITTED', stages: ['SUBMITTED'] },
        { userId: 2, status: 'SCREENING', stages: ['SUBMITTED', 'SCREENING'] },
        { userId: 3, status: 'INTERVIEW', stages: ['SUBMITTED', 'SCREENING', 'INTERVIEW'] },
        { userId: tempUserIds[0], status: 'INTERVIEW', stages: ['SUBMITTED', 'SCREENING', 'INTERVIEW'] },
        { userId: tempUserIds[1], status: 'HIRED', stages: ['SUBMITTED', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED'] }
      ];

      for (const [idx, spec] of applicantSpecs.entries()) {
        const rawAppId = await execPostgres(
          `INSERT INTO applications (job_id, user_id, cv_id, cv_snapshot_url, cover_letter, status, version, created_at, updated_at)
           VALUES (${tempJobId}, ${spec.userId}, 1, '/api/v1/me/applications/1/cv-snapshot', 'UT-05 seeded application', '${spec.status}', 0, NOW() - INTERVAL '${idx % 3} days' - INTERVAL '2 hours', NOW())
           RETURNING id;`
        );
        const appId = Number(rawAppId.split(/\r?\n/)[0].trim());
        assert.ok(Number.isInteger(appId) && appId > 9);
        createdAppIds.push(appId);

        for (let s = 0; s < spec.stages.length; s++) {
          const fromStatus = s === 0 ? 'NULL' : `'${spec.stages[s - 1]}'`;
          const toStatus = spec.stages[s];
          await execPostgres(
            `INSERT INTO application_status_history (application_id, from_status, to_status, actor_id, note, created_at)
             VALUES (${appId}, ${fromStatus}, '${toStatus}', ${hr2.user.id}, 'UT-05 history', NOW() - INTERVAL '${idx % 3} days' - INTERVAL '1 hour');`
          );
        }
      }

      // Query report across :8080 (HR), :3000 (HR), and :8080 (STAFF)
      const [hrDirectRes, hrProxyRes, staffRes] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/reports/recruitment?jobId=${tempJobId}`, {
          headers: authHeaders(hr2.token)
        }),
        http.get(`${FRONTEND_BASE_URL}/api/v1/reports/recruitment?jobId=${tempJobId}`, {
          headers: authHeaders(hr2.token)
        }),
        http.get(`${BACKEND_BASE_URL}/api/v1/reports/recruitment?jobId=${tempJobId}`, {
          headers: authHeaders(staff1.token)
        })
      ]);

      assert.strictEqual(hrDirectRes.status, 200, `HR report failed: ${hrDirectRes.rawText}`);
      assert.strictEqual(hrProxyRes.status, 200);
      assert.deepStrictEqual(hrProxyRes.body, hrDirectRes.body, ':3000 proxy must match :8080 report JSON');
      assert.strictEqual(staffRes.status, 200);

      for (const report of [hrDirectRes.body, staffRes.body]) {
        assert.strictEqual(report.totals.views, 10);
        assert.strictEqual(report.totals.applied, 5);
        assert.strictEqual(report.totals.interview, 3);
        assert.strictEqual(report.totals.offer, 1);
        assert.strictEqual(report.totals.hired, 1);
        assert.strictEqual(report.totals.viewToApplyRate, 50.0);
        assert.strictEqual(report.totals.applyToInterviewRate, 60.0);
        assert.strictEqual(report.totals.interviewToOfferRate, 33.33);
        assert.strictEqual(report.totals.offerToHiredRate, 100.0);
        assert.strictEqual(report.totals.overallConversionRate, 10.0);

        assert.strictEqual(report.funnel.length, 5);
        assert.deepStrictEqual(
          report.funnel.map((step) => [step.step, step.count]),
          [
            ['VIEWS', 10],
            ['APPLIED', 5],
            ['INTERVIEW', 3],
            ['OFFER', 1],
            ['HIRED', 1]
          ]
        );

        assert.strictEqual(report.byJob.length, 1);
        assert.strictEqual(report.byJob[0].jobId, tempJobId);
        assert.strictEqual(report.byJob[0].views, 10);
        assert.strictEqual(report.byJob[0].applied, 5);
        assert.strictEqual(report.byJob[0].interview, 3);
        assert.strictEqual(report.byJob[0].offer, 1);
        assert.strictEqual(report.byJob[0].hired, 1);

        assert.strictEqual(report.byCompany.length, 1);
        assert.strictEqual(report.byCompany[0].companyId, 2);

        const daySum = report.byDay.reduce(
          (acc, d) => ({
            views: acc.views + d.views,
            applied: acc.applied + d.applied,
            interview: acc.interview + d.interview,
            offer: acc.offer + d.offer,
            hired: acc.hired + d.hired
          }),
          { views: 0, applied: 0, interview: 0, offer: 0, hired: 0 }
        );
        assert.deepStrictEqual(daySum, { views: 10, applied: 5, interview: 3, offer: 1, hired: 1 });
      }

      // Excel export verification via :8080 and :3000
      const [exportDirectRes, exportProxyRes] = await Promise.all([
        http.getBuffer(`${BACKEND_BASE_URL}/api/v1/reports/recruitment/export?jobId=${tempJobId}`, {
          headers: authHeaders(hr2.token)
        }),
        http.getBuffer(`${FRONTEND_BASE_URL}/api/v1/reports/recruitment/export?jobId=${tempJobId}`, {
          headers: authHeaders(hr2.token)
        })
      ]);

      for (const [label, res] of [
        [':8080', exportDirectRes],
        [':3000', exportProxyRes]
      ]) {
        assert.strictEqual(res.status, 200, `${label} export failed (${res.status})`);
        assert.ok(
          (res.headers.get('content-type') || '').includes(XLSX_CONTENT_TYPE),
          `${label} Content-Type must be .xlsx`
        );
        assert.ok(
          (res.headers.get('content-disposition') || '').includes('.xlsx'),
          `${label} Content-Disposition must carry .xlsx filename`
        );

        const entries = readZipXmlEntries(res.rawBuffer);
        const workbookXml = entries.get('xl/workbook.xml') || '';
        const sheet1Xml = entries.get('xl/worksheets/sheet1.xml') || '';
        const sheet2Xml = entries.get('xl/worksheets/sheet2.xml') || '';
        const sheet3Xml = entries.get('xl/worksheets/sheet3.xml') || '';

        assert.ok(workbookXml.includes('Tổng quan'), 'Workbook must contain Tổng quan sheet');
        assert.ok(workbookXml.includes('Theo JD'), 'Workbook must contain Theo JD sheet');
        assert.ok(workbookXml.includes('Theo doanh nghiệp'), 'Workbook must contain Theo doanh nghiệp sheet');
        assert.ok(sheet1Xml.includes('<v>10</v>') && sheet1Xml.includes('<v>5</v>'), 'Overview sheet must include 10 & 5');
        assert.ok(sheet1Xml.includes('<v>3</v>') && sheet1Xml.includes('<v>1</v>'), 'Overview sheet must include 3 & 1');
        assert.ok(
          sheet2Xml.includes('&apos;=SUM(1,2) Java Report UT05'),
          'Theo JD sheet must neutralize Excel formula with &apos;'
        );
        assert.ok(sheet3Xml.includes('Công ty'), 'Theo doanh nghiệp sheet must include company row');
      }
    } finally {
      await cleanupTrackedRecords();
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-UT05-02: V85 seed parity & Anti-IDOR (HR pinned to own company, STAFF filters)
  // --------------------------------------------------------------------------
  it('TC-T1-UT05-02: Should match V85+V22+V70 baseline metrics for STAFF (45 views, 9 K25 applied) and isolate hr2 from Company 1', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    // Opening a JD records a view (DN-04), so drop what earlier suites added to the V85 seed (1..45).
    await execPostgres('DELETE FROM job_views WHERE id > 45;');

    // 1. STAFF unfiltered & courseName=K25 check against V85 (45 views) + V22/V70 (9 K25 applications)
    const staffK25Res = await http.get(
      `${BACKEND_BASE_URL}/api/v1/reports/recruitment?courseName=K25`,
      { headers: authHeaders(staff1.token) }
    );
    assert.strictEqual(staffK25Res.status, 200, `STAFF courseName=K25 failed: ${staffK25Res.rawText}`);
    assert.strictEqual(staffK25Res.body.totals.views, 45, 'V85 seeds 45 job views across 5 companies');
    assert.strictEqual(staffK25Res.body.totals.applied, 9, 'V22 (7) + V70 (2) seeds 9 K25 applications');
    assert.ok(staffK25Res.body.byCompany.length >= 5, 'STAFF must see all 5 companies');
    assert.ok(staffK25Res.body.availableCompanies.length >= 5);
    assert.ok(staffK25Res.body.availableCourses.includes('K25'), 'STAFF must receive K25 in availableCourses');

    // 2. STAFF companyId=1 & jobId=1 -> 10 views from V85
    const staffJob1Res = await http.get(
      `${BACKEND_BASE_URL}/api/v1/reports/recruitment?companyId=1&jobId=1`,
      { headers: authHeaders(staff1.token) }
    );
    assert.strictEqual(staffJob1Res.status, 200);
    assert.strictEqual(staffJob1Res.body.totals.views, 10, 'V85 seeds 10 views on Company 1 job 1');

    // 3. Anti-IDOR: hr2 (Company 2) passes companyId=1 -> strictly pinned to Company 2 (13 views, 0 Company 1 leakage)
    const hr2SpoofCompanyRes = await http.get(
      `${FRONTEND_BASE_URL}/api/v1/reports/recruitment?companyId=1&courseName=K25`,
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(hr2SpoofCompanyRes.status, 200);
    assert.strictEqual(hr2SpoofCompanyRes.body.totals.views, 13, 'V85 Company 2 has 13 views (job 2=8, job 8=5)');
    assert.strictEqual(
      hr2SpoofCompanyRes.body.byCompany.some((c) => c.companyId === 1),
      false,
      'hr2 must never see Company 1 in byCompany'
    );
    assert.strictEqual(
      hr2SpoofCompanyRes.body.byJob.some((j) => j.companyId === 1),
      false,
      'hr2 must never see Company 1 in byJob'
    );
    assert.strictEqual(
      hr2SpoofCompanyRes.body.availableJobs.some((j) => j.companyId === 1),
      false,
      'hr2 must never see Company 1 in availableJobs'
    );
    assert.deepStrictEqual(hr2SpoofCompanyRes.body.availableCourses, [], 'HR must not receive STAFF course filter list');

    // 4. Anti-IDOR: hr2 passes foreign jobId=1 (Company 1) -> zeroed metrics, zero Company 1 rows
    const hr2ForeignJobRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/reports/recruitment?jobId=1`,
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(hr2ForeignJobRes.status, 200);
    assert.strictEqual(hr2ForeignJobRes.body.totals.views, 0);
    assert.strictEqual(hr2ForeignJobRes.body.totals.applied, 0);
    assert.deepStrictEqual(hr2ForeignJobRes.body.byJob, []);
    assert.deepStrictEqual(hr2ForeignJobRes.body.byCompany, []);
  });

  // --------------------------------------------------------------------------
  // TC-T1-UT05-03: Empty range (zeros), 400 validations, 5-role RBAC & SPA routes
  // --------------------------------------------------------------------------
  it('TC-T1-UT05-03: Should handle empty date ranges with zeros, reject invalid inputs (400), enforce RBAC (401/403), and serve SPA routes on :3000', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    // 1. Empty future date range -> 200 with zeroed metrics and 5 zero-filled days
    const emptyRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/reports/recruitment?from=2099-01-01&to=2099-01-05`,
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(emptyRes.status, 200, `Empty range failed: ${emptyRes.rawText}`);
    assert.strictEqual(emptyRes.body.totals.views, 0);
    assert.strictEqual(emptyRes.body.totals.applied, 0);
    assert.strictEqual(emptyRes.body.totals.overallConversionRate, 0);
    assert.strictEqual(emptyRes.body.byDay.length, 5);

    // 2. 400 VALIDATION_ERROR checks on both JSON and /export
    const badQueries = [
      'from=2026-12-10&to=2026-12-01',
      'from=2025-01-01&to=2026-12-31',
      'companyId=0',
      'companyId=-1',
      'jobId=0',
      `courseName=${encodeURIComponent('K25\u0000')}`
    ];
    for (const query of badQueries) {
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/reports/recruitment?${query}`, {
          headers: authHeaders(staff1.token)
        }),
        400,
        'VALIDATION_ERROR',
        `JSON report ${query}`
      );
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/reports/recruitment/export?${query}`, {
          headers: authHeaders(staff1.token)
        }),
        400,
        'VALIDATION_ERROR',
        `Excel export ${query}`
      );
    }

    // 3. RBAC 401/403 & hr1 MUST_CHANGE_PASSWORD across JSON + /export
    for (const path of ['/api/v1/reports/recruitment', '/api/v1/reports/recruitment/export']) {
      assertErrorContract(await http.get(`${BACKEND_BASE_URL}${path}`), 401, 'UNAUTHORIZED', `Anon ${path}`);
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}${path}`, { headers: authHeaders(hr1.token) }),
        403,
        'MUST_CHANGE_PASSWORD',
        `hr1 ${path}`
      );
      for (const [role, caller] of [['CANDIDATE', cand1], ['MENTOR', mentor1], ['ADMIN', admin1]]) {
        assertErrorContract(
          await http.get(`${BACKEND_BASE_URL}${path}`, { headers: authHeaders(caller.token) }),
          403,
          'FORBIDDEN',
          `${role} ${path}`
        );
      }
    }

    // 4. SPA routes on :3000 return 200 text/html
    for (const spaPath of ['/hr/reports', '/staff/reports']) {
      const res = await http.get(`${FRONTEND_BASE_URL}${spaPath}`, { timeoutMs: 8000 });
      assert.strictEqual(res.status, 200, `Expected 200 for ${spaPath}, got ${res.status}`);
      assert.ok((res.headers.get('content-type') || '').includes('text/html'));
      assert.ok(res.rawText.includes('<div id="root">'));
    }
  });
});
