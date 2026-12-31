// Deliberately narrow CSV profile shared by intake and the inert browser preview.
// Preserve physical lines in the original text for evidence and exact downloads.
function safeCell(value: string) {
  if (value.length > 4096) return false;
  const normalized = value.normalize('NFKC').replace(/\p{Cf}/gu, '');
  // Include common alternate delimiters when screening for spreadsheet formulas.
  return normalized.split(/[,;\t\r\n]/).every((part) => {
    const token = part.trim().replace(/^"+\s*/, '');
    return !/^[=+@-]/.test(token) || /^[-+]\d+(?:\.\d+)?$/.test(token);
  });
}

export function parseLibraryCsv(text: string): string[][] | null {
  if (!text.length || text.length > 32768) return null;
  const rows: string[][] = [];
  let pos = 0;
  while (pos < text.length) {
    if (rows.length >= 1000) return null;
    const row: string[] = [];
    for (;;) {
      if (row.length >= 64) return null;
      let cell = '';
      if (text[pos] === '"') {
        pos++;
        for (;;) {
          const close = text.indexOf('"', pos);
          if (close < 0) return null;
          cell += text.slice(pos, close);
          pos = close + 1;
          if (text[pos] !== '"') break;
          cell += '"';
          pos++;
        }
      } else {
        const start = pos;
        while (pos < text.length && !/[,\r\n]/.test(text[pos]!)) {
          if (text[pos] === '"') return null;
          pos++;
        }
        cell = text.slice(start, pos);
      }
      if (!safeCell(cell)) return null;
      row.push(cell);
      if (text[pos] !== ',') break;
      pos++;
    }
    if (row.length < 2 || (rows.length && row.length !== rows[0]!.length)) return null;
    rows.push(row);
    if (pos === text.length) break;
    if (text[pos] === '\r') pos++;
    if (text[pos] !== '\n') return null;
    pos++;
  }
  return rows;
}
