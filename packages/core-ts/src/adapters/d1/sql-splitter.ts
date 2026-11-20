// SQLite statement splitter aware of quotes, comments and CREATE TRIGGER ... BEGIN ... END bodies.
// Ported from sandbox-lab/readiness/sql-splitter.mjs for use by the D1 migration runner.
export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let buf = '';
  let i = 0;
  let inSingle = false;
  let inDouble = false;
  let inTriggerBody = false;
  const flush = () => {
    const t = buf.trim();
    if (t) statements.push(t);
    buf = '';
    inTriggerBody = false;
  };
  while (i < sql.length) {
    const ch = sql[i]!;
    const nx = sql[i + 1];
    if (!inSingle && !inDouble && ch === '-' && nx === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }
    if (!inSingle && !inDouble && ch === '/' && nx === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === "'" && !inDouble) {
      buf += ch;
      if (inSingle && nx === "'") { buf += nx; i += 2; continue; }
      inSingle = !inSingle;
      i++;
      continue;
    }
    if (ch === '"' && !inSingle) {
      buf += ch;
      if (inDouble && nx === '"') { buf += nx; i += 2; continue; }
      inDouble = !inDouble;
      i++;
      continue;
    }
    buf += ch;
    if (!inSingle && !inDouble) {
      if (!inTriggerBody && /\bCREATE\s+(?:TEMP\s+|TEMPORARY\s+)?TRIGGER\b/i.test(buf) && /\bBEGIN\s*$/i.test(buf)) inTriggerBody = true;
      if (ch === ';' && (!inTriggerBody || /\bEND\s*;$/i.test(buf))) flush();
    }
    i++;
  }
  const rem = buf.trim();
  if (rem) statements.push(rem);
  return statements;
}
