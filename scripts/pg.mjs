#!/usr/bin/env node
/**
 * إدارة خادم PostgreSQL المحلي (بدون صلاحيات root).
 * يُنشئ عنقود بيانات تحت .pgdata ويشغّله على 127.0.0.1:5433 عبر pg_ctl.
 * الاستخدام: node scripts/pg.mjs start|stop|status
 * في الإنتاج يُستبدل DATABASE_URL بخادم PostgreSQL خارجي ولا يُستخدم هذا السكربت.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(PROJECT, 'node_modules/@embedded-postgres/linux-x64/native/bin');
const DATA_DIR = process.env.PGDATA_DIR || path.join(PROJECT, '.pgdata');
const PORT = Number(process.env.PG_PORT || 5433);
const SUPERUSER = process.env.PG_USER || 'quran';
const DATABASES = ['quran_platform', 'quran_platform_test'];
const HOST = '127.0.0.1';

function run(bin, args, opts = {}) {
  const r = spawnSync(path.join(BIN, bin), args, { encoding: 'utf8', ...opts });
  if (r.error) throw r.error;
  return { code: r.status ?? 1, out: (r.stdout || '') + (r.stderr || '') };
}

function pgReady() {
  const { code } = run('pg_ctl', ['-D', DATA_DIR, 'status']);
  return code === 0;
}

async function canConnect(database) {
  const client = new pg.Client({ host: HOST, port: PORT, user: SUPERUSER, database, connectionTimeoutMillis: 1500 });
  try { await client.connect(); return true; } catch { return false; }
  finally { await client.end().catch(() => {}); }
}

async function waitForReady(timeoutMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await canConnect('postgres')) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

async function ensureDatabases() {
  for (const name of DATABASES) {
    const client = new pg.Client({ host: HOST, port: PORT, user: SUPERUSER, database: 'postgres' });
    await client.connect();
    try {
      const { rows } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
      if (rows.length === 0) {
        await client.query(`CREATE DATABASE "${name}"`);
        console.log(`[pg] created database ${name}`);
      }
    } finally {
      await client.end();
    }
  }
}

async function start() {
  mkdirSync(DATA_DIR, { recursive: true });
  if (!existsSync(path.join(DATA_DIR, 'PG_VERSION'))) {
    console.log('[pg] initializing data dir...');
    const r = run('initdb', ['-D', DATA_DIR, '-U', SUPERUSER, '-E', 'UTF8', '--locale=C', '--auth=trust']);
    if (r.code !== 0) throw new Error('initdb failed: ' + r.out);
  }
  if (!pgReady()) {
    const r = run('pg_ctl', ['-D', DATA_DIR, '-l', path.join(DATA_DIR, 'pg.log'), 'start',
      '-w', '-t', '60', '-o', `-p ${PORT} -c listen_addresses=${HOST}`]);
    if (r.code !== 0) throw new Error('pg_ctl start failed: ' + r.out);
  }
  if (!(await waitForReady())) throw new Error('postgres did not become ready');
  await ensureDatabases();
  console.log(`[pg] ready: postgresql://${SUPERUSER}@${HOST}:${PORT}/quran_platform`);
}

function stop() {
  const r = run('pg_ctl', ['-D', DATA_DIR, '-m', 'fast', 'stop']);
  console.log(r.out.trim() || '[pg] stopped');
}

function status() {
  const r = run('pg_ctl', ['-D', DATA_DIR, 'status']);
  console.log(r.code === 0 ? '[pg] running' : '[pg] not running');
  process.exitCode = r.code;
}

const [cmd] = process.argv.slice(2);
if (cmd === 'start') await start();
else if (cmd === 'stop') stop();
else if (cmd === 'status') status();
else { console.error('usage: node scripts/pg.mjs start|stop|status'); process.exit(2); }
