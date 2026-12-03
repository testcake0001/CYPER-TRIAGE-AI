import Papa from 'papaparse';

/**
 * Parses validated UTF-8 text evidence (.csv, .json, .txt) into structured records
 * without executing any content. Malformed lines/rows produce warnings instead of crashes.
 */
export function parseEvidenceText(text, extension) {
  const ext = (extension || '').toLowerCase().replace(/^\./, '');
  const warnings = [];

  if (ext === 'csv') {
    const result = Papa.parse(text, {
      header: true,
      skipEmptyLines: 'greedy',
      dynamicTyping: false,
    });

    if (result.errors && result.errors.length > 0) {
      for (const err of result.errors) {
        warnings.push({
          line: typeof err.row === 'number' ? err.row + 2 : null,
          message: `CSV parse warning (${err.code || 'format'}): ${err.message}`,
        });
      }
    }

    const fields = result.meta?.fields || [];
    if (fields.length === 0) {
      warnings.push({ line: 1, message: 'CSV contains no detectable header columns.' });
    }

    const records = (result.data || []).map((row, idx) => ({
      sourceRef: `row:${idx + 2}`,
      lineNumber: idx + 2,
      kind: 'csv_row',
      data: row,
      rawText: JSON.stringify(row),
    }));

    return { format: 'csv', headers: fields, records, warnings };
  }

  if (ext === 'json') {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      warnings.push({ line: 1, message: `JSON parse failed: ${err.message}` });
      return { format: 'json', headers: [], records: [], warnings };
    }

    let items = [];
    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.events)) {
        items = parsed.events;
      } else if (Array.isArray(parsed.logs)) {
        items = parsed.logs;
      } else if (Array.isArray(parsed.records)) {
        items = parsed.records;
      } else {
        items = [parsed];
        warnings.push({
          line: 1,
          message: 'JSON root is a single object without events/logs/records array; analyzed as 1 event.',
        });
      }
    } else {
      warnings.push({ line: 1, message: 'JSON root is primitive; expected array or object with events array.' });
    }

    const records = [];
    items.forEach((item, idx) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        warnings.push({
          line: idx + 1,
          message: `JSON entry #${idx + 1} is not an object; wrapped as raw value.`,
        });
        records.push({
          sourceRef: `item:${idx + 1}`,
          lineNumber: idx + 1,
          kind: 'json_event',
          data: { message: String(item) },
          rawText: String(item),
        });
      } else {
        records.push({
          sourceRef: `item:${idx + 1}`,
          lineNumber: idx + 1,
          kind: 'json_event',
          data: item,
          rawText: JSON.stringify(item),
        });
      }
    });

    return { format: 'json', headers: [], records, warnings };
  }

  // TXT log line parsing
  const lines = text.split(/\r?\n/);
  const records = [];
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    records.push({
      sourceRef: `line:${idx + 1}`,
      lineNumber: idx + 1,
      kind: 'txt_line',
      data: { rawLine: trimmed },
      rawText: trimmed,
    });
  });

  return { format: 'txt', headers: [], records, warnings };
}
