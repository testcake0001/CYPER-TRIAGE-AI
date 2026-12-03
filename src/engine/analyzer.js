import { parseEvidenceText } from './parser.js';
import { extractArtifacts } from './extractor.js';
import { matchIndicators } from './iocMatcher.js';
import { scoreFindings } from './risk.js';

/**
 * Runs the complete deterministic forensic analysis pipeline on validated evidence text.
 */
export function runEvidenceAnalysis({
  evidenceId,
  filename,
  extension,
  sizeBytes,
  sha256,
  text,
  iocs,
  timestamp,
}) {
  const ts = timestamp || new Date().toISOString();
  const parsedResult = parseEvidenceText(text, extension);
  const { artifacts, warnings } = extractArtifacts({
    evidenceId,
    filename,
    extension,
    sizeBytes,
    sha256,
    parsedResult,
    extractedAt: ts,
  });

  const iocMatches = matchIndicators({
    artifacts,
    iocs,
    evidenceSha256: sha256,
    detectedAt: ts,
  });

  const findings = scoreFindings({
    evidenceId,
    sourceFilename: filename,
    artifacts,
    iocMatches,
    createdAt: ts,
  });

  return {
    format: parsedResult.format,
    headers: parsedResult.headers,
    recordCount: parsedResult.records.length,
    warnings,
    artifacts,
    iocMatches,
    findings,
  };
}
