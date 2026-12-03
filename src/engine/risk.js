/**
 * Transparent, deterministic forensic risk scoring engine.
 *
 * Rules:
 * - Exact test IOC match: +40
 * - Multiple related suspicious events (3 or more distinct events): +20
 * - Configured unusual event label: +15
 * - Incomplete evidence metadata: +5
 * - Cap at 100
 * - De-duplicate repeated identical events (count once, show repeat count)
 *
 * Priority bands:
 * - 0-24:   LOW
 * - 25-49:  MEDIUM
 * - 50-74:  HIGH
 * - 75-100: CRITICAL
 */

export const CONFIGURED_UNUSUAL_LABELS = new Set([
  'SYNTH_CREDENTIAL_DUMP_ATTEMPT',
  'SYNTH_BEACON_CALLBACK',
  'SYNTH_PRIVILEGE_ESCALATION_TEST',
  'SYNTH_LATERAL_MOVEMENT_SIM',
  'SYNTH_EXFIL_STAGING',
  'SYNTH_FAILED_AUTH_BURST',
  'SYNTH_SUDO_ANOMALY',
  'UNUSUAL_PROCESS_SPAWN',
  'AUTH_FAILURE_BURST',
]);

export function priorityFromScore(score) {
  if (score >= 75) return 'CRITICAL';
  if (score >= 50) return 'HIGH';
  if (score >= 25) return 'MEDIUM';
  return 'LOW';
}

function normalizeEventSignature(artifact) {
  const label = (artifact.eventLabel || 'LOG_ENTRY').toUpperCase();
  const ips = [...(artifact.ips || [])].sort().join(',');
  const domains = [...(artifact.domains || [])].sort().join(',');
  return `${label}|${ips}|${domains}`;
}

/**
 * Builds deduplicated, explainable findings from artifacts and IOC matches for one evidence file.
 */
export function scoreFindings({
  evidenceId,
  sourceFilename,
  artifacts,
  iocMatches,
  createdAt,
}) {
  const findings = [];
  const nonMetaArtifacts = artifacts.filter((a) => a.type !== 'file_metadata');

  // Map matches by artifactIndex
  const matchesByArtifact = new Map();
  for (const m of iocMatches) {
    const arr = matchesByArtifact.get(m.artifactIndex) || [];
    arr.push(m);
    matchesByArtifact.set(m.artifactIndex, arr);
  }

  // Group suspicious artifacts by deduplicated signature
  const groups = new Map();

  for (const artifact of nonMetaArtifacts) {
    const artMatches = matchesByArtifact.get(artifact.artifactIndex) || [];
    const upperLabels = (artifact.eventLabels || []).map((l) => String(l).toUpperCase());
    const hasUnusualLabel = upperLabels.some((l) => CONFIGURED_UNUSUAL_LABELS.has(l));
    const hasIncompleteMeta = artifact.metadataComplete === false;

    if (artMatches.length === 0 && !hasUnusualLabel && !hasIncompleteMeta) {
      continue;
    }

    // Group by primary category/signature
    const signature = normalizeEventSignature(artifact);
    if (!groups.has(signature)) {
      groups.set(signature, {
        signature,
        primaryLabel: artifact.eventLabel || 'LOG_ENTRY',
        artifacts: [],
        matches: [],
        hasUnusualLabel: false,
        hasIncompleteMeta: false,
        distinctEventSet: new Set(),
      });
    }

    const g = groups.get(signature);
    g.artifacts.push(artifact);
    for (const m of artMatches) g.matches.push(m);
    if (hasUnusualLabel) g.hasUnusualLabel = true;
    if (hasIncompleteMeta) g.hasIncompleteMeta = true;
    g.distinctEventSet.add(`${artifact.sourceRef}::${artifact.parsedTimestamp || artifact.rawExcerpt}`);
  }

  // Also handle file-level hash IOC match (artifactIndex 0)
  const fileHashMatches = matchesByArtifact.get(0) || [];
  if (fileHashMatches.length > 0) {
    const m = fileHashMatches[0];
    const triggeredRules = [
      {
        ruleId: 'RULE_EXACT_IOC_MATCH',
        name: 'Exact test IOC match',
        contribution: 40,
        detail: `Evidence SHA-256 matched test IOC ${m.iocId} (${m.indicatorValue})`,
      },
    ];
    // Check if multiple suspicious events exist across the same evidence file
    const totalDistinctSuspicious = Array.from(groups.values()).reduce(
      (acc, g) => acc + g.distinctEventSet.size,
      0
    );
    if (totalDistinctSuspicious >= 3) {
      triggeredRules.push({
        ruleId: 'RULE_MULTI_SUSPICIOUS_EVENTS',
        name: 'Multiple related suspicious events (>= 3)',
        contribution: 20,
        detail: `${totalDistinctSuspicious} distinct suspicious events observed within ${sourceFilename}.`,
      });
    }
    const rawScore = triggeredRules.reduce((sum, r) => sum + r.contribution, 0);
    const score = Math.min(100, rawScore);
    findings.push({
      evidenceId,
      sourceFilename,
      title: `Test IOC File Hash Match: ${sourceFilename}`,
      category: m.category || 'File Integrity',
      score,
      priority: priorityFromScore(score),
      triggeredRules,
      matchedIndicators: fileHashMatches.map((fm) => ({
        iocId: fm.iocId,
        value: fm.indicatorValue,
        type: fm.indicatorType,
        validationStatus: fm.validationStatus,
      })),
      repeatCount: 1,
      supportingEvidence: [
        {
          sourceRef: 'file:metadata',
          lineNumber: 0,
          timestamp: null,
          excerpt: `SHA-256: ${m.indicatorValue}`,
        },
      ],
      detectionReason: `File SHA-256 fingerprint matched test indicator ${m.iocId} (${m.source}).`,
      recommendedAction: m.recommendedAction || 'Verify acquisition provenance and inspect contained events.',
      status: 'Pending Review',
      notes: '',
      createdAt,
      updatedAt: createdAt,
    });
  }

  // Count total distinct suspicious events across the evidence file for correlation rule
  const allDistinctSuspiciousEvents = Array.from(groups.values()).filter(
    (g) => g.matches.length > 0 || g.hasUnusualLabel
  ).length;

  for (const group of groups.values()) {
    const triggeredRules = [];
    const repeatCount = group.artifacts.length;

    // Deduplicate matched indicators within group
    const uniqueMatchesMap = new Map();
    for (const m of group.matches) {
      uniqueMatchesMap.set(`${m.iocId}::${m.indicatorValue}`, m);
    }
    const uniqueMatches = Array.from(uniqueMatchesMap.values());

    if (uniqueMatches.length > 0) {
      triggeredRules.push({
        ruleId: 'RULE_EXACT_IOC_MATCH',
        name: 'Exact test IOC match',
        contribution: 40,
        detail: `Matched ${uniqueMatches.map((m) => `${m.indicatorValue} (${m.indicatorType})`).join(', ')}`,
      });
    }

    // Multiple related suspicious events (3 or more distinct occurrences or 3+ distinct suspicious groups in same evidence)
    const distinctSuspiciousInGroup = group.distinctEventSet.size;
    if (
      (uniqueMatches.length > 0 || group.hasUnusualLabel) &&
      (distinctSuspiciousInGroup >= 3 || allDistinctSuspiciousEvents >= 3)
    ) {
      triggeredRules.push({
        ruleId: 'RULE_MULTI_SUSPICIOUS_EVENTS',
        name: 'Multiple related suspicious events (>= 3)',
        contribution: 20,
        detail:
          distinctSuspiciousInGroup >= 3
            ? `${distinctSuspiciousInGroup} distinct occurrences of ${group.primaryLabel} detected.`
            : `${allDistinctSuspiciousEvents} distinct suspicious event groups correlated in ${sourceFilename}.`,
      });
    }

    if (group.hasUnusualLabel) {
      triggeredRules.push({
        ruleId: 'RULE_UNUSUAL_EVENT_LABEL',
        name: 'Configured unusual event label',
        contribution: 15,
        detail: `Event label "${group.primaryLabel}" is in the configured synthetic anomaly watch list.`,
      });
    }

    if (group.hasIncompleteMeta) {
      const missingSet = new Set();
      for (const a of group.artifacts) {
        for (const f of a.missingMetadataFields || []) missingSet.add(f);
      }
      triggeredRules.push({
        ruleId: 'RULE_INCOMPLETE_METADATA',
        name: 'Incomplete evidence metadata',
        contribution: 5,
        detail: `Missing expected forensic fields: ${Array.from(missingSet).join(', ')}.`,
      });
    }

    const rawScore = triggeredRules.reduce((sum, r) => sum + r.contribution, 0);
    const score = Math.min(100, rawScore);
    const priority = priorityFromScore(score);

    const primaryCategory =
      uniqueMatches[0]?.category ||
      (group.hasUnusualLabel ? 'Suspicious Event Activity' : 'Telemetry Quality / Metadata');

    const title =
      uniqueMatches.length > 0
        ? `${group.primaryLabel} (${uniqueMatches[0].indicatorValue})`
        : group.hasUnusualLabel
        ? `Unusual Event Label: ${group.primaryLabel}`
        : `Incomplete Metadata in ${group.primaryLabel}`;

    const detectionReasons = [];
    if (uniqueMatches.length > 0) {
      detectionReasons.push(
        `Matched test IOC(s): ${uniqueMatches
          .map((m) => `${m.indicatorValue} [${m.validationStatus}]`)
          .join('; ')}`
      );
    }
    if (group.hasUnusualLabel) {
      detectionReasons.push(`Triggered configured unusual event label "${group.primaryLabel}"`);
    }
    if (group.hasIncompleteMeta) {
      detectionReasons.push(`Evidence record lacked complete timestamp or host/user metadata`);
    }

    const recommendedAction =
      uniqueMatches[0]?.recommendedAction ||
      (group.hasUnusualLabel
        ? 'Correlate surrounding host and authentication events within +/- 15 minutes of original timestamp.'
        : 'Verify log ingestion formatting and confirm missing metadata fields with the source system.');

    findings.push({
      evidenceId,
      sourceFilename,
      title,
      category: primaryCategory,
      score,
      priority,
      triggeredRules,
      matchedIndicators: uniqueMatches.map((m) => ({
        iocId: m.iocId,
        value: m.indicatorValue,
        type: m.indicatorType,
        validationStatus: m.validationStatus,
      })),
      repeatCount,
      supportingEvidence: group.artifacts.slice(0, 10).map((a) => ({
        sourceRef: a.sourceRef,
        lineNumber: a.lineNumber,
        timestamp: a.parsedTimestamp || a.originalTimestamp || null,
        excerpt: a.rawExcerpt,
      })),
      detectionReason: detectionReasons.join(' | '),
      recommendedAction,
      status: 'Pending Review',
      notes: '',
      createdAt,
      updatedAt: createdAt,
    });
  }

  findings.sort((a, b) => b.score - a.score);
  return findings;
}
