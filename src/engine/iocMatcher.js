/**
 * Matches extracted artifacts and file hashes against the local synthetic IOC list.
 * No external network lookups are ever performed.
 */
export function matchIndicators({ artifacts, iocs, evidenceSha256, detectedAt }) {
  const matches = [];
  const seenKeys = new Set();

  const normalizedIocs = (iocs || []).map((ioc) => ({
    ...ioc,
    normalizedValue: String(ioc.value || '').trim().toLowerCase(),
  }));

  const hashIocs = normalizedIocs.filter((i) => i.type === 'hash');
  const ipIocs = normalizedIocs.filter((i) => i.type === 'ip');
  const domainIocs = normalizedIocs.filter((i) => i.type === 'domain');
  const labelIocs = normalizedIocs.filter((i) => i.type === 'event_label');

  function recordMatch(ioc, artifact, ruleName) {
    const dedupKey = `${ioc.id}::${artifact.evidenceId}::${artifact.sourceRef}::${ioc.normalizedValue}`;
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);

    matches.push({
      iocId: ioc.id,
      indicatorValue: ioc.value,
      indicatorType: ioc.type,
      source: ioc.source,
      validationStatus: ioc.status || 'TEST INDICATOR',
      category: ioc.category || 'Indicator Match',
      description: ioc.description,
      recommendedAction: ioc.recommendedAction,
      evidenceId: artifact.evidenceId,
      sourceFilename: artifact.sourceFilename,
      sourceRef: artifact.sourceRef,
      lineNumber: artifact.lineNumber,
      artifactIndex: artifact.artifactIndex,
      matchingRule: ruleName,
      detectedAt,
      originalTimestamp: artifact.parsedTimestamp || artifact.originalTimestamp || null,
      rawExcerpt: artifact.rawExcerpt,
    });
  }

  for (const artifact of artifacts) {
    // Hash matching (including evidence file SHA-256 on metadata artifact)
    const hashesToCheck = new Set((artifact.hashes || []).map((h) => h.toLowerCase()));
    if (artifact.type === 'file_metadata' && evidenceSha256) {
      hashesToCheck.add(evidenceSha256.toLowerCase());
    }
    for (const h of hashesToCheck) {
      for (const ioc of hashIocs) {
        if (ioc.normalizedValue === h) {
          recordMatch(ioc, artifact, 'Exact SHA-256 Test IOC Hash Match');
        }
      }
    }

    // IP matching
    for (const ip of artifact.ips || []) {
      const lowerIp = ip.toLowerCase();
      for (const ioc of ipIocs) {
        if (ioc.normalizedValue === lowerIp) {
          recordMatch(ioc, artifact, 'Exact Documentation-Range IPv4 IOC Match');
        }
      }
    }

    // Domain matching
    for (const domain of artifact.domains || []) {
      const lowerDomain = domain.toLowerCase();
      for (const ioc of domainIocs) {
        if (ioc.normalizedValue === lowerDomain) {
          recordMatch(ioc, artifact, 'Exact Example/Test Domain IOC Match');
        }
      }
    }

    // Event label matching
    for (const label of artifact.eventLabels || []) {
      const lowerLabel = String(label).trim().toLowerCase();
      for (const ioc of labelIocs) {
        if (ioc.normalizedValue === lowerLabel) {
          recordMatch(ioc, artifact, 'Exact Synthetic Suspicious Event Label Match');
        }
      }
    }
  }

  return matches;
}
