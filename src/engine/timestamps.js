/**
 * Timestamp normalization utilities supporting:
 * - ISO 8601 strings
 * - Epoch seconds (10-digit) and epoch milliseconds (13-digit)
 * - Common log format: YYYY-MM-DD HH:mm:ss(.sss)?
 */

const COMMON_DATETIME_RE =
  /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?)(Z|[+-]\d{2}:?\d{2})?$/;

export function parseTimestamp(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return { valid: false, iso: null, original: rawValue ?? null, format: 'missing' };
  }

  // Numeric epoch seconds or milliseconds
  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
    return parseNumericEpoch(rawValue, String(rawValue));
  }

  const str = String(rawValue).trim();
  if (!str) {
    return { valid: false, iso: null, original: rawValue, format: 'missing' };
  }

  if (/^\d{10}$/.test(str)) {
    return parseNumericEpoch(Number(str), str);
  }
  if (/^\d{13}$/.test(str)) {
    return parseNumericEpoch(Number(str), str);
  }

  // YYYY-MM-DD HH:mm:ss
  const commonMatch = str.match(COMMON_DATETIME_RE);
  if (commonMatch) {
    const tz = commonMatch[3] || 'Z';
    const normalized = `${commonMatch[1]}T${commonMatch[2]}${tz}`;
    const d = new Date(normalized);
    if (!Number.isNaN(d.getTime())) {
      return {
        valid: true,
        iso: d.toISOString(),
        original: str,
        format: commonMatch[3] ? 'iso8601' : 'yyyy-mm-dd hh:mm:ss',
      };
    }
  }

  // General ISO 8601 fallback (only if contains date-like pattern)
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
    const d = new Date(str);
    if (!Number.isNaN(d.getTime())) {
      return {
        valid: true,
        iso: d.toISOString(),
        original: str,
        format: 'iso8601',
      };
    }
  }

  return { valid: false, iso: null, original: str, format: 'unrecognized' };
}

function parseNumericEpoch(num, original) {
  const isSeconds = num < 1e11;
  const ms = isSeconds ? num * 1000 : num;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1990 || d.getUTCFullYear() > 2100) {
    return { valid: false, iso: null, original, format: 'invalid-epoch' };
  }
  return {
    valid: true,
    iso: d.toISOString(),
    original,
    format: isSeconds ? 'epoch-seconds' : 'epoch-ms',
  };
}
