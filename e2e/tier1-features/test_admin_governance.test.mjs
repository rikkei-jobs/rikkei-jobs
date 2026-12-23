// Tier 1: Feature Coverage — NT-12 Admin Governance (T023019)
// Verifies across :8080 (and the SPA shell on :3000):
// 1. ADMIN creates a skill that appears in the public catalogue; duplicate code -> 409;
//    deactivated skill leaves the catalogue; unused skill hard-deletes cleanly.
// 2. Score weights: total != 100 -> 400 VALIDATION_ERROR; valid save -> 200 (restored after).
// 3. Evaluation template CRUD with criteria.
// 4. Evidence/profile edits without reason -> 400; with reason -> change_logs old/new values.
// 5. Candidate data-report lifecycle: report own evidence -> admin resolves -> candidate sees it.
// 6. Non-ADMIN tokens -> 403 on /admin/*, anonymous -> 401.
// Cleans up all NT12-E2E rows and restores weights/evidence/profile in after().

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { BACKEND_BASE_URL, FRONTEND_BASE_URL, isReachable } from '../config.mjs';
import { http } from '../helpers/http-client.mjs';
import {
  EMOJI_REGEX,
  VIETNAMESE_DIACRITIC_REGEX,
  authHeaders,
  loginUser,
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);
const SKILL_CODE = 'NT12_E2E';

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
  assert.ok(VIETNAMESE_DIACRITIC_REGEX.test(res.body.message), `${label}: message must have diacritics`);
  assert.strictEqual(EMOJI_REGEX.test(res.body.message), false, `${label}: message must not contain emoji`);
}

describe('Tier 1: NT-12 Admin Governance (T023019)', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let admin = null;
  let staff = null;
  let hr2 = null;
  let cand1 = null;
  let createdSkillId = null;
  let createdTemplateId = null;
  let firstEvidence = null;
  let originalEvidenceScore = null;
  let originalHeadline = null;

  const adminHeaders = () => authHeaders(admin.token);

  // Evidence rows are recreated (new ids) whenever scores are recomputed (weight saves,
  // evidence edits), so re-read the fixture right before each test that references it.
  async function refreshEvidenceFixture() {
    const skillsRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills`, {
      headers: authHeaders(cand1.token)
    });
    const item = (skillsRes.body ?? []).find((s) => s.evidences?.length > 0);
    firstEvidence = item?.evidences?.[0] ?? null;
    return firstEvidence;
  }

  async function putWeights(weights) {
    const res = await http.put(
      `${BACKEND_BASE_URL}/api/v1/admin/score-weights`,
      { weights },
      { headers: adminHeaders() }
    );
    assert.strictEqual(res.status, 200, `weight save failed: ${res.status} (${res.rawText})`);
    return res;
  }

  const DEFAULT_WEIGHTS = [
    { source: 'LMS', weight: 30 },
    { source: 'EXAM', weight: 20 },
    { source: 'INTERNSHIP', weight: 25 },
    { source: 'MENTOR', weight: 25 }
  ];

  before(async () => {
    backendOnline = await isReachable(BACKEND_BASE_URL);
    frontendOnline = await isReachable(FRONTEND_BASE_URL);
    if (backendOnline) {
      admin = await loginUser(BACKEND_BASE_URL, 'admin1@rikkeijobs.test');
      staff = await loginUser(BACKEND_BASE_URL, 'staff1@rikkeijobs.test');
      hr2 = await loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test');
      cand1 = await loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test');
      await putWeights(DEFAULT_WEIGHTS);

      const profileRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me`, {
        headers: authHeaders(cand1.token)
      });
      if (profileRes.status === 200) {
        originalHeadline = profileRes.body.headline ?? null;
      }
      const skillsRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills`, {
        headers: authHeaders(cand1.token)
      });
      const item = (skillsRes.body ?? []).find((s) => s.evidences?.length > 0);
      firstEvidence = item?.evidences?.[0] ?? null;
      originalEvidenceScore = firstEvidence?.score ?? null;
    }
  });

  after(async () => {
    try {
      if (backendOnline && admin) {
        await putWeights(DEFAULT_WEIGHTS).catch(() => {});
        if (createdTemplateId != null) {
          await http.delete(
            `${BACKEND_BASE_URL}/api/v1/admin/evaluation-templates/${createdTemplateId}`,
            { headers: adminHeaders() }
          );
        }
        if (firstEvidence?.id != null && originalEvidenceScore != null) {
          await http.put(
            `${BACKEND_BASE_URL}/api/v1/admin/evidences/${firstEvidence.id}`,
            { score: originalEvidenceScore, reason: 'NT12-E2E-restore' },
            { headers: adminHeaders() }
          );
        }
        if (originalHeadline != null) {
          await http.put(
            `${BACKEND_BASE_URL}/api/v1/admin/profiles/${cand1.user.id}`,
            { headline: originalHeadline, reason: 'NT12-E2E-restore' },
            { headers: adminHeaders() }
          );
        }
        if (createdSkillId != null) {
          await http.delete(`${BACKEND_BASE_URL}/api/v1/admin/skills/${createdSkillId}`, {
            headers: adminHeaders()
          });
        }
      }
    } catch {
      // Fall through to SQL cleanup for any rows the API could not remove.
    }
    try {
      await execPostgres(`
        DELETE FROM change_logs WHERE reason LIKE 'NT12-E2E%';
        DELETE FROM data_reports WHERE content LIKE 'NT12-E2E%';
        DELETE FROM evaluation_templates WHERE name LIKE 'NT12-E2E%';
        DELETE FROM skills WHERE code = '${SKILL_CODE}';
      `);
    } catch {
      // Postgres may be unavailable in non-Docker runs; API cleanup above is primary.
    }
  });

  it('TC-T1-NT12-01: ADMIN creates a skill visible in the catalogue; duplicate code -> 409', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    const res = await http.post(
      `${BACKEND_BASE_URL}/api/v1/admin/skills`,
      {
        code: SKILL_CODE,
        nameVi: 'Kỹ năng NT12 E2E',
        nameEn: 'NT12 E2E Skill',
        skillGroup: 'GENERAL',
        scale: '0-100',
        description: 'Mẫu NT12 E2E'
      },
      { headers: adminHeaders() }
    );
    assert.strictEqual(res.status, 201, `expected 201, got ${res.status} (${res.rawText})`);
    assert.strictEqual(res.body.code, SKILL_CODE);
    assert.strictEqual(res.body.active, true);
    createdSkillId = res.body.id;

    const catalogue = await http.get(`${BACKEND_BASE_URL}/api/v1/skills`, {
      headers: adminHeaders()
    });
    assert.strictEqual(catalogue.status, 200);
    assert.ok(
      catalogue.body.some((s) => s.code === SKILL_CODE),
      'new skill must appear in the public catalogue used by JD forms and profiles'
    );

    const duplicate = await http.post(
      `${BACKEND_BASE_URL}/api/v1/admin/skills`,
      { code: SKILL_CODE, nameVi: 'Trùng mã', nameEn: 'Duplicate', skillGroup: 'GENERAL' },
      { headers: adminHeaders() }
    );
    assertErrorContract(duplicate, 409, 'CONFLICT', 'duplicate skill code');
  });

  it('TC-T1-NT12-02: deactivated skill leaves the catalogue; unused skill deletes cleanly', async () => {
    assert.ok(backendOnline && createdSkillId != null, 'created skill fixture must exist');
    const off = await http.patch(
      `${BACKEND_BASE_URL}/api/v1/admin/skills/${createdSkillId}/active`,
      { active: false },
      { headers: adminHeaders() }
    );
    assert.strictEqual(off.status, 200, `expected 200, got ${off.status} (${off.rawText})`);
    assert.strictEqual(off.body.active, false);

    const catalogue = await http.get(`${BACKEND_BASE_URL}/api/v1/skills`, {
      headers: adminHeaders()
    });
    assert.ok(
      !catalogue.body.some((s) => s.code === SKILL_CODE),
      'inactive skill must not appear in the public catalogue'
    );

    const del = await http.delete(`${BACKEND_BASE_URL}/api/v1/admin/skills/${createdSkillId}`, {
      headers: adminHeaders()
    });
    assert.strictEqual(del.status, 204, `expected 204, got ${del.status} (${del.rawText})`);
    createdSkillId = null;
  });

  it('TC-T1-NT12-03: score weights totaling other than 100 are rejected', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    const bad = await http.put(
      `${BACKEND_BASE_URL}/api/v1/admin/score-weights`,
      {
        weights: [
          { source: 'LMS', weight: 30 },
          { source: 'EXAM', weight: 20 },
          { source: 'INTERNSHIP', weight: 25 },
          { source: 'MENTOR', weight: 24 }
        ]
      },
      { headers: adminHeaders() }
    );
    assertErrorContract(bad, 400, 'VALIDATION_ERROR', 'weights total 99');

    const ok = await putWeights([
      { source: 'LMS', weight: 40 },
      { source: 'EXAM', weight: 10 },
      { source: 'INTERNSHIP', weight: 25 },
      { source: 'MENTOR', weight: 25 }
    ]);
    assert.strictEqual(ok.body.find((w) => w.source === 'LMS').weight, 40);
    await putWeights(DEFAULT_WEIGHTS);
  });

  it('TC-T1-NT12-04: ADMIN CRUD evaluation template with criteria', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    const skills = await http.get(`${BACKEND_BASE_URL}/api/v1/admin/skills`, {
      headers: adminHeaders()
    });
    const java = skills.body.find((s) => s.code === 'JAVA');
    assert.ok(java, 'JAVA skill fixture must exist');

    const created = await http.post(
      `${BACKEND_BASE_URL}/api/v1/admin/evaluation-templates`,
      {
        name: 'NT12-E2E template',
        position: 'JAVA_BACKEND_FRESHER',
        context: 'INTERNSHIP',
        active: true,
        criteria: [{ skillId: java.id, description: 'Đánh giá Java NT12', weight: 40 }]
      },
      { headers: adminHeaders() }
    );
    assert.strictEqual(created.status, 201, `expected 201, got ${created.status} (${created.rawText})`);
    createdTemplateId = created.body.id;
    assert.strictEqual(created.body.criteria.length, 1);
    assert.strictEqual(created.body.criteria[0].skillId, java.id);

    const updated = await http.put(
      `${BACKEND_BASE_URL}/api/v1/admin/evaluation-templates/${createdTemplateId}`,
      {
        name: 'NT12-E2E template v2',
        position: 'JAVA_BACKEND_FRESHER',
        context: 'INTERNSHIP',
        active: true,
        criteria: [{ skillId: java.id, description: 'Đánh giá Java v2', weight: 55 }]
      },
      { headers: adminHeaders() }
    );
    assert.strictEqual(updated.status, 200);
    assert.strictEqual(updated.body.name, 'NT12-E2E template v2');
    assert.strictEqual(Number(updated.body.criteria[0].weight), 55);

    const del = await http.delete(
      `${BACKEND_BASE_URL}/api/v1/admin/evaluation-templates/${createdTemplateId}`,
      { headers: adminHeaders() }
    );
    assert.strictEqual(del.status, 204, `expected 204, got ${del.status}`);
    createdTemplateId = null;
  });

  it('TC-T1-NT12-05: evidence/profile edits require reason and are audited in change-logs', async () => {
    await refreshEvidenceFixture();
    assert.ok(backendOnline && firstEvidence?.id != null, 'candidate1 evidence fixture must exist');
    originalEvidenceScore = firstEvidence.score;

    const noReason = await http.put(
      `${BACKEND_BASE_URL}/api/v1/admin/evidences/${firstEvidence.id}`,
      { score: 99 },
      { headers: adminHeaders() }
    );
    assertErrorContract(noReason, 400, 'VALIDATION_ERROR', 'evidence edit without reason');

    const noReasonProfile = await http.put(
      `${BACKEND_BASE_URL}/api/v1/admin/profiles/${cand1.user.id}`,
      { headline: 'Headline NT12 E2E' },
      { headers: adminHeaders() }
    );
    assertErrorContract(noReasonProfile, 400, 'VALIDATION_ERROR', 'profile edit without reason');

    const edited = await http.put(
      `${BACKEND_BASE_URL}/api/v1/admin/evidences/${firstEvidence.id}`,
      { score: 99, reason: 'NT12-E2E-sửa điểm kiểm chứng' },
      { headers: adminHeaders() }
    );
    assert.strictEqual(edited.status, 200, `expected 200, got ${edited.status} (${edited.rawText})`);
    assert.strictEqual(Number(edited.body.score), 99);

    const logs = await http.get(
      `${BACKEND_BASE_URL}/api/v1/admin/change-logs?entity=EVIDENCE`,
      { headers: adminHeaders() }
    );
    assert.strictEqual(logs.status, 200);
    assert.ok(
      logs.body.items.some(
        (l) => l.entityId === firstEvidence.id && l.field === 'score' && l.newValue.includes('99')
      ),
      'change-logs must record old/new values for the evidence edit'
    );
  });

  it('TC-T1-NT12-06: candidate report lifecycle visible to admin and candidate', async () => {
    await refreshEvidenceFixture();
    assert.ok(backendOnline && firstEvidence?.id != null, 'candidate1 evidence fixture must exist');
    const created = await http.post(
      `${BACKEND_BASE_URL}/api/v1/me/data-reports`,
      { evidenceId: firstEvidence.id, content: 'NT12-E2E-điểm không đúng' },
      { headers: authHeaders(cand1.token) }
    );
    assert.strictEqual(created.status, 201, `expected 201, got ${created.status} (${created.rawText})`);
    assert.strictEqual(created.body.status, 'OPEN');
    const reportId = created.body.id;

    const queue = await http.get(`${BACKEND_BASE_URL}/api/v1/admin/data-reports?status=OPEN`, {
      headers: adminHeaders()
    });
    assert.strictEqual(queue.status, 200);
    assert.ok(
      queue.body.items.some((r) => r.id === reportId),
      'admin queue must contain the OPEN report'
    );

    const resolved = await http.put(
      `${BACKEND_BASE_URL}/api/v1/admin/data-reports/${reportId}`,
      { status: 'RESOLVED', resolution: 'NT12-E2E-đã xác minh và sửa' },
      { headers: adminHeaders() }
    );
    assert.strictEqual(resolved.status, 200, `expected 200, got ${resolved.status} (${resolved.rawText})`);
    assert.strictEqual(resolved.body.status, 'RESOLVED');
    assert.strictEqual(resolved.body.resolution, 'NT12-E2E-đã xác minh và sửa');

    const mine = await http.get(`${BACKEND_BASE_URL}/api/v1/me/data-reports`, {
      headers: authHeaders(cand1.token)
    });
    assert.strictEqual(mine.status, 200);
    const mineReport = mine.body.items.find((r) => r.id === reportId);
    assert.ok(mineReport, 'candidate must see own report');
    assert.strictEqual(mineReport.status, 'RESOLVED');
    assert.strictEqual(mineReport.resolution, 'NT12-E2E-đã xác minh và sửa');
  });

  it('TC-T1-NT12-07: non-ADMIN tokens get 403 on /admin/* and anonymous gets 401', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    for (const [session, label] of [
      [staff, 'STAFF'],
      [hr2, 'HR'],
      [cand1, 'CANDIDATE']
    ]) {
      const res = await http.get(`${BACKEND_BASE_URL}/api/v1/admin/skills`, {
        headers: authHeaders(session.token)
      });
      assert.strictEqual(res.status, 403, `${label} must get 403, got ${res.status}`);
      assertUnifiedErrorResponse(res);
      assert.strictEqual(res.body.code, 'FORBIDDEN');
    }
    const weights = await http.get(`${BACKEND_BASE_URL}/api/v1/admin/score-weights`, {
      headers: authHeaders(staff.token)
    });
    assert.strictEqual(weights.status, 403, `STAFF must get 403 on score-weights, got ${weights.status}`);
    const anon = await http.get(`${BACKEND_BASE_URL}/api/v1/admin/skills`);
    assert.strictEqual(anon.status, 401, `anonymous must get 401, got ${anon.status}`);
  });

  it('TC-T1-NT12-08: SPA shell serves /admin/governance on the frontend origin', async () => {
    assert.ok(frontendOnline, 'Frontend service must be reachable');
    const res = await http.get(`${FRONTEND_BASE_URL}/admin/governance`);
    assert.strictEqual(res.status, 200, `SPA route must return 200, got ${res.status}`);
    assert.match(res.rawText, /<div id="root">/, 'SPA shell must contain the React root element');
  });
});
