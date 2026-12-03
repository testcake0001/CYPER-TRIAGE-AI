import Papa from 'papaparse';

export const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_EXTENSIONS = ['txt', 'csv', 'json'];

export async function computeSha256Hex(arrayBuffer) {
  const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getExtension(filename) {
  const parts = String(filename || '').split('.');
  if (parts.length < 2) return '';
  return parts.pop().toLowerCase();
}

export function decodeUtf8Strict(arrayBuffer) {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  return decoder.decode(arrayBuffer);
}

/**
 * Validates uploaded evidence file:
 * - Size <= 5 MB and > 0 bytes
 * - Extension in .txt, .csv, .json
 * - Valid UTF-8 text
 * - Content matches extension (JSON parses cleanly; CSV has a non-empty header row)
 */
export async function validateEvidenceFile(filename, arrayBuffer) {
  const ext = getExtension(filename);
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    throw new Error(
      `Unsupported file extension ".${ext || 'none'}". Allowed formats: .txt, .csv, .json.`
    );
  }

  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    throw new Error('Evidence file is empty (0 bytes).');
  }

  if (arrayBuffer.byteLength > MAX_EVIDENCE_BYTES) {
    throw new Error(
      `File exceeds the 5 MB safety limit (${(arrayBuffer.byteLength / (1024 * 1024)).toFixed(2)} MB).`
    );
  }

  let text;
  try {
    text = decodeUtf8Strict(arrayBuffer);
  } catch {
    throw new Error('Content validation failed: file is not valid UTF-8 text.');
  }

  if (!text.trim()) {
    throw new Error('Content validation failed: file contains only whitespace.');
  }

  if (ext === 'json') {
    try {
      const parsed = JSON.parse(text);
      if (parsed === null || (typeof parsed !== 'object' && !Array.isArray(parsed))) {
        throw new Error('JSON root must be an array or an object.');
      }
    } catch (err) {
      throw new Error(`JSON content validation failed: ${err.message}`);
    }
  }

  if (ext === 'csv') {
    const firstPass = Papa.parse(text, {
      header: true,
      preview: 3,
      skipEmptyLines: 'greedy',
    });
    const fields = (firstPass.meta?.fields || []).filter((f) => String(f).trim() !== '');
    if (fields.length === 0) {
      throw new Error('CSV content validation failed: missing valid header row.');
    }
    // Check that first line actually contains comma/delimiter or structured header
    const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
    if (!firstLine.includes(',') && !firstLine.includes(';') && !firstLine.includes('\t')) {
      throw new Error('CSV content validation failed: header row does not appear delimiter-separated.');
    }
  }

  return { ext, text };
}
