// Pure Web-API SQLite statement splitter for Miniflare D1 and Node sqlite harnesses.
export function splitSqlStatements(sql) {
  const statements = [];
  let buf = '';
  let i = 0;
  let inSingle = false;
  let inDouble = false;
  let inTriggerBody = false;

  const flush = () => {
    const trimmed = buf.trim();
    if (trimmed) statements.push(trimmed);
    buf = '';
    inTriggerBody = false;
  };

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (!inSingle && !inDouble && ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }
    if (!inSingle && !inDouble && ch === '/' && next === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === "'" && !inDouble) {
      buf += ch;
      if (inSingle && next === "'") {
        buf += next;
        i += 2;
        continue;
      }
      inSingle = !inSingle;
      i++;
      continue;
    }
    if (ch === '"' && !inSingle) {
      buf += ch;
      if (inDouble && next === '"') {
        buf += next;
        i += 2;
        continue;
      }
      inDouble = !inDouble;
      i++;
      continue;
    }
    buf += ch;
    if (!inSingle && !inDouble) {
      if (!inTriggerBody && /\bCREATE\s+(?:TEMP\s+|TEMPORARY\s+)?TRIGGER\b/i.test(buf) && /\bBEGIN\s*$/i.test(buf)) {
        inTriggerBody = true;
      }
      if (ch === ';') {
        if (!inTriggerBody || /\bEND\s*;$/i.test(buf)) {
          flush();
        }
      }
    }
    i++;
  }
  const rem = buf.trim();
  if (rem) statements.push(rem);
  return statements;
}
