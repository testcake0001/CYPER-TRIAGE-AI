import { parseTimestamp } from './timestamps.js';

// Regex extractors (safe, bounded patterns)
const IPV4_RE = /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g;
const DOMAIN_RE = /\b(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+(?:test|example|com|net|org|local|internal|io|info|biz)\b/gi;
const SHA256_RE = /\b[a-fA-F0-9]{64}\b/g;
const MD5_RE = /\b[a-fA-F0-9]{32}\b/g;
const SYNTH_LABEL_RE = /\bSYNTH_[A-Z0-9_]{3,60}\b/g;
const UPPER_LABEL_RE = /\b[A-Z][A-Z0-9_]{4,48}\b/g;

const TXT_TIMESTAMP_PATTERNS = [
  /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\b/,
  /\b\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\b/,
  /\b(?:epoch|ts|timestamp)[=:]\s*(\d{10}|\d{13})\b/i,
];

const TIMESTAMP_KEYS = [
  'timestamp',
  'time',
  'ts',
  'created_at',
  'createdAt',
  'event_time',
  'eventTime',
  'date',
  'datetime',
  '@timestamp',
];

const EVENT_LABEL_KEYS = [
  'event_label',
  'eventLabel',
  'event_type',
  'eventType',
  'event',
  'action',
  'rule',
  'alert',
  'label',
  'type',
];

const HOST_USER_KEYS = ['host', 'hostname', 'source_host', 'device', 'user', 'username', 'account', 'actor', 'source'];

function unique(arr) {
  return Array.from(new Set(arr.filter(Boolean)));
}

function getFieldCaseInsensitive(obj, keys) {
  if (!obj || typeof obj !== 'object') return undefined;
  const lowerMap = new Map();
  for (const [k, v] of Object.entries(obj)) {
    lowerMap.set(k.toLowerCase(), v);
  }
  for (const candidate of keys) {
    const val = lowerMap.get(candidate.toLowerCase());
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return val;
    }
  }
  return undefined;
}

function extractRegexIndicators(text) {
  const ips = unique(text.match(IPV4_RE) || []);
  // Avoid treating IPv4 addresses as domains
  const rawDomains = (text.match(DOMAIN_RE) || []).map((d) => d.toLowerCase());
  const domains = unique(rawDomains.filter((d) => !/^\d+\.\d+\.\d+\.\d+$/.test(d)));
  const sha256s = unique((text.match(SHA256_RE) || []).map((h) => h.toLowerCase()));
  const md5s = unique((text.match(MD5_RE) || []).map((h) => h.toLowerCase()));
  const synthLabels = unique(text.match(SYNTH_LABEL_RE) || []);
  return { ips, domains, hashes: unique([...sha256s, ...md5s]), synthLabels };
}

function extractTimestampFromRecord(record) {
  if (record.kind === 'txt_line') {
    const line = record.rawText;
    for (const pattern of TXT_TIMESTAMP_PATTERNS) {
      const m = line.match(pattern);
      if (m) {
        const candidate = m[1] || m[0];
        const parsed = parseTimestamp(candidate);
        if (parsed.valid) return parsed;
      }
    }
    return { valid: false, iso: null, original: null, format: 'missing' };
  }

  const rawTs = getFieldCaseInsensitive(record.data, TIMESTAMP_KEYS);
  return parseTimestamp(rawTs);
}

function extractEventLabel(record, synthLabels) {
  if (record.kind !== 'txt_line') {
    const direct = getFieldCaseInsensitive(record.data, EVENT_LABEL_KEYS);
    if (direct !== undefined) {
      return String(direct).trim();
    }
  }
  if (synthLabels.length > 0) return synthLabels[0];

  // Look for kv event=... or action=... in txt line
  const kv = record.rawText.match(/\b(?:event|action|type|label)[=:]\s*([A-Za-z0-9_.-]+)/i);
  if (kv) return kv[1];

  const upper = (record.rawText.match(UPPER_LABEL_RE) || []).find(
    (tok) => !['DEBUG', 'ERROR', 'WARN', 'INFO', 'NOTICE', 'HTTPS', 'HTTP', 'SHA256'].includes(tok)
  );
  return upper || 'LOG_ENTRY';
}

function checkMetadataCompleteness(record, parsedTs) {
  const missingFields = [];
  if (!parsedTs.valid) {
    missingFields.push('valid_timestamp');
  }
  if (record.kind === 'txt_line') {
    const hasHostOrUser = /\b(?:host|user|src|dst|actor|service)[=:]/i.test(record.rawText);
    if (!hasHostOrUser) missingFields.push('host_or_user_context');
  } else {
    const contextVal = getFieldCaseInsensitive(record.data, HOST_USER_KEYS);
    if (contextVal === undefined) {
      missingFields.push('host_or_user_context');
    }
  }
  return {
    metadataComplete: missingFields.length === 0,
    missingFields,
  };
}

/**
 * Converts parsed records + file metadata into normalized forensic artifacts.
 */
export function extractArtifacts({
  evidenceId,
  filename,
  extension,
  sizeBytes,
  sha256,
  parsedResult,
  extractedAt,
}) {
  const artifacts = [];
  const warnings = [...(parsedResult.warnings || [])];

  // 1. File metadata artifact
  artifacts.push({
    artifactIndex: 0,
    evidenceId,
    sourceFilename: filename,
    sourceRef: 'file:metadata',
    lineNumber: 0,
    type: 'file_metadata',
    eventLabel: 'EVIDENCE_FILE_METADATA',
    originalTimestamp: null,
    parsedTimestamp: null,
    timestampFormat: 'none',
    extractedAt,
    ips: [],
    domains: [],
    hashes: sha256 ? [sha256.toLowerCase()] : [],
    eventLabels: [],
    metadataComplete: Boolean(filename && extension && sha256 && sizeBytes > 0),
    missingMetadataFields: [],
    rawExcerpt: `File: ${filename} (${extension}, ${sizeBytes} bytes) SHA-256: ${sha256}`,
    structuredData: { filename, extension, sizeBytes, sha256, format: parsedResult.format },
  });

  // 2. Per-record artifacts
  parsedResult.records.forEach((record, index) => {
    const ts = extractTimestampFromRecord(record);
    if (!ts.valid && record.kind !== 'txt_line') {
      warnings.push({
        line: record.lineNumber,
        message: `${record.sourceRef}: Missing or unrecognized timestamp (${ts.original ?? 'empty'}).`,
      });
    }

    const indicators = extractRegexIndicators(record.rawText);
    const primaryLabel = extractEventLabel(record, indicators.synthLabels);
    const allLabels = unique([primaryLabel, ...indicators.synthLabels]);
    const metaCheck = checkMetadataCompleteness(record, ts);

    const excerpt =
      record.rawText.length > 260 ? `${record.rawText.slice(0, 257)}...` : record.rawText;

    artifacts.push({
      artifactIndex: index + 1,
      evidenceId,
      sourceFilename: filename,
      sourceRef: record.sourceRef,
      lineNumber: record.lineNumber,
      type: record.kind,
      eventLabel: primaryLabel,
      originalTimestamp: ts.original ? String(ts.original) : null,
      parsedTimestamp: ts.iso,
      timestampFormat: ts.format,
      extractedAt,
      ips: indicators.ips,
      domains: indicators.domains,
      hashes: indicators.hashes,
      eventLabels: allLabels,
      metadataComplete: metaCheck.metadataComplete,
      missingMetadataFields: metaCheck.missingFields,
      rawExcerpt: excerpt,
      structuredData: record.data,
    });
  });

  return { artifacts, warnings };
}
