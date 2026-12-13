// A small CSV reader for GTFS text files.
//
// GTFS files are comma-separated with a header row. A field may be wrapped in
// double quotes, and then it may hold commas, line breaks and doubled quotes
// ("" stands for one "). Line ends may be \n or \r\n. A UTF-8 byte order mark
// at the start is ignored.

/** Splits CSV text into rows of fields. Empty lines are skipped. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const endRow = () => {
    row.push(field);
    // A line with one empty field is an empty line.
    if (row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
    field = '';
  };
  for (; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      endRow();
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      endRow();
    } else {
      field += ch;
    }
  }
  if (quoted) throw new Error('CSV text ends inside a quoted field');
  if (field !== '' || row.length > 0) endRow();
  return rows;
}

/** Reads CSV text with a header row into one object per row, keyed by the header names. */
export function parseCsv(text: string): Record<string, string>[] {
  const [header, ...rows] = parseCsvRows(text);
  if (!header) return [];
  const keys = header.map((h) => h.trim());
  return rows.map((values) => {
    const record: Record<string, string> = {};
    keys.forEach((key, i) => (record[key] = (values[i] ?? '').trim()));
    return record;
  });
}
