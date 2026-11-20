export function sqliteAdapter(raw, architecture) {
  const cache = new Map();
  const prepare = sql => {
    if (architecture !== 'R1') return raw.prepare(sql);
    if (!cache.has(sql)) cache.set(sql, raw.prepare(sql));
    return cache.get(sql);
  };
  return {
    all: async (sql, args = []) => prepare(sql).all(...args),
    get: async (sql, args = []) => prepare(sql).get(...args),
    atomic: async statements => {
      raw.exec('BEGIN IMMEDIATE');
      try { for (const [sql, args] of statements) raw.prepare(sql).run(...args); raw.exec('COMMIT'); }
      catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  };
}
