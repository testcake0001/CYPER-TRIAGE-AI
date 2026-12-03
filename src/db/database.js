import Dexie from 'dexie';

export const db = new Dexie('CyberTriageDB');

db.version(1).stores({
  investigations: '++id, &investigationId, caseId, status, isDemo, createdAt, updatedAt',
  evidence: '++id, &evidenceId, investigationId, sha256, extension, isDemo, ingestedAt',
  analysisRuns: '++id, &analysisRunId, investigationId, evidenceId, status, startedAt, completedAt',
  artifacts: '++id, &artifactId, investigationId, evidenceId, analysisRunId, type, eventLabel, parsedTimestamp',
  iocMatches: '++id, &matchId, investigationId, evidenceId, analysisRunId, iocId, indicatorType, validationStatus, detectedAt',
  findings: '++id, &findingId, investigationId, evidenceId, analysisRunId, category, priority, score, status, createdAt, updatedAt',
  timelineEvents: '++id, &timelineId, investigationId, evidenceId, timestamp, timestampSource, eventType',
  reports: '++id, &reportId, investigationId, generatedAt',
  auditLogs: '++id, &eventId, investigationId, evidenceId, action, actor, result, timestamp',
});

export async function generateNextId(table, field, prefix) {
  const rows = await table.toArray();
  let maxNum = 0;
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  for (const row of rows) {
    const val = row[field];
    if (typeof val === 'string') {
      const m = val.match(re);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
  }
  const next = String(maxNum + 1).padStart(4, '0');
  return `${prefix}-${next}`;
}

export async function resetAllDatabaseData() {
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
      db.auditLogs,
    ],
    async () => {
      await Promise.all([
        db.investigations.clear(),
        db.evidence.clear(),
        db.analysisRuns.clear(),
        db.artifacts.clear(),
        db.iocMatches.clear(),
        db.findings.clear(),
        db.timelineEvents.clear(),
        db.reports.clear(),
        db.auditLogs.clear(),
      ]);
    }
  );
}
