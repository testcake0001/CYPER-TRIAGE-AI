import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  addTimelineEvents,
  appendAuditLog,
  createReportRecord,
  getInvestigationById,
  listArtifacts,
  listAuditLogs,
  listEvidence,
  listFindings,
  listIocMatches,
  listTimelineEvents,
} from '../db/repositories.js';

function buildReportPdfDocument(snapshot) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 44;

  const ensureSpace = (needed = 80) => {
    if (y + needed > doc.internal.pageSize.getHeight() - 48) {
      doc.addPage();
      y = 44;
    }
  };

  // Header Banner
  doc.setFillColor(10, 18, 36);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(59, 130, 246);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('CYBERTRIAGE AI // DIGITAL FORENSIC TRIAGE REPORT', 40, 28);

  doc.setTextColor(248, 250, 252);
  doc.setFontSize(16);
  doc.text(`${snapshot.investigation.caseId} — ${snapshot.investigation.title}`, 40, 50, {
    maxWidth: pageWidth - 80,
  });

  doc.setTextColor(148, 163, 184);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Investigation ID: ${snapshot.investigation.investigationId} | Generated: ${snapshot.generatedAt} | Report ID: ${snapshot.reportId}`,
    40,
    68
  );

  y = 104;
  doc.setTextColor(15, 23, 42);

  // 1. Case Information & Investigator Validation
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Case Metadata & Validation Summary', 40, y);
  y += 8;

  const reviewedCount = snapshot.findings.filter((f) => f.status === 'Reviewed').length;
  const dismissedCount = snapshot.findings.filter((f) => f.status === 'Dismissed').length;
  const pendingCount = snapshot.findings.filter((f) => f.status === 'Pending Review').length;

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 4 },
    headStyles: { fillColor: [16, 26, 48], textColor: [241, 245, 249] },
    head: [['Field', 'Value']],
    body: [
      ['Investigation ID', snapshot.investigation.investigationId],
      ['Case ID', snapshot.investigation.caseId],
      ['Investigator', snapshot.investigation.investigatorName],
      ['Investigation Status', snapshot.investigation.status],
      ['Dataset Classification', snapshot.investigation.isDemo ? 'SYNTHETIC DEMO DATA' : 'USER INVESTIGATION DATA'],
      ['Description', snapshot.investigation.description || 'N/A'],
      [
        'Investigator Validation Status',
        `${reviewedCount} Reviewed, ${pendingCount} Pending Review, ${dismissedCount} Dismissed (Total ${snapshot.findings.length})`,
      ],
    ],
  });
  y = doc.lastAutoTable.finalY + 20;

  // Optional AI Summary
  if (snapshot.aiSummary?.text) {
    ensureSpace(120);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('2. Advisory AI Analyst Summary (AI-Generated — Requires Investigator Validation)', 40, y);
    y += 14;
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Label: ${snapshot.aiSummary.advisoryLabel} | Provider: ${snapshot.aiSummary.provider} (${snapshot.aiSummary.model}) | At: ${snapshot.aiSummary.generatedAt}`,
      40,
      y
    );
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const lines = doc.splitTextToSize(snapshot.aiSummary.text, pageWidth - 80);
    doc.text(lines, 40, y);
    y += lines.length * 11 + 16;
  }

  // Evidence Inventory
  ensureSpace(100);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Evidence Inventory & Cryptographic Integrity (SHA-256)', 40, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    theme: 'striped',
    styles: { fontSize: 7.5, cellPadding: 4, overflow: 'linebreak' },
    headStyles: { fillColor: [16, 26, 48], textColor: [241, 245, 249] },
    head: [['Evidence ID', 'Filename', 'Size', 'SHA-256 Fingerprint', 'Integrity']],
    body:
      snapshot.evidence.length > 0
        ? snapshot.evidence.map((ev) => [
            ev.evidenceId,
            ev.filename,
            `${ev.sizeBytes} B`,
            ev.sha256,
            ev.lastVerificationResult || 'PASS',
          ])
        : [['—', 'No evidence files attached', '—', '—', '—']],
  });
  y = doc.lastAutoTable.finalY + 20;

  // Artifact & IOC Summary
  ensureSpace(100);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Artifact & Test IOC Detection Summary', 40, y);
  y += 14;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Total Extracted Artifacts: ${snapshot.artifacts.length} | Total Synthetic IOC Matches: ${snapshot.iocMatches.length}`,
    40,
    y
  );
  y += 10;

  autoTable(doc, {
    startY: y,
    theme: 'striped',
    styles: { fontSize: 7.5, cellPadding: 4 },
    headStyles: { fillColor: [16, 26, 48], textColor: [241, 245, 249] },
    head: [['Match ID', 'Indicator', 'Type', 'Evidence / Ref', 'Validation Status', 'Rule']],
    body:
      snapshot.iocMatches.length > 0
        ? snapshot.iocMatches.map((m) => [
            m.matchId,
            m.indicatorValue,
            m.indicatorType,
            `${m.evidenceId} (${m.sourceRef})`,
            m.validationStatus,
            m.matchingRule,
          ])
        : [['—', 'No IOC matches recorded', '—', '—', '—', '—']],
  });
  y = doc.lastAutoTable.finalY + 20;

  // Risk Prioritization & Findings Explanations
  ensureSpace(100);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Risk Prioritization & Explainable Findings', 40, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 4, overflow: 'linebreak' },
    headStyles: { fillColor: [16, 26, 48], textColor: [241, 245, 249] },
    head: [['Finding', 'Score / Priority', 'Rules Triggered', 'Detection Reason & Action', 'Status']],
    body:
      snapshot.findings.length > 0
        ? snapshot.findings.map((f) => [
            `${f.findingId}\n${f.title}\n(Repeat x${f.repeatCount || 1})`,
            `${f.score}/100\n${f.priority}`,
            (f.triggeredRules || []).map((r) => `+${r.contribution}: ${r.name}`).join('\n'),
            `${f.detectionReason}\nAction: ${f.recommendedAction}${
              f.aiExplanation?.text
                ? `\n[AI Advisory (${f.aiExplanation.provider})]: ${f.aiExplanation.text.slice(0, 220)}...`
                : ''
            }`,
            `${f.status}${f.notes ? `\nNotes: ${f.notes}` : ''}`,
          ])
        : [['—', '—', '—', 'No findings scored yet.', '—']],
  });
  y = doc.lastAutoTable.finalY + 20;

  // Investigation Timeline
  ensureSpace(100);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Investigation Timeline (Original Evidence vs System Processing)', 40, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    theme: 'striped',
    styles: { fontSize: 7.5, cellPadding: 4 },
    headStyles: { fillColor: [16, 26, 48], textColor: [241, 245, 249] },
    head: [['Timestamp (UTC)', 'Source Type', 'Event', 'Detail']],
    body:
      snapshot.timeline.length > 0
        ? snapshot.timeline.slice(0, 35).map((ev) => [
            ev.timestamp,
            ev.timestampSource === 'ORIGINAL_EVIDENCE' ? 'Original Evidence' : 'System Processing',
            ev.title,
            String(ev.description || '').slice(0, 110),
          ])
        : [['—', '—', 'No timeline events recorded', '—']],
  });
  y = doc.lastAutoTable.finalY + 20;

  // Audit Trail Summary
  ensureSpace(100);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Append-Only Audit Trail Summary', 40, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    theme: 'striped',
    styles: { fontSize: 7.5, cellPadding: 4 },
    headStyles: { fillColor: [16, 26, 48], textColor: [241, 245, 249] },
    head: [['Event ID', 'Timestamp', 'Action', 'Actor', 'Result', 'Details']],
    body:
      snapshot.auditLogs.length > 0
        ? snapshot.auditLogs.slice(0, 30).map((a) => [
            a.eventId,
            a.timestamp,
            a.action,
            a.actor,
            a.result,
            String(a.details || '').slice(0, 100),
          ])
        : [['—', '—', 'No audit entries', '—', '—', '—']],
  });
  y = doc.lastAutoTable.finalY + 20;

  // Analysis Limitations
  ensureSpace(90);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Analysis Scope & Honest Limitations', 40, y);
  y += 14;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  const limitations = [
    '1. Client-side static triage only: uploaded evidence bytes are never executed and no live host collection is performed.',
    '2. Supported formats are strictly UTF-8 .txt logs, .csv with header rows, and .json arrays/event objects up to 5 MB.',
    '3. IOC matching checks against the local synthetic indicator list only (RFC documentation IPs, .test/.example domains, and test labels); no external threat-intel lookups are made.',
    '4. Risk scores are deterministic heuristic sums capped at 100 and require investigator review before remediation decisions.',
    '5. Optional AI summaries are advisory only and must be validated against raw evidence artifacts.',
  ];
  for (const line of limitations) {
    const wrapped = doc.splitTextToSize(line, pageWidth - 80);
    doc.text(wrapped, 40, y);
    y += wrapped.length * 11 + 3;
  }

  return doc;
}

export async function generateAndDownloadReport(investigationId, actor = 'Investigator') {
  const investigation = await getInvestigationById(investigationId);
  if (!investigation) throw new Error(`Investigation ${investigationId} not found.`);

  const [evidence, artifacts, iocMatches, findings, timeline, auditLogs] = await Promise.all([
    listEvidence(investigationId),
    listArtifacts({ investigationId }),
    listIocMatches({ investigationId }),
    listFindings({ investigationId }),
    listTimelineEvents(investigationId),
    listAuditLogs(investigationId),
  ]);

  const generatedAt = new Date().toISOString();
  const snapshot = {
    reportId: 'PENDING',
    generatedAt,
    investigation,
    aiSummary: investigation.aiSummary || null,
    evidence: evidence.map(({ rawBytes, ...meta }) => meta),
    artifactsCount: artifacts.length,
    artifacts: artifacts.slice(0, 50),
    iocMatches,
    findings,
    timeline,
    auditLogs,
  };

  const saved = await createReportRecord({
    investigationId,
    caseId: investigation.caseId,
    title: `${investigation.caseId} Triage Report`,
    generatedAt,
    generatedBy: actor,
    evidenceCount: evidence.length,
    findingCount: findings.length,
    iocMatchCount: iocMatches.length,
    snapshot,
  });

  snapshot.reportId = saved.reportId;

  const doc = buildReportPdfDocument(snapshot);
  const safeFilename = `CyberTriage_${investigation.caseId.replace(/[^A-Za-z0-9_-]/g, '_')}_${saved.reportId}.pdf`;
  doc.save(safeFilename);

  await appendAuditLog({
    investigationId,
    action: 'REPORT_GENERATED',
    actor,
    result: 'SUCCESS',
    details: `Generated PDF report ${saved.reportId} (${safeFilename}) with ${findings.length} findings.`,
    timestamp: generatedAt,
  });

  await addTimelineEvents([
    {
      investigationId,
      evidenceId: null,
      timestamp: generatedAt,
      timestampSource: 'SYSTEM_PROCESSING',
      eventType: 'REPORT_GENERATED',
      title: `PDF Report Generated: ${saved.reportId}`,
      description: `${safeFilename} (${findings.length} findings, ${evidence.length} evidence files)`,
      isDemo: investigation.isDemo,
    },
  ]);

  return saved;
}

export function redownloadStoredReport(reportRecord) {
  if (!reportRecord?.snapshot) {
    throw new Error('Stored report snapshot is missing.');
  }
  const snapshot = {
    ...reportRecord.snapshot,
    reportId: reportRecord.reportId,
  };
  const doc = buildReportPdfDocument(snapshot);
  const safeFilename = `CyberTriage_${reportRecord.caseId.replace(/[^A-Za-z0-9_-]/g, '_')}_${reportRecord.reportId}.pdf`;
  doc.save(safeFilename);
}
