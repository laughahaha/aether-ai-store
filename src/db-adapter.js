import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function encodeTursoArg(val) {
  if (val === null || val === undefined) return { type: 'null' };
  if (typeof val === 'boolean') return { type: 'integer', value: val ? '1' : '0' };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { type: 'integer', value: String(val) };
    return { type: 'float', value: val };
  }
  return { type: 'text', value: String(val) };
}

function decodeTursoCell(cell) {
  if (!cell || cell.type === 'null') return null;
  if (cell.type === 'integer' || cell.type === 'float') return Number(cell.value);
  if (cell.type === 'blob') return Buffer.from(cell.base64 || '', 'base64');
  return cell.value ?? '';
}

function decodeTursoResult(result) {
  const cols = (result.cols || []).map((c) => c.name);
  const rows = (result.rows || []).map((row) => {
    const obj = {};
    for (let i = 0; i < cols.length; i += 1) {
      obj[cols[i]] = decodeTursoCell(row[i]);
    }
    return obj;
  });
  return {
    rows,
    changes: Number(result.affected_row_count || 0),
    lastInsertRowid: result.last_insert_rowid != null ? Number(result.last_insert_rowid) : 0,
  };
}

class LocalSqliteAdapter {
  constructor(dbPath) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.raw = new DatabaseSync(dbPath);
    this.raw.exec('PRAGMA journal_mode = WAL;');
    this.raw.exec('PRAGMA foreign_keys = ON;');
    this.kind = 'local-sqlite';
  }

  async get(sql, params = []) {
    return this.raw.prepare(sql).get(...params) ?? null;
  }

  async all(sql, params = []) {
    return this.raw.prepare(sql).all(...params);
  }

  async run(sql, params = []) {
    const info = this.raw.prepare(sql).run(...params);
    return {
      changes: Number(info.changes || 0),
      lastInsertRowid: Number(info.lastInsertRowid || 0),
    };
  }

  async exec(sql) {
    this.raw.exec(sql);
  }

  async transaction(fn) {
    this.raw.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn(this);
      this.raw.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.raw.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  close() {
    this.raw.close();
  }
}

class TursoHttpAdapter {
  constructor(databaseUrl, authToken) {
    const normalized = databaseUrl.trim().replace(/^libsql:\/\//i, 'https://').replace(/\/+$/, '');
    this.pipelineUrl = `${normalized}/v2/pipeline`;
    this.authToken = authToken.trim();
    this.kind = 'turso-http';
  }

  async sendPipeline(requests, baton = null, targetUrl = this.pipelineUrl) {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.authToken}`,
      },
      body: JSON.stringify({ baton, requests }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Turso HTTP error ${res.status}: ${text.slice(0, 300)}`);
    }
    const data = await res.json();
    for (const item of data.results || []) {
      if (item.type === 'error') {
        throw new Error(`Turso SQL error: ${item.error?.message || JSON.stringify(item.error)}`);
      }
    }
    return data;
  }

  async executeSingle(sql, params = [], baton = null, targetUrl = this.pipelineUrl, autoClose = true) {
    const reqs = [
      {
        type: 'execute',
        stmt: {
          sql,
          args: params.map(encodeTursoArg),
        },
      },
    ];
    if (autoClose) reqs.push({ type: 'close' });
    const data = await this.sendPipeline(reqs, baton, targetUrl);
    const execResp = data.results?.[0]?.response?.result || {};
    return {
      decoded: decodeTursoResult(execResp),
      baton: data.baton || null,
      baseUrl: data.base_url ? `${data.base_url.replace(/\/+$/, '')}/v2/pipeline` : targetUrl,
    };
  }

  async get(sql, params = []) {
    const { decoded } = await this.executeSingle(sql, params);
    return decoded.rows[0] ?? null;
  }

  async all(sql, params = []) {
    const { decoded } = await this.executeSingle(sql, params);
    return decoded.rows;
  }

  async run(sql, params = []) {
    const { decoded } = await this.executeSingle(sql, params);
    return {
      changes: decoded.changes,
      lastInsertRowid: decoded.lastInsertRowid,
    };
  }

  async exec(sql) {
    // Split multi-statement DDL/PRAGMA cleanly on semicolons outside quotes
    const statements = splitSqlStatements(sql);
    if (statements.length === 0) return;
    const reqs = statements.map((s) => ({
      type: 'execute',
      stmt: { sql: s, args: [] },
    }));
    reqs.push({ type: 'close' });
    await this.sendPipeline(reqs, null);
  }

  async transaction(fn) {
    const open = await this.executeSingle('BEGIN IMMEDIATE', [], null, this.pipelineUrl, false);
    let baton = open.baton;
    const stickyUrl = open.baseUrl;

    const txClient = {
      get: async (sql, params = []) => {
        const res = await this.executeSingle(sql, params, baton, stickyUrl, false);
        baton = res.baton;
        return res.decoded.rows[0] ?? null;
      },
      all: async (sql, params = []) => {
        const res = await this.executeSingle(sql, params, baton, stickyUrl, false);
        baton = res.baton;
        return res.decoded.rows;
      },
      run: async (sql, params = []) => {
        const res = await this.executeSingle(sql, params, baton, stickyUrl, false);
        baton = res.baton;
        return { changes: res.decoded.changes, lastInsertRowid: res.decoded.lastInsertRowid };
      },
    };

    try {
      const result = await fn(txClient);
      await this.executeSingle('COMMIT', [], baton, stickyUrl, true);
      return result;
    } catch (err) {
      try {
        await this.executeSingle('ROLLBACK', [], baton, stickyUrl, true);
      } catch {
        // ignore rollback failure
      }
      throw err;
    }
  }

  close() {
    // stateless HTTP client
  }
}

function splitSqlStatements(sql) {
  const statements = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
    } else if (ch === ';' && !inSingle && !inDouble) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
    } else {
      current += ch;
    }
  }
  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

export function createDbAdapter({ dbPath, tursoUrl, tursoToken }) {
  if (tursoUrl && tursoToken) {
    return new TursoHttpAdapter(tursoUrl, tursoToken);
  }
  return new LocalSqliteAdapter(dbPath);
}
