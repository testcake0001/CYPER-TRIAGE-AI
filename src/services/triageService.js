import iocList from '../data/iocs.json';
import { runEvidenceAnalysis } from '../engine/analyzer.js';
import {
  addTimelineEvents,
  appendAuditLog,
  createAnalysisRunRecord,
  createEvidenceRecord,
  createInvestigationRecord,
  deleteInvestigationCascade,
  getEvidenceById,
  getFindingById,
  getInvestigationById,
  listAnalysisRuns,
  listArtifacts,
  listAuditLogs,
  listEvidence,
  listFindings,
  listInvestigations,
  listIocMatches,
  listReports,
  listTimelineEvents,
  replaceArtifactsForEvidence,
  replaceEvidenceOriginalTimelineEvents,
  replaceFindingsForEvidence,
  replaceIocMatchesForEvidence,
  updateEvidenceMetadataOnly,
  updateFindingRecord,
  updateInvestigationRecord,
} from '../db/repositories.js';
import { resetAllDatabaseData } from '../db/database.js';
import { computeSha256Hex, decodeUtf8Strict, validateEvidenceFile } from './cryptoService.js';

export const SAMPLE_FILES = [
  {
    filename: 'system_events.csv',
    url: '/samples/system_events.csv',
    description: 'Synthetic workstation & server CSV telemetry with credential dump & beacon labels',
  },
  {
    filename: 'app_events.json',
    url: '/samples/app_events.json',
    description: 'Synthetic JSON gateway events with mixed timestamps and an incomplete telemetry row',
  },
  {
    filename: 'auth_log.txt',
    url: '/samples/auth_log.txt',
    description: 'Synthetic directory auth log whose SHA-256 matches test IOC-TEST-001',
  },
];

export function getSyntheticIocCatalog() {
  return iocList;
}

// ---- Investigations ----
export async function createInvestigation({ title, caseId, investigatorName, description, isDemo = false }) {
  if (!title?.trim() || !caseId?.trim() || !investigatorName?.trim()) {
    throw new Error('Title, Case ID, and Investigator Name are required.');
  }
  const inv = await createInvestigationRecord({
    title: title.trim(),
    caseId: caseId.trim(),
    investigatorName: investigatorName.trim(),
    description: (description || '').trim(),
    status: 'Open',
    isDemo,
  });

  await appendAuditLog({
    investigationId: inv.investigationId,
    action: 'INVESTIGATION_CREATED',
    actor: inv.investigatorName,
    result: 'SUCCESS',
    details: `Created investigation ${inv.investigationId} (${inv.caseId}): ${inv.title}`,
  });

  await addTimelineEvents([
    {
      investigationId: inv.investigationId,
      evidenceId: null,
      timestamp: inv.createdAt,
      timestampSource: 'SYSTEM_PROCESSING',
      eventType: 'INVESTIGATION_CREATED',
      title: `Investigation Created: ${inv.caseId}`,
      description: `${inv.title} (Lead: ${inv.investigatorName})`,
      isDemo,
    },
  ]);

  return inv;
}

export async function updateInvestigationStatus(investigationId, status, actor = 'Investigator') {
  const updated = await updateInvestigationRecord(investigationId, { status });
  await appendAuditLog({
    investigationId,
    action: 'INVESTIGATION_STATUS_CHANGED',
    actor,
    result: 'SUCCESS',
    details: `Investigation status changed to "${status}".`,
  });
  return updated;
}

export async function saveInvestigationAiSummary(investigationId, aiSummary) {
  return updateInvestigationRecord(investigationId, { aiSummary });
}

// ---- Evidence Ingestion & Integrity ----
export async function ingestEvidenceFile({
  investigationId,
  file,
  arrayBuffer: providedBuffer = null,
  filename: providedName = null,
  actor = 'Investigator',
  isDemo = false,
  onProgress = null,
}) {
  if (!investigationId) {
    throw new Error('Select a target investigation before uploading evidence.');
  }
  const investigation = await getInvestigationById(investigationId);
  if (!investigation) {
    throw new Error(`Investigation ${investigationId} does not exist.`);
  }

  const filename = providedName || file?.name;
  if (!filename) throw new Error('Evidence filename is missing.');

  if (onProgress) onProgress(15, 'Reading raw evidence bytes...');
  const arrayBuffer = providedBuffer || (await file.arrayBuffer());

  if (onProgress) onProgress(45, 'Validating extension, UTF-8 encoding, and structure...');
  const { ext } = await validateEvidenceFile(filename, arrayBuffer);

  if (onProgress) onProgress(75, 'Computing cryptographic SHA-256 fingerprint...');
  const sha256 = await computeSha256Hex(arrayBuffer);
  const ingestedAt = new Date().toISOString();

  // Store untouched bytes as Uint8Array/ArrayBuffer; never mutate them.
  const immutableCopy = arrayBuffer.slice(0);

  if (onProgress) onProgress(90, 'Persisting evidence into IndexedDB vault...');
  const ev = await createEvidenceRecord({
    investigationId,
    filename,
    extension: ext,
    sizeBytes: immutableCopy.byteLength,
    sha256,
    rawBytes: immutableCopy,
    ingestedAt,
    lastVerifiedAt: ingestedAt,
    lastVerificationResult: 'PASS',
    isDemo: Boolean(isDemo || investigation.isDemo),
  });

  await appendAuditLog({
    investigationId,
    evidenceId: ev.evidenceId,
    action: 'EVIDENCE_INGESTED',
    actor,
    result: 'SUCCESS',
    details: `Ingested ${filename} (${immutableCopy.byteLength} bytes, .${ext}) SHA-256=${sha256}`,
    timestamp: ingestedAt,
  });

  await addTimelineEvents([
    {
      investigationId,
      evidenceId: ev.evidenceId,
      timestamp: ingestedAt,
      timestampSource: 'SYSTEM_PROCESSING',
      eventType: 'EVIDENCE_INGESTED',
      title: `Evidence Ingested: ${filename} (${ev.evidenceId})`,
      description: `SHA-256 computed: ${sha256.slice(0, 16)}... (${immutableCopy.byteLength} bytes)`,
      isDemo: ev.isDemo,
    },
  ]);

  if (onProgress) onProgress(100, 'Evidence stored safely.');
  return ev;
}

export async function verifyEvidenceIntegrity(evidenceId, actor = 'Investigator') {
  const ev = await getEvidenceById(evidenceId);
  if (!ev) throw new Error(`Evidence ${evidenceId} not found.`);

  const recomputed = await computeSha256Hex(ev.rawBytes);
  const passed = recomputed === ev.sha256;
  const verifiedAt = new Date().toISOString();
  const resultLabel = passed ? 'PASS' : 'FAIL';

  await updateEvidenceMetadataOnly(evidenceId, {
    lastVerifiedAt: verifiedAt,
    lastVerificationResult: resultLabel,
  });

  await appendAuditLog({
    investigationId: ev.investigationId,
    evidenceId: ev.evidenceId,
    action: 'INTEGRITY_VERIFIED',
    actor,
    result: resultLabel,
    details: passed
      ? `SHA-256 match confirmed (${recomputed}).`
      : `SHA-256 mismatch! Stored=${ev.sha256}, Recomputed=${recomputed}`,
    timestamp: verifiedAt,
  });

  return {
    evidenceId,
    filename: ev.filename,
    storedSha256: ev.sha256,
    recomputedSha256: recomputed,
    passed,
    verifiedAt,
  };
}

export async function reassignEvidenceInvestigation(evidenceId, newInvestigationId, actor = 'Investigator') {
  const ev = await getEvidenceById(evidenceId);
  if (!ev) throw new Error(`Evidence ${evidenceId} not found.`);
  const target = await getInvestigationById(newInvestigationId);
  if (!target) throw new Error(`Investigation ${newInvestigationId} not found.`);

  const updated = await updateEvidenceMetadataOnly(evidenceId, { investigationId: newInvestigationId });
  await appendAuditLog({
    investigationId: newInvestigationId,
    evidenceId,
    action: 'EVIDENCE_ASSOCIATED',
    actor,
    result: 'SUCCESS',
    details: `Associated ${ev.filename} (${evidenceId}) with ${newInvestigationId}.`,
  });
  return updated;
}

// ---- Analysis Execution ----
export async function analyzeEvidenceById(evidenceId, actor = 'CyberTriage AI') {
  const ev = await getEvidenceById(evidenceId);
  if (!ev) throw new Error(`Evidence ${evidenceId} not found.`);

  const startedAt = new Date().toISOString();
  // Read-only UTF-8 decode from stored untouched bytes
  const text = decodeUtf8Strict(ev.rawBytes);

  const analysis = runEvidenceAnalysis({
    evidenceId: ev.evidenceId,
    filename: ev.filename,
    extension: ev.extension,
    sizeBytes: ev.sizeBytes,
    sha256: ev.sha256,
    text,
    iocs: iocList,
    timestamp: startedAt,
  });

  const completedAt = new Date().toISOString();

  const runRecord = await createAnalysisRunRecord({
    investigationId: ev.investigationId,
    evidenceId: ev.evidenceId,
    status: 'COMPLETED',
    recordCount: analysis.recordCount,
    artifactCount: analysis.artifacts.length,
    iocMatchCount: analysis.iocMatches.length,
    findingCount: analysis.findings.length,
    warnings: analysis.warnings,
    startedAt,
    completedAt,
  });

  const artifactsWithMeta = analysis.artifacts.map((a) => ({
    ...a,
    investigationId: ev.investigationId,
    analysisRunId: runRecord.analysisRunId,
    isDemo: ev.isDemo,
  }));
  const savedArtifacts = await replaceArtifactsForEvidence(ev.evidenceId, artifactsWithMeta);

  const matchesWithMeta = analysis.iocMatches.map((m) => ({
    ...m,
    investigationId: ev.investigationId,
    analysisRunId: runRecord.analysisRunId,
    isDemo: ev.isDemo,
  }));
  const savedMatches = await replaceIocMatchesForEvidence(ev.evidenceId, matchesWithMeta);

  const findingsWithMeta = analysis.findings.map((f) => ({
    ...f,
    investigationId: ev.investigationId,
    analysisRunId: runRecord.analysisRunId,
    isDemo: ev.isDemo,
  }));
  const savedFindings = await replaceFindingsForEvidence(ev.evidenceId, findingsWithMeta);

  // Build ORIGINAL_EVIDENCE timeline entries for parsed timestamps from file content
  const originalTimelineEvents = savedArtifacts
    .filter((a) => a.type !== 'file_metadata' && a.parsedTimestamp)
    .map((a) => ({
      investigationId: ev.investigationId,
      evidenceId: ev.evidenceId,
      timestamp: a.parsedTimestamp,
      timestampSource: 'ORIGINAL_EVIDENCE',
      eventType: a.eventLabel || 'EVIDENCE_EVENT',
      title: `${a.eventLabel} (${ev.filename} ${a.sourceRef})`,
      description: a.rawExcerpt,
      isDemo: ev.isDemo,
    }));

  await replaceEvidenceOriginalTimelineEvents(ev.evidenceId, originalTimelineEvents);

  // Build SYSTEM_PROCESSING timeline events for extraction, IOC detection, and findings
  const systemEvents = [
    {
      investigationId: ev.investigationId,
      evidenceId: ev.evidenceId,
      timestamp: completedAt,
      timestampSource: 'SYSTEM_PROCESSING',
      eventType: 'ARTIFACTS_EXTRACTED',
      title: `Artifacts Extracted: ${savedArtifacts.length} items from ${ev.filename}`,
      description: `Analysis run ${runRecord.analysisRunId} parsed ${analysis.recordCount} records (${analysis.warnings.length} warnings).`,
      isDemo: ev.isDemo,
    },
  ];

  if (savedMatches.length > 0) {
    systemEvents.push({
      investigationId: ev.investigationId,
      evidenceId: ev.evidenceId,
      timestamp: completedAt,
      timestampSource: 'SYSTEM_PROCESSING',
      eventType: 'IOC_DETECTED',
      title: `Test IOC Matches Detected: ${savedMatches.length} in ${ev.filename}`,
      description: savedMatches.map((m) => `${m.indicatorValue} (${m.indicatorType})`).slice(0, 4).join(', '),
      isDemo: ev.isDemo,
    });
  }

  if (savedFindings.length > 0) {
    systemEvents.push({
      investigationId: ev.investigationId,
      evidenceId: ev.evidenceId,
      timestamp: completedAt,
      timestampSource: 'SYSTEM_PROCESSING',
      eventType: 'FINDINGS_GENERATED',
      title: `Findings Scored: ${savedFindings.length} finding(s) from ${ev.filename}`,
      description: `Top score: ${savedFindings[0].score}/100 (${savedFindings[0].priority})`,
      isDemo: ev.isDemo,
    });
  }

  await addTimelineEvents(systemEvents);

  await appendAuditLog({
    investigationId: ev.investigationId,
    evidenceId: ev.evidenceId,
    action: 'EVIDENCE_ANALYZED',
    actor,
    result: 'SUCCESS',
    details: `${runRecord.analysisRunId}: ${savedArtifacts.length} artifacts, ${savedMatches.length} IOC matches, ${savedFindings.length} findings, ${analysis.warnings.length} warnings.`,
    timestamp: completedAt,
  });

  // Automatically move investigation from Open -> In Analysis if still Open
  const inv = await getInvestigationById(ev.investigationId);
  if (inv && inv.status === 'Open') {
    await updateInvestigationRecord(ev.investigationId, { status: 'In Analysis' });
  }

  return {
    run: runRecord,
    artifacts: savedArtifacts,
    iocMatches: savedMatches,
    findings: savedFindings,
    warnings: analysis.warnings,
  };
}

// ---- Findings Management ----
export async function updateFindingReview({
  findingId,
  status,
  notes,
  aiExplanation,
  actor = 'Investigator',
}) {
  const existing = await getFindingById(findingId);
  if (!existing) throw new Error(`Finding ${findingId} not found.`);

  const patch = {};
  if (status !== undefined) patch.status = status;
  if (notes !== undefined) patch.notes = notes;
  if (aiExplanation !== undefined) patch.aiExplanation = aiExplanation;

  const updated = await updateFindingRecord(findingId, patch);

  if (status !== undefined && status !== existing.status) {
    const now = new Date().toISOString();
    await appendAuditLog({
      investigationId: existing.investigationId,
      evidenceId: existing.evidenceId,
      action: 'FINDING_STATUS_UPDATED',
      actor,
      result: 'SUCCESS',
      details: `${findingId} status changed from "${existing.status}" to "${status}".`,
      timestamp: now,
    });

    await addTimelineEvents([
      {
        investigationId: existing.investigationId,
        evidenceId: existing.evidenceId,
        timestamp: now,
        timestampSource: 'SYSTEM_PROCESSING',
        eventType: 'FINDING_REVIEWED',
        title: `Finding ${findingId} marked "${status}"`,
        description: `${existing.title} (Score ${existing.score}) reviewed by ${actor}.`,
        isDemo: existing.isDemo,
      },
    ]);
  } else if (notes !== undefined && notes !== existing.notes) {
    await appendAuditLog({
      investigationId: existing.investigationId,
      evidenceId: existing.evidenceId,
      action: 'FINDING_NOTES_UPDATED',
      actor,
      result: 'SUCCESS',
      details: `Updated investigator notes on ${findingId}.`,
    });
  }

  return updated;
}

// ---- Demo Investigation Loader ----
export async function ensureDemoInvestigation() {
  const all = await listInvestigations();
  const existing = all.find((i) => i.caseId === 'CASE-2026-001');
  if (existing) return { investigation: existing, created: false };

  const inv = await createInvestigation({
    title: 'Synthetic Endpoint & Auth Triage (CASE-2026-001)',
    caseId: 'CASE-2026-001',
    investigatorName: 'A. Mercer (Demo Analyst)',
    description:
      'SYNTHETIC DEMO investigation containing sanitized CSV, JSON, and TXT log evidence with RFC documentation IPs, example domains, synthetic event labels, and a matching test SHA-256 hash.',
    isDemo: true,
  });

  return { investigation: inv, created: true };
}

export async function fetchAndIngestSampleFile({ investigationId, sampleFilename, analyzeImmediately = false }) {
  const sample = SAMPLE_FILES.find((s) => s.filename === sampleFilename);
  if (!sample) throw new Error(`Unknown sample file: ${sampleFilename}`);

  const resp = await fetch(sample.url);
  if (!resp.ok) {
    throw new Error(`Failed to fetch sample ${sample.filename} (${resp.status}).`);
  }
  const buffer = await resp.arrayBuffer();
  const ev = await ingestEvidenceFile({
    investigationId,
    arrayBuffer: buffer,
    filename: sample.filename,
    actor: 'Demo Loader',
    isDemo: true,
  });

  if (analyzeImmediately) {
    await analyzeEvidenceById(ev.evidenceId, 'CyberTriage AI');
  }
  return ev;
}

export async function loadFullDemoWorkflow() {
  const { investigation } = await ensureDemoInvestigation();
  const existingEv = await listEvidence(investigation.investigationId);
  const existingNames = new Set(existingEv.map((e) => e.filename));

  const uploaded = [];
  for (const sample of SAMPLE_FILES) {
    if (!existingNames.has(sample.filename)) {
      const ev = await fetchAndIngestSampleFile({
        investigationId: investigation.investigationId,
        sampleFilename: sample.filename,
        analyzeImmediately: true,
      });
      uploaded.push(ev);
    }
  }

  return { investigation, uploadedCount: uploaded.length };
}

export async function removeDemoInvestigations(actor = 'Investigator') {
  const all = await listInvestigations();
  const demoInvs = all.filter((i) => i.isDemo || i.caseId === 'CASE-2026-001');

  for (const inv of demoInvs) {
    await deleteInvestigationCascade(inv.investigationId);
    await appendAuditLog({
      investigationId: inv.investigationId,
      action: 'DEMO_INVESTIGATION_REMOVED',
      actor,
      result: 'SUCCESS',
      details: `Removed synthetic demo investigation ${inv.investigationId} (${inv.caseId}) and its derived records.`,
    });
  }

  return { removedCount: demoInvs.length };
}

export async function resetAllLocalData() {
  await resetAllDatabaseData();
}

// ---- Dashboard / Query Helpers ----
export async function getOverviewStats() {
  const [investigations, evidence, artifacts, iocMatches, findings, auditLogs, analysisRuns] =
    await Promise.all([
      listInvestigations(),
      listEvidence(),
      listArtifacts(),
      listIocMatches(),
      listFindings(),
      listAuditLogs(),
      listAnalysisRuns(),
    ]);

  return {
    investigations,
    evidence,
    artifacts,
    iocMatches,
    findings,
    auditLogs,
    analysisRuns,
    stats: {
      totalInvestigations: investigations.length,
      evidenceFiles: evidence.length,
      totalArtifacts: artifacts.length,
      iocMatches: iocMatches.length,
      criticalFindings: findings.filter((f) => f.priority === 'CRITICAL').length,
      pendingReviews: findings.filter((f) => f.status === 'Pending Review').length,
    },
  };
}

export {
  listInvestigations,
  getInvestigationById,
  listEvidence,
  listAnalysisRuns,
  listArtifacts,
  listIocMatches,
  listFindings,
  listTimelineEvents,
  listReports,
  listAuditLogs,
};
