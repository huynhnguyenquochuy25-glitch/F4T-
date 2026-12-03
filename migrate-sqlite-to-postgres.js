'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { Pool } = require('pg');

const ROOT = __dirname;
loadEnv(path.join(ROOT, '.env'));
const postgresConfig = process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {
  host: process.env.PGHOST || '127.0.0.1', port: Number(process.env.PGPORT || 5432),
  user: process.env.PGUSER || 'postgres', password: process.env.PGPASSWORD || '', database: process.env.PGDATABASE || 'f4t_studio'
};
if (!process.env.DATABASE_URL && !postgresConfig.password) throw new Error('Set PGPASSWORD or DATABASE_URL in .env before migrating.');
const sqlitePath = path.resolve(ROOT, process.env.DATABASE_PATH || path.join('data', 'f4t.sqlite'));
if (!fs.existsSync(sqlitePath)) throw new Error(`SQLite source database was not found: ${sqlitePath}`);

const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
const pool = new Pool({ ...postgresConfig, max: 4, connectionTimeoutMillis: 5000 });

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
function isoOrNow(value) { return value ? new Date(value).toISOString() : new Date().toISOString(); }
function parsePayload(value) { return typeof value === 'string' ? JSON.parse(value) : (value || {}); }

async function migrate() {
  const users = sqlite.prepare('SELECT * FROM users ORDER BY id').all();
  const orders = sqlite.prepare('SELECT * FROM orders ORDER BY created_at').all();
  const client = await pool.connect();
  try {
    await pool.query(fs.readFileSync(path.join(ROOT, 'schema.sql'), 'utf8'));
    await client.query('BEGIN');
    const userIds = new Map();
    for (const user of users) {
      const result = await client.query(`INSERT INTO users(id,email,name,phone,picture,method,password_hash,role,created_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name,phone=EXCLUDED.phone,picture=EXCLUDED.picture,
        method=EXCLUDED.method,password_hash=EXCLUDED.password_hash,role=EXCLUDED.role
        RETURNING id`, [user.id, user.email, user.name || user.email, user.phone || '', user.picture || '', user.method || 'Email', user.password_hash || null, user.role === 'admin' ? 'admin' : 'customer', isoOrNow(user.created_at)]);
      userIds.set(Number(user.id), result.rows[0].id);
    }
    for (const order of orders) {
      const userId = userIds.get(Number(order.user_id));
      if (!userId) throw new Error(`Order ${order.id} references a missing SQLite user (${order.user_id}).`);
      const price = order.price == null ? null : Number(order.price);
      const result = await client.query(`INSERT INTO orders(id,user_id,title,service,package_name,price,payload,status,paid_at,payment_submitted_at,accepted_at,started_at,completed_at,created_at,updated_at)
        VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15)
        ON CONFLICT(id) DO UPDATE SET user_id=EXCLUDED.user_id,title=EXCLUDED.title,service=EXCLUDED.service,package_name=EXCLUDED.package_name,
        price=EXCLUDED.price,payload=EXCLUDED.payload,status=EXCLUDED.status,paid_at=EXCLUDED.paid_at,
        payment_submitted_at=EXCLUDED.payment_submitted_at,accepted_at=EXCLUDED.accepted_at,started_at=EXCLUDED.started_at,
        completed_at=EXCLUDED.completed_at,updated_at=EXCLUDED.updated_at RETURNING id,price,status,paid_at,payment_submitted_at`,
      [order.id, userId, order.title || 'Yêu cầu dịch vụ', order.service || 'Dịch vụ', order.package_name || 'Gói dịch vụ', price, JSON.stringify(parsePayload(order.payload)), order.status || 'pending', order.paid_at, order.payment_submitted_at, order.accepted_at, order.started_at, order.completed_at, isoOrNow(order.created_at), isoOrNow(order.updated_at)]);
      const saved = result.rows[0];
      if (saved.price != null) {
        const paymentStatus = saved.paid_at ? 'verified' : saved.payment_submitted_at ? 'reported' : 'pending';
        await client.query(`INSERT INTO payments(order_id,amount,transfer_reference,status,reported_at,verified_at)
          VALUES($1,$2,$1,$3,$4,$5) ON CONFLICT(order_id) DO UPDATE SET amount=EXCLUDED.amount,
          transfer_reference=EXCLUDED.transfer_reference,status=EXCLUDED.status,reported_at=EXCLUDED.reported_at,verified_at=EXCLUDED.verified_at`,
        [saved.id, saved.price, paymentStatus, saved.payment_submitted_at, saved.paid_at]);
      }
    }
    await client.query(`SELECT setval(pg_get_serial_sequence('users','id'),GREATEST(COALESCE((SELECT MAX(id) FROM users),1),1),EXISTS(SELECT 1 FROM users))`);
    await client.query('COMMIT');
    console.log(`Migration finished: ${users.length} users and ${orders.length} orders copied. Login sessions were intentionally not copied.`);
    console.log(`Original SQLite file remains unchanged: ${sqlitePath}`);
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    throw error;
  } finally { client.release(); }
}

migrate().catch(error => { console.error('SQLite to PostgreSQL migration failed:', error.message); process.exitCode = 1; }).finally(async () => {
  sqlite.close(); await pool.end();
});
