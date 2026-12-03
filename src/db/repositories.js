import { db, generateNextId } from './database.js';

// ---- Audit Logs (Append-Only: NO update or delete functions exposed) ----
export async function appendAuditLog({
  investigationId = null,
  evidenceId = null,
  action,
  actor = 'CyberTriage AI',
  result = 'SUCCESS',
  details = '',
  timestamp = new Date().toISOString(),
}) {
  const eventId = await generateNextId(db.auditLogs, 'eventId', 'AUD');
  const entry = {
    eventId,
    investigationId,
    evidenceId,
    action,
    actor,
    result,
    details,
    timestamp,
  };
  await db.auditLogs.add(entry);
  return entry;
}

export async function listAuditLogs(investigationId = null) {
  if (investigationId) {
    const rows = await db.auditLogs.where('investigationId').equals(investigationId).toArray();
    return rows.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }
  const rows = await db.auditLogs.toArray();
  return rows.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}

// ---- Investigations ----
export async function createInvestigationRecord({
  title,
  caseId,
  investigatorName,
  description = '',
  status = 'Open',
  isDemo = false,
  aiSummary = null,
}) {
  const now = new Date().toISOString();
  const investigationId = await generateNextId(db.investigations, 'investigationId', 'INV');
  const record = {
    investigationId,
    caseId,
    title,
    investigatorName,
    description,
    status,
    isDemo,
    aiSummary,
    createdAt: now,
    updatedAt: now,
  };
  await db.investigations.add(record);
  return record;
}

export async function listInvestigations() {
  const rows = await db.investigations.toArray();
  return rows.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export async function getInvestigationById(investigationId) {
  return db.investigations.where('investigationId').equals(investigationId).first();
}

export async function updateInvestigationRecord(investigationId, updates) {
  const existing = await getInvestigationById(investigationId);
  if (!existing) throw new Error(`Investigation ${investigationId} not found.`);
  const next = {
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  await db.investigations.update(existing.id, next);
  return { ...existing, ...next };
}

// ---- Evidence ----
export async function createEvidenceRecord(payload) {
  const evidenceId = await generateNextId(db.evidence, 'evidenceId', 'EV');
  const record = {
    ...payload,
    evidenceId,
  };
  await db.evidence.add(record);
  return record;
}

export async function listEvidence(investigationId = null) {
  if (investigationId) {
    const rows = await db.evidence.where('investigationId').equals(investigationId).toArray();
    return rows.sort((a, b) => new Date(b.ingestedAt) - new Date(a.ingestedAt));
  }
  const rows = await db.evidence.toArray();
  return rows.sort((a, b) => new Date(b.ingestedAt) - new Date(a.ingestedAt));
}

export async function getEvidenceById(evidenceId) {
  return db.evidence.where('evidenceId').equals(evidenceId).first();
}

export async function updateEvidenceMetadataOnly(evidenceId, { lastVerifiedAt, lastVerificationResult, investigationId }) {
  // Never touches rawBytes or sha256!
  const existing = await getEvidenceById(evidenceId);
  if (!existing) throw new Error(`Evidence ${evidenceId} not found.`);
  const patch = {};
  if (lastVerifiedAt !== undefined) patch.lastVerifiedAt = lastVerifiedAt;
  if (lastVerificationResult !== undefined) patch.lastVerificationResult = lastVerificationResult;
  if (investigationId !== undefined) patch.investigationId = investigationId;
  await db.evidence.update(existing.id, patch);
  return { ...existing, ...patch };
}

// ---- Analysis Runs ----
export async function createAnalysisRunRecord(payload) {
  const analysisRunId = await generateNextId(db.analysisRuns, 'analysisRunId', 'RUN');
  const record = { ...payload, analysisRunId };
  await db.analysisRuns.add(record);
  return record;
}

export async function listAnalysisRuns(investigationId = null, evidenceId = null) {
  let rows = await db.analysisRuns.toArray();
  if (investigationId) rows = rows.filter((r) => r.investigationId === investigationId);
  if (evidenceId) rows = rows.filter((r) => r.evidenceId === evidenceId);
  return rows.sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
}

// ---- Artifacts ----
export async function replaceArtifactsForEvidence(evidenceId, artifacts) {
  // Derived data only — never modifies original evidence bytes
  const existing = await db.artifacts.where('evidenceId').equals(evidenceId).toArray();
  if (existing.length > 0) {
    await db.artifacts.bulkDelete(existing.map((r) => r.id));
  }
  let baseNum = 0;
  const all = await db.artifacts.toArray();
  for (const row of all) {
    const m = String(row.artifactId || '').match(/^ART-(\d+)$/);
    if (m) baseNum = Math.max(baseNum, parseInt(m[1], 10));
  }
  const records = artifacts.map((art, idx) => ({
    ...art,
    artifactId: `ART-${String(baseNum + idx + 1).padStart(4, '0')}`,
  }));
  if (records.length > 0) {
    await db.artifacts.bulkAdd(records);
  }
  return records;
}

export async function listArtifacts({ investigationId = null, evidenceId = null } = {}) {
  let rows = await db.artifacts.toArray();
  if (investigationId) rows = rows.filter((r) => r.investigationId === investigationId);
  if (evidenceId) rows = rows.filter((r) => r.evidenceId === evidenceId);
  return rows;
}

// ---- IOC Matches ----
export async function replaceIocMatchesForEvidence(evidenceId, matches) {
  const existing = await db.iocMatches.where('evidenceId').equals(evidenceId).toArray();
  if (existing.length > 0) {
    await db.iocMatches.bulkDelete(existing.map((r) => r.id));
  }
  let baseNum = 0;
  const all = await db.iocMatches.toArray();
  for (const row of all) {
    const m = String(row.matchId || '').match(/^IOCM-(\d+)$/);
    if (m) baseNum = Math.max(baseNum, parseInt(m[1], 10));
  }
  const records = matches.map((m, idx) => ({
    ...m,
    matchId: `IOCM-${String(baseNum + idx + 1).padStart(4, '0')}`,
  }));
  if (records.length > 0) {
    await db.iocMatches.bulkAdd(records);
  }
  return records;
}

export async function listIocMatches({ investigationId = null, evidenceId = null } = {}) {
  let rows = await db.iocMatches.toArray();
  if (investigationId) rows = rows.filter((r) => r.investigationId === investigationId);
  if (evidenceId) rows = rows.filter((r) => r.evidenceId === evidenceId);
  return rows.sort((a, b) => new Date(b.detectedAt) - new Date(a.detectedAt));
}

// ---- Findings ----
export async function replaceFindingsForEvidence(evidenceId, findings) {
  const existing = await db.findings.where('evidenceId').equals(evidenceId).toArray();
  if (existing.length > 0) {
    await db.findings.bulkDelete(existing.map((r) => r.id));
  }
  let baseNum = 0;
  const all = await db.findings.toArray();
  for (const row of all) {
    const m = String(row.findingId || '').match(/^FND-(\d+)$/);
    if (m) baseNum = Math.max(baseNum, parseInt(m[1], 10));
  }
  const records = findings.map((f, idx) => ({
    ...f,
    findingId: `FND-${String(baseNum + idx + 1).padStart(4, '0')}`,
  }));
  if (records.length > 0) {
    await db.findings.bulkAdd(records);
  }
  return records;
}

export async function listFindings({ investigationId = null, evidenceId = null } = {}) {
  let rows = await db.findings.toArray();
  if (investigationId) rows = rows.filter((r) => r.investigationId === investigationId);
  if (evidenceId) rows = rows.filter((r) => r.evidenceId === evidenceId);
  return rows.sort((a, b) => b.score - a.score);
}

export async function getFindingById(findingId) {
  return db.findings.where('findingId').equals(findingId).first();
}

export async function updateFindingRecord(findingId, updates) {
  const existing = await getFindingById(findingId);
  if (!existing) throw new Error(`Finding ${findingId} not found.`);
  const next = {
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  await db.findings.update(existing.id, next);
  return { ...existing, ...next };
}

// ---- Timeline Events ----
export async function addTimelineEvents(events) {
  if (!events || events.length === 0) return [];
  let baseNum = 0;
  const all = await db.timelineEvents.toArray();
  for (const row of all) {
    const m = String(row.timelineId || '').match(/^TL-(\d+)$/);
    if (m) baseNum = Math.max(baseNum, parseInt(m[1], 10));
  }
  const records = events.map((ev, idx) => ({
    ...ev,
    timelineId: `TL-${String(baseNum + idx + 1).padStart(4, '0')}`,
  }));
  await db.timelineEvents.bulkAdd(records);
  return records;
}

export async function replaceEvidenceOriginalTimelineEvents(evidenceId, events) {
  const existing = await db.timelineEvents
    .where('evidenceId')
    .equals(evidenceId)
    .filter((e) => e.timestampSource === 'ORIGINAL_EVIDENCE')
    .toArray();
  if (existing.length > 0) {
    await db.timelineEvents.bulkDelete(existing.map((r) => r.id));
  }
  return addTimelineEvents(events);
}

export async function listTimelineEvents(investigationId = null) {
  let rows = await db.timelineEvents.toArray();
  if (investigationId) rows = rows.filter((r) => r.investigationId === investigationId);
  return rows.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
}

// ---- Reports ----
export async function createReportRecord(payload) {
  const reportId = await generateNextId(db.reports, 'reportId', 'RPT');
  const record = { ...payload, reportId };
  await db.reports.add(record);
  return record;
}

export async function listReports(investigationId = null) {
  let rows = await db.reports.toArray();
  if (investigationId) rows = rows.filter((r) => r.investigationId === investigationId);
  return rows.sort((a, b) => new Date(b.generatedAt) - new Date(a.generatedAt));
}

/**
 * Deletes an investigation and its derived/associated records (evidence, analysisRuns,
 * artifacts, iocMatches, findings, timelineEvents, reports).
 * Leaves auditLogs untouched to preserve append-only audit integrity.
 */
export async function deleteInvestigationCascade(investigationId) {
  await db.transaction(
    'rw',
    [
      db.investigations,
      db.evidence,
      db.analysisRuns,
      db.artifacts,
      db.iocMatches,
      db.findings,
      db.timelineEvents,
      db.reports,
    ],
    async () => {
      const [invs, evs, runs, arts, matches, fnds, tls, rpts] = await Promise.all([
        db.investigations.where('investigationId').equals(investigationId).toArray(),
        db.evidence.where('investigationId').equals(investigationId).toArray(),
        db.analysisRuns.where('investigationId').equals(investigationId).toArray(),
        db.artifacts.where('investigationId').equals(investigationId).toArray(),
        db.iocMatches.where('investigationId').equals(investigationId).toArray(),
        db.findings.where('investigationId').equals(investigationId).toArray(),
        db.timelineEvents.where('investigationId').equals(investigationId).toArray(),
        db.reports.where('investigationId').equals(investigationId).toArray(),
      ]);

      await Promise.all([
        invs.length ? db.investigations.bulkDelete(invs.map((r) => r.id)) : Promise.resolve(),
        evs.length ? db.evidence.bulkDelete(evs.map((r) => r.id)) : Promise.resolve(),
        runs.length ? db.analysisRuns.bulkDelete(runs.map((r) => r.id)) : Promise.resolve(),
        arts.length ? db.artifacts.bulkDelete(arts.map((r) => r.id)) : Promise.resolve(),
        matches.length ? db.iocMatches.bulkDelete(matches.map((r) => r.id)) : Promise.resolve(),
        fnds.length ? db.findings.bulkDelete(fnds.map((r) => r.id)) : Promise.resolve(),
        tls.length ? db.timelineEvents.bulkDelete(tls.map((r) => r.id)) : Promise.resolve(),
        rpts.length ? db.reports.bulkDelete(rpts.map((r) => r.id)) : Promise.resolve(),
      ]);
    }
  );
}
