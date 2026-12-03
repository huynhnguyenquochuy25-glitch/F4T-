'use strict';

// Local PostgreSQL backup runner. Secrets are read from .env and passed to pg_dump
// through the child process environment, never as command-line arguments.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = __dirname;
const ENV_FILE = path.join(ROOT, '.env');

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const at = line.indexOf('=');
    if (at < 1) continue;
    const key = line.slice(0, at).trim();
    let value = line.slice(at + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

function databaseConfig() {
  const connectionString = process.env.BACKUP_DATABASE_URL || process.env.DATABASE_URL;
  if (connectionString) {
    const url = new URL(connectionString);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('The backup database URL must use postgres:// or postgresql://.');
    const host = url.hostname || '127.0.0.1';
    const localHost = ['localhost', '127.0.0.1', '::1'].includes(host.toLowerCase());
    return {
      host,
      port: url.port || '5432',
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.replace(/^\//, '')),
      sslmode: url.searchParams.get('sslmode') || (!localHost ? 'require' : '')
    };
  }
  return {
    host: process.env.PGHOST || '127.0.0.1',
    port: process.env.PGPORT || '5432',
    user: process.env.PGUSER || '',
    password: process.env.PGPASSWORD || '',
    database: process.env.PGDATABASE || '',
    sslmode: process.env.PGSSLMODE || ''
  };
}

function findExecutable(name, configuredPath) {
  const candidates = [];
  if (configuredPath) candidates.push(configuredPath);
  candidates.push(name);
  if (process.platform === 'win32') {
    for (const version of ['18', '17', '16', '15', '14']) {
      candidates.push(path.join('C:\\Program Files\\PostgreSQL', version, 'bin', name + '.exe'));
    }
  }
  for (const candidate of candidates) {
    if (path.isAbsolute(candidate) && fs.existsSync(candidate)) return candidate;
    if (!path.isAbsolute(candidate)) {
      const result = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [candidate], { encoding: 'utf8', windowsHide: true });
      if (result.status === 0 && result.stdout.trim()) return result.stdout.trim().split(/\r?\n/)[0];
    }
  }
  throw new Error(name + ' was not found. Install PostgreSQL command line tools or set ' + (name === 'pg_dump' ? 'PG_DUMP_PATH' : 'PG_RESTORE_PATH') + ' in .env.');
}

function defaultDocumentsDirectory() {
  if (process.platform === 'win32') {
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '[Environment]::GetFolderPath("MyDocuments")'], { encoding: 'utf8', windowsHide: true });
    if (result.status === 0 && result.stdout.trim()) return result.stdout.trim();
  }
  return path.join(os.homedir(), 'Documents');
}

function run(executable, args, env, captureStdout) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { env, windowsHide: true, stdio: ['ignore', captureStdout ? 'pipe' : 'ignore', 'pipe'] });
    let stderr = '';
    let stdout = '';
    child.stderr.on('data', data => { stderr = (stderr + data.toString()).slice(-12000); });
    if (captureStdout) child.stdout.on('data', data => { stdout = (stdout + data.toString()).slice(-12000); });
    child.on('error', reject);
    child.on('close', code => resolve({ code, stderr, stdout }));
  });
}

function log(message) {
  const line = new Date().toISOString() + ' ' + message + os.EOL;
  try { fs.appendFileSync(path.join(BACKUP_DIR, 'backup.log'), line, { encoding: 'utf8' }); } catch {}
  process.stdout.write(line);
}

function redact(value, secrets) {
  let message = String(value || '');
  for (const secret of secrets) if (secret) message = message.replaceAll(secret, '[redacted]');
  return message;
}

function timestamp(date) {
  const parts = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0'),
    String(date.getHours()).padStart(2, '0'), String(date.getMinutes()).padStart(2, '0'), String(date.getSeconds()).padStart(2, '0')];
  return parts.slice(0, 3).join('') + '_' + parts.slice(3).join('');
}

loadEnv(ENV_FILE);
const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || path.join(defaultDocumentsDirectory(), 'F4T Studio Backups'));
const RETENTION_DAYS = Number(process.env.BACKUP_RETENTION_DAYS || 30);

async function main() {
  if (!Number.isInteger(RETENTION_DAYS) || RETENTION_DAYS < 1 || RETENTION_DAYS > 3650) throw new Error('BACKUP_RETENTION_DAYS must be a whole number from 1 to 3650.');
  const db = databaseConfig();
  if (!db.user || !db.database) throw new Error('Set PGUSER and PGDATABASE (or DATABASE_URL) in .env before creating backups.');
  fs.mkdirSync(BACKUP_DIR, { recursive: true });

  const lockPath = path.join(BACKUP_DIR, 'backup.lock');
  let lockFd;
  try {
    try { lockFd = fs.openSync(lockPath, 'wx'); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const age = Date.now() - fs.statSync(lockPath).mtimeMs;
      if (age < 12 * 60 * 60 * 1000) throw new Error('Another backup is already running; the next scheduled run will try again.');
      fs.unlinkSync(lockPath);
      lockFd = fs.openSync(lockPath, 'wx');
    }
    fs.writeFileSync(lockFd, String(process.pid), 'utf8');

    const pgDump = findExecutable('pg_dump', process.env.PG_DUMP_PATH);
    const pgRestore = process.env.PG_RESTORE_PATH && fs.existsSync(process.env.PG_RESTORE_PATH)
      ? process.env.PG_RESTORE_PATH : path.join(path.dirname(pgDump), process.platform === 'win32' ? 'pg_restore.exe' : 'pg_restore');
    if (!fs.existsSync(pgRestore)) throw new Error('pg_restore was not found next to pg_dump. Set PG_RESTORE_PATH in .env.');

    const finalFile = path.join(BACKUP_DIR, 'f4t_studio_' + timestamp(new Date()) + '.dump');
    const tempFile = finalFile + '.partial';
    const childEnv = { ...process.env, PGPASSWORD: db.password };
    if (db.sslmode) childEnv.PGSSLMODE = db.sslmode;
    const args = ['--format=custom', '--compress=6', '--no-password', '--host=' + db.host, '--port=' + db.port,
      '--username=' + db.user, '--dbname=' + db.database, '--file=' + tempFile];
    try {
      log('Backup started for database ' + db.database + ' at ' + db.host + ':' + db.port + '.');
      const dumped = await run(pgDump, args, childEnv, false);
      if (dumped.code !== 0) {
        const safeError = redact(dumped.stderr, [db.password]).trim();
        throw new Error('pg_dump failed' + (safeError ? ': ' + safeError : ' with exit code ' + dumped.code));
      }
      const stat = fs.statSync(tempFile);
      if (!stat.size) throw new Error('pg_dump produced an empty backup file.');
      const checked = await run(pgRestore, ['--list', tempFile], childEnv, true);
      if (checked.code !== 0 || !checked.stdout.trim()) {
        const safeError = redact(checked.stderr, [db.password]).trim();
        throw new Error('Backup verification failed' + (safeError ? ': ' + safeError : '.'));
      }
      fs.renameSync(tempFile, finalFile);

      const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
      for (const entry of fs.readdirSync(BACKUP_DIR, { withFileTypes: true })) {
        if (!entry.isFile() || !/^f4t_studio_\d{8}_\d{6}\.dump$/.test(entry.name)) continue;
        const file = path.join(BACKUP_DIR, entry.name);
        if (fs.statSync(file).mtimeMs < cutoff && file !== finalFile) fs.unlinkSync(file);
      }
      log('Backup verified and saved: ' + finalFile + ' (' + stat.size + ' bytes).');
    } catch (error) {
      try { fs.rmSync(tempFile, { force: true }); } catch {}
      throw error;
    }
  } finally {
    if (lockFd !== undefined) { try { fs.closeSync(lockFd); } catch {} }
    try { fs.rmSync(lockPath, { force: true }); } catch {}
  }
}

main().catch(error => {
  const message = redact(error.message || error, [process.env.PGPASSWORD || '']);
  log('BACKUP FAILED: ' + message);
  process.exitCode = 1;
});
