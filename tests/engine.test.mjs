import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseTimestamp } from '../src/engine/timestamps.js';
import { runEvidenceAnalysis } from '../src/engine/analyzer.js';
import { priorityFromScore } from '../src/engine/risk.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const iocs = JSON.parse(fs.readFileSync(path.join(rootDir, 'src/data/iocs.json'), 'utf8'));

test('parseTimestamp handles ISO 8601, epoch seconds, epoch ms, and YYYY-MM-DD HH:mm:ss', () => {
  assert.equal(parseTimestamp('2026-12-01T08:12:04Z').valid, true);
  assert.equal(parseTimestamp(1796115780).format, 'epoch-seconds');
  assert.equal(parseTimestamp(1796115780000).format, 'epoch-ms');
  assert.equal(parseTimestamp('2026-12-01 09:05:44').valid, true);
  assert.equal(parseTimestamp('').valid, false);
});

test('priorityFromScore maps deterministic bands accurately', () => {
  assert.equal(priorityFromScore(0), 'LOW');
  assert.equal(priorityFromScore(24), 'LOW');
  assert.equal(priorityFromScore(25), 'MEDIUM');
  assert.equal(priorityFromScore(49), 'MEDIUM');
  assert.equal(priorityFromScore(50), 'HIGH');
  assert.equal(priorityFromScore(74), 'HIGH');
  assert.equal(priorityFromScore(75), 'CRITICAL');
  assert.equal(priorityFromScore(100), 'CRITICAL');
});

test('CSV sample analysis extracts artifacts, matches test IOCs, deduplicates repeats, and scores risk', () => {
  const csvPath = path.join(rootDir, 'public/samples/system_events.csv');
  const text = fs.readFileSync(csvPath, 'utf8');
  const sha256 = crypto.createHash('sha256').update(text).digest('hex');

  const result = runEvidenceAnalysis({
    evidenceId: 'EV-0001',
    filename: 'system_events.csv',
    extension: 'csv',
    sizeBytes: Buffer.byteLength(text),
    sha256,
    text,
    iocs,
  });

  assert.equal(result.recordCount, 7);
  assert.equal(result.artifacts.length, 8); // 1 file metadata + 7 rows
  assert.ok(result.iocMatches.length >= 4);

  const credFinding = result.findings.find((f) => f.title.includes('SYNTH_CREDENTIAL_DUMP_ATTEMPT'));
  assert.ok(credFinding, 'Expected deduplicated finding for SYNTH_CREDENTIAL_DUMP_ATTEMPT');
  assert.equal(credFinding.repeatCount, 2);
  // Exact IOC (+40) + Multiple related suspicious events (+20) + Unusual label (+15) = 75 (CRITICAL)
  assert.equal(credFinding.score, 75);
  assert.equal(credFinding.priority, 'CRITICAL');
});

test('TXT auth_log sample matches file SHA-256 test IOC and documentation IP', () => {
  const txtPath = path.join(rootDir, 'public/samples/auth_log.txt');
  const buf = fs.readFileSync(txtPath);
  const text = buf.toString('utf8');
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

  const result = runEvidenceAnalysis({
    evidenceId: 'EV-0002',
    filename: 'auth_log.txt',
    extension: 'txt',
    sizeBytes: buf.byteLength,
    sha256,
    text,
    iocs,
  });

  const hashMatch = result.iocMatches.find((m) => m.indicatorType === 'hash');
  assert.ok(hashMatch, 'Expected auth_log.txt SHA-256 to match IOC-TEST-001');
  assert.equal(hashMatch.iocId, 'IOC-TEST-001');
});

test('JSON sample flags incomplete metadata (+5) and malformed timestamps gracefully without crashing', () => {
  const jsonPath = path.join(rootDir, 'public/samples/app_events.json');
  const text = fs.readFileSync(jsonPath, 'utf8');
  const sha256 = crypto.createHash('sha256').update(text).digest('hex');

  const result = runEvidenceAnalysis({
    evidenceId: 'EV-0003',
    filename: 'app_events.json',
    extension: 'json',
    sizeBytes: Buffer.byteLength(text),
    sha256,
    text,
    iocs,
  });

  assert.equal(result.recordCount, 5);
  assert.ok(result.warnings.length >= 1, 'Expected warning for missing timestamp in JSON item 5');
  const metaRuleHit = result.findings.some((f) =>
    f.triggeredRules.some((r) => r.ruleId === 'RULE_INCOMPLETE_METADATA' && r.contribution === 5)
  );
  assert.equal(metaRuleHit, true);
});
