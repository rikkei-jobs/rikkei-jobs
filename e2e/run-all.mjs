#!/usr/bin/env node
// Rikkei Jobs Opaque-Box E2E Test Suite Runner
// Executes all 4 Tiers of integration and end-to-end tests

import { run } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ANSI color helpers
const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  white: '\x1b[37m',
  bgBlue: '\x1b[44m',
};

console.log(`${c.bold}${c.bgBlue}${c.white} ============================================================== ${c.reset}`);
console.log(`${c.bold}${c.cyan}   RIKKEI JOBS — OPAQUE-BOX E2E TEST SUITE RUNNER (4 TIERS)    ${c.reset}`);
console.log(`${c.bold}${c.bgBlue}${c.white} ============================================================== ${c.reset}\n`);

const testTiers = [
  {
    tier: 'Tier 1 — Feature Coverage (Base Happy Path)',
    dir: path.join(__dirname, 'tier1-features'),
    files: [
      'test_mock_11_endpoints.test.mjs',
      'test_mock_4_tools.test.mjs',
      'test_backend_health_errors.test.mjs',
      'test_frontend_stack.test.mjs',
      'test_auth_features.test.mjs',
      'test_round_b_features.test.mjs',
      'test_composite_competency_badges.test.mjs',
      'test_evaluation_links.test.mjs',
      'test_evaluation_features.test.mjs',
      'test_mentor_evaluation_dg04.test.mjs',
      'test_company_features.test.mjs',
      'test_openapi_docs.test.mjs',
      'test_self_assessment.test.mjs',
      'test_profile_visibility.test.mjs',
      'test_cv_builder.test.mjs',
      'test_ai_cv_drafts.test.mjs',
      'test_ai_interview_practice.test.mjs',
      'test_staff_profile_review.test.mjs',
      'test_internships.test.mjs',
      'test_applications.test.mjs',
      'test_recruitment_process.test.mjs',
      'test_offer_onboarding.test.mjs',
      'test_interview_schedule.test.mjs',
      'test_recruitment_board.test.mjs',
      'test_data_sync.test.mjs',
      'test_learning_enrollment.test.mjs',
      'test_learning_path.test.mjs',
      'test_internship_placements.test.mjs',
      'test_internship_detail.test.mjs',
      'test_dn02_jobs.test.mjs',
      'test_dn05_company_hr.test.mjs',
      'test_dn06_job_matching.test.mjs',
      'test_dn03_hr_sourcing.test.mjs',
      'test_ut03_contact_protection.test.mjs',
      'test_ut05_recruitment_report.test.mjs',
      'test_staff_upskilling.test.mjs',
      'test_admin_governance.test.mjs',
      'test_jd_moderation.test.mjs',
      'test_dn04_job_listing.test.mjs'
    ]
  },
  {
    tier: 'Tier 2 — Boundary, Corner Cases & Security',
    dir: path.join(__dirname, 'tier2-boundaries'),
    files: [
      'test_mock_auth_boundaries.test.mjs',
      'test_mock_business_boundaries.test.mjs',
      'test_backend_error_boundaries.test.mjs',
      'test_auth_boundaries.test.mjs',
      'test_round_b_boundaries.test.mjs',
      'test_evaluation_boundaries.test.mjs',
      'test_company_boundaries.test.mjs',
      'test_rbac_matrix_boundaries.test.mjs',
      'test_ai_governance_admin.test.mjs'
    ]
  },
  {
    tier: 'Tier 3 — Pairwise Combinations & Cross-Feature',
    dir: path.join(__dirname, 'tier3-combinations'),
    files: [
      'test_cross_feature_combinations.test.mjs',
      'test_auth_lifecycles.test.mjs',
      'test_round_b_combinations.test.mjs',
      'test_company_combinations.test.mjs'
    ]
  },
  {
    tier: 'Tier 4 — Real-World Application Scenarios',
    dir: path.join(__dirname, 'tier4-scenarios'),
    files: [
      'test_real_world_scenarios.test.mjs',
      'test_auth_security_audit.test.mjs',
      'test_round_b_scenarios.test.mjs',
      'test_evaluation_scenarios.test.mjs',
      'test_company_scenarios.test.mjs',
      'test_security_nt08.test.mjs',
      'test_real_cv_application.test.mjs'
    ]
  }
];

// Collect all test files with strict missing-file detection
const allFilesToRun = [];
const missingFiles = [];
let totalExpectedSuites = 0;
let totalStaticCases = 0;
let totalStaticAsserts = 0;
let totalStaticLines = 0;

for (const tier of testTiers) {
  for (const file of tier.files) {
    totalExpectedSuites++;
    const fullPath = path.join(tier.dir, file);
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, 'utf-8');
      const caseCount = (content.match(/\bit\s*\(/g) || []).length;
      const assertCount = (content.match(/\bassert\.[a-zA-Z]+/g) || []).length;
      const lineCount = content.split('\n').length;
      totalStaticCases += caseCount;
      totalStaticAsserts += assertCount;
      totalStaticLines += lineCount;
      allFilesToRun.push({ tier: tier.tier, file, fullPath, caseCount, assertCount, lineCount });
    } else {
      console.error(`${c.red}[ERROR] Required test suite file missing: ${fullPath}${c.reset}`);
      missingFiles.push({ tier: tier.tier, file, fullPath });
    }
  }
}

console.log(`${c.bold}Discovered ${allFilesToRun.length}/${totalExpectedSuites} test suites across 4 Tiers (${totalStaticCases} test cases, ${totalStaticAsserts} assertions, ${totalStaticLines} lines).${c.reset}\n`);

if (missingFiles.length > 0) {
  console.error(`${c.red}${c.bold}❌ Fatal: ${missingFiles.length} required test suite file(s) are missing from disk!${c.reset}`);
}

async function main() {
  const overallStart = Date.now();
  const byFullPath = new Map(allFilesToRun.map((item) => [path.resolve(item.fullPath), item]));
  const failureNotes = new Map();
  let currentTier = '';
  let totalPass = 0;
  let totalFail = missingFiles.length;
  let executedCount = 0;

  if (allFilesToRun.length > 0) {
    await new Promise((resolve, reject) => {
      const stream = run({
        files: allFilesToRun.map((item) => path.resolve(item.fullPath)),
        isolation: 'none',
        concurrency: 1
      });

      stream.on('test:start', (event) => {
        if (event.nesting !== 0 || !event.file) return;
        const item = byFullPath.get(path.resolve(event.file));
        if (!item) return;
        if (item.tier !== currentTier) {
          currentTier = item.tier;
          console.log(`\n${c.bold}${c.cyan}▶ ${currentTier}${c.reset}`);
        }
        process.stdout.write(`  • Running ${item.file} (${item.caseCount} tests, ${item.assertCount} asserts) ... `);
      });

      stream.on('test:fail', (event) => {
        if (!event.file) return;
        const key = path.resolve(event.file);
        if (event.nesting > 0) {
          const err = event.details?.error;
          const detail = err?.cause?.message || err?.message || String(err || 'Test failed');
          const list = failureNotes.get(key) || [];
          list.push(`${event.name}: ${detail}`);
          failureNotes.set(key, list);
          return;
        }
        const durationMs = Math.round(event.details?.duration_ms || 0);
        console.log(`${c.red}✘ FAIL${c.reset} ${c.gray}(${durationMs}ms)${c.reset}`);
        totalFail++;
        executedCount++;
        const notes = failureNotes.get(key) || [];
        if (notes.length > 0) {
          console.error(`${c.red}${notes.map((line) => '    ' + line).join('\n')}${c.reset}`);
        } else if (event.details?.error) {
          console.error(`${c.red}    ${event.details.error.message || event.details.error}${c.reset}`);
        }
      });

      stream.on('test:pass', (event) => {
        if (event.nesting !== 0 || !event.file) return;
        const durationMs = Math.round(event.details?.duration_ms || 0);
        console.log(`${c.green}✔ PASS${c.reset} ${c.gray}(${durationMs}ms)${c.reset}`);
        totalPass++;
        executedCount++;
      });

      stream.on('error', reject);
      stream.on('end', resolve);
      // Drain stream so test:pass / test:fail / end events always fire
      stream.resume();
    });
  }

  const overallDuration = ((Date.now() - overallStart) / 1000).toFixed(2);

  console.log(`\n${c.bold}==============================================================${c.reset}`);
  console.log(`${c.bold}                      TEST SUMMARY                            ${c.reset}`);
  console.log(`${c.bold}==============================================================${c.reset}`);
  console.log(`  Expected Suites : ${totalExpectedSuites}`);
  console.log(`  Executed Suites : ${executedCount}`);
  console.log(`  Passed Suites   : ${c.green}${totalPass}${c.reset}`);
  console.log(`  Failed Suites   : ${totalFail > 0 ? c.red : c.green}${totalFail}${c.reset}`);
  if (missingFiles.length > 0) {
    console.log(`  Missing Suites  : ${c.red}${missingFiles.length}${c.reset}`);
  }
  console.log(`  Total Cases     : ${totalStaticCases}`);
  console.log(`  Total Asserts   : ${totalStaticAsserts}`);
  console.log(`  Total Lines     : ${totalStaticLines}`);
  console.log(`  Duration        : ${overallDuration}s`);
  console.log(`${c.bold}==============================================================${c.reset}\n`);

  if (totalFail > 0 || missingFiles.length > 0 || executedCount !== allFilesToRun.length) {
    console.log(`${c.red}${c.bold}❌ Test suite finished with ${totalFail} failing or missing suite(s).${c.reset}\n`);
    process.exit(1);
  } else {
    console.log(`${c.green}${c.bold}✅ ALL E2E TEST SUITES PASSED CLEANLY!${c.reset}\n`);
    process.exit(0);
  }
}

main().catch((err) => {
  console.error(`Fatal runner error: ${err.message}`);
  process.exit(1);
});
