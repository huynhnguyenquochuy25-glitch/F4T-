'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const ROOT = __dirname;

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line.startsWith('#')) continue;
    const at = line.indexOf('='); if (at < 1) continue;
    const key = line.slice(0, at).trim(); let value = line.slice(at + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnv(path.join(ROOT, '.env'));
if (!process.env.PGPASSWORD) throw new Error('Set PGPASSWORD in .env first.');
const pool = new Pool({
  host: process.env.PGHOST || '127.0.0.1', port: Number(process.env.PGPORT || 5432),
  user: process.env.PGUSER || 'postgres', password: process.env.PGPASSWORD,
  database: 'postgres', max: 1, connectionTimeoutMillis: 5000
});

async function setup() {
  const exists = await pool.query('SELECT 1 FROM pg_database WHERE datname=$1', ['f4t_studio']);
  if (exists.rowCount) console.log('PostgreSQL database f4t_studio already exists.');
  else { await pool.query('CREATE DATABASE f4t_studio'); console.log('Created PostgreSQL database f4t_studio.'); }
}
setup().catch(error => { console.error('Could not create PostgreSQL database:', error.message); process.exitCode = 1; }).finally(() => pool.end());
