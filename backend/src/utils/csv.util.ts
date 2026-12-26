/**
 * Minimal RFC-4180 CSV parser supporting UTF-8 BOM, CRLF/LF line endings,
 * quoted values, escaped double-quotes (""), and empty-line skipping.
 */
export interface ParsedCsvRow {
  /** 1-based line number in the CSV file (header is row 1). */
  rowNumber: number;
  values: Record<string, string>;
}

export interface ParsedCsvResult {
  headers: string[];
  rows: ParsedCsvRow[];
}

export class CsvParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CsvParseError";
  }
}

export function normalizeCsvHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function parseCsvRecords(input: string): Array<{ rowNumber: number; fields: string[] }> {
  const text = input.replace(/^\uFEFF/, "");
  const records: Array<{ rowNumber: number; fields: string[] }> = [];

  let fields: string[] = [];
  let current = "";
  let inQuotes = false;
  let lineNumber = 1;
  let recordStartLine = 1;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (char === "\n") {
          lineNumber++;
        }
        current += char;
      }
      continue;
    }

    if (char === '"') {
      if (current.length > 0) {
        throw new CsvParseError(
          `Unexpected quote character on line ${lineNumber}. Wrap fields containing quotes in double quotes.`
        );
      }
      inQuotes = true;
      continue;
    }

    if (char === ",") {
      fields.push(current);
      current = "";
      continue;
    }

    if (char === "\r" || char === "\n") {
      if (char === "\r" && text[i + 1] === "\n") {
        i++;
      }
      fields.push(current);
      const isBlank = fields.every((f) => f.trim().length === 0);
      if (!isBlank) {
        records.push({ rowNumber: recordStartLine, fields });
      }
      fields = [];
      current = "";
      lineNumber++;
      recordStartLine = lineNumber;
      continue;
    }

    current += char;
  }

  if (inQuotes) {
    throw new CsvParseError(
      `Malformed CSV: unclosed quoted field starting near line ${recordStartLine}.`
    );
  }

  fields.push(current);
  const isTrailingBlank = fields.every((f) => f.trim().length === 0);
  if (!isTrailingBlank) {
    records.push({ rowNumber: recordStartLine, fields });
  }

  return records;
}

export function parseCsv(
  rawInput: string,
  options: { maxRows?: number } = {}
): ParsedCsvResult {
  const maxRows = options.maxRows ?? 1000;
  if (!rawInput || rawInput.trim().length === 0) {
    throw new CsvParseError("CSV file is empty.");
  }

  const records = parseCsvRecords(rawInput);
  if (records.length === 0) {
    throw new CsvParseError("CSV file contains no header row or data.");
  }

  const headerRecord = records[0];
  const headers = headerRecord.fields.map(normalizeCsvHeader);

  if (headers.some((h) => h.length === 0)) {
    throw new CsvParseError("CSV header row contains an empty column name.");
  }

  const seenHeaders = new Set<string>();
  for (const header of headers) {
    if (seenHeaders.has(header)) {
      throw new CsvParseError(`Duplicate CSV column header detected: "${header}".`);
    }
    seenHeaders.add(header);
  }

  const dataRecords = records.slice(1);
  if (dataRecords.length > maxRows) {
    throw new CsvParseError(
      `CSV exceeds the maximum allowed limit of ${maxRows} student rows per import.`
    );
  }

  const rows: ParsedCsvRow[] = dataRecords.map((record) => {
    if (record.fields.length !== headers.length) {
      throw new CsvParseError(
        `Row ${record.rowNumber} has ${record.fields.length} column(s), expected ${headers.length}.`
      );
    }

    const values: Record<string, string> = {};
    for (let i = 0; i < headers.length; i++) {
      values[headers[i]] = record.fields[i].trim();
    }

    return {
      rowNumber: record.rowNumber,
      values,
    };
  });

  return { headers, rows };
}
