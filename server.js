'use strict';

const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { Pool } = require('pg');
const nodemailer = require('nodemailer');
const webpush = require('web-push');
const PRICING = require('./pricing-data.js');

let S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, getSignedUrl;
try {
  ({ S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3'));
  ({ getSignedUrl } = require('@aws-sdk/s3-request-presigner'));
} catch {
  // Optional until `npm install` installs @aws-sdk/client-s3 and @aws-sdk/s3-request-presigner.
}

const ROOT = __dirname;
loadEnv(path.join(ROOT, '.env'));
const PROD = process.env.NODE_ENV === 'production';
const TRUST_PROXY = PROD || String(process.env.TRUST_PROXY || '').toLowerCase() === 'true';
const PORT = Number(process.env.PORT || 3002);
const HOST = process.env.HOST || (PROD ? '0.0.0.0' : '127.0.0.1');
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-only-change-this-session-secret-to-a-long-random-value';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const ADMIN_EMAILS = new Set((process.env.ADMIN_EMAILS || '').split(',').map(normalizeEmail).filter(Boolean));
const BANK = { bankId: process.env.BANK_ID || '', accountNo: process.env.BANK_ACCOUNT_NO || '', accountName: process.env.BANK_ACCOUNT_NAME || '' };
const DATABASE_URL = process.env.DATABASE_URL || '';
const SMTP_HOST = process.env.SMTP_HOST || '';
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_SECURE = String(process.env.SMTP_SECURE || (SMTP_PORT === 465 ? 'true' : 'false')).toLowerCase() === 'true';
const SMTP_USER = process.env.SMTP_USER || '';
const SMTP_PASS = process.env.SMTP_PASS || '';
const MAIL_FROM = process.env.MAIL_FROM || (SMTP_USER ? `F4T Studio <${SMTP_USER}>` : 'F4T Studio');
const APP_BASE_URL = (process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL || 'http://127.0.0.1:5500').replace(/\/+$/, '');
const WEB_ORIGINS = new Set((process.env.WEB_ORIGINS || '').split(',').map(value => value.trim().replace(/\/+$/, '')).filter(Boolean));
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || (ADMIN_EMAILS.size ? `mailto:${[...ADMIN_EMAILS][0]}` : 'mailto:admin@example.com');
const PUSH_ENABLED = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
const R2_ENDPOINT = (process.env.R2_ENDPOINT || '').trim().replace(/\/+$/, '');
const R2_BUCKET = (process.env.R2_BUCKET || '').trim();
const R2_ACCESS_KEY_ID = (process.env.R2_ACCESS_KEY_ID || '').trim();
const R2_SECRET_ACCESS_KEY = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
const R2_CONFIGURED = Boolean(R2_ENDPOINT && R2_BUCKET && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY);
const R2_ENABLED = Boolean(R2_CONFIGURED && S3Client && getSignedUrl);
const MAX_R2_FILE_SIZE_MB = Math.max(1, Math.min(500, Number(process.env.MAX_FILE_SIZE_MB || 50) || 50));
const MAX_PG_FILE_SIZE_MB = Math.max(1, Math.min(50, Number(process.env.MAX_PG_FILE_SIZE_MB || 15) || 15));
const MAX_FILE_SIZE_MB = R2_ENABLED ? MAX_R2_FILE_SIZE_MB : MAX_PG_FILE_SIZE_MB;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const PAYMENT_WEBHOOK_SECRET = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();

function shouldUsePostgresSsl(connectionString) {
  if (!connectionString) return false;
  const flag = String(process.env.PGSSL || '').toLowerCase();
  if (flag === 'false') return false;
  if (flag === 'true') return true;
  try {
    const parsed = new URL(connectionString);
    const sslmode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
    if (sslmode === 'disable') return false;
    if (['require', 'verify-ca', 'verify-full', 'prefer'].includes(sslmode)) return true;
    if (['localhost', '127.0.0.1', '::1'].includes(parsed.hostname)) return false;
    return parsed.hostname.includes('.');
  } catch {
    return PROD;
  }
}

const postgresConfig = DATABASE_URL
  ? { connectionString: DATABASE_URL, ...(shouldUsePostgresSsl(DATABASE_URL) ? { ssl: { rejectUnauthorized: false } } : {}) }
  : {
      host: process.env.PGHOST || '127.0.0.1', port: Number(process.env.PGPORT || 5432),
      user: process.env.PGUSER || 'postgres', password: process.env.PGPASSWORD || '', database: process.env.PGDATABASE || 'f4t_studio'
    };
if ((PROD || require.main === module) && !DATABASE_URL && !postgresConfig.password) throw new Error('Set PGPASSWORD or DATABASE_URL in .env to connect to PostgreSQL.');
if (PROD && (SESSION_SECRET.length < 32 || SESSION_SECRET.startsWith('dev-only') || SESSION_SECRET.startsWith('replace-with'))) throw new Error('Set a strong SESSION_SECRET in .env before production.');
if (PROD) {
  let publicUrl;
  try { publicUrl = new URL(APP_BASE_URL); } catch { throw new Error('Set APP_BASE_URL to the public HTTPS website URL before production.'); }
  if (publicUrl.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1'].includes(publicUrl.hostname)) throw new Error('Production APP_BASE_URL must use the public HTTPS domain.');
  if (!DATABASE_URL) throw new Error('Set DATABASE_URL to the managed production PostgreSQL connection string.');
  if (!GOOGLE_CLIENT_ID || !ADMIN_EMAILS.size) throw new Error('Set GOOGLE_CLIENT_ID and ADMIN_EMAILS before production.');
  if (!(SMTP_HOST && SMTP_USER && SMTP_PASS)) throw new Error('Set SMTP_HOST, SMTP_USER, and SMTP_PASS before production email notifications.');
  if (!(BANK.bankId && BANK.accountNo && BANK.accountName)) throw new Error('Set BANK_ID, BANK_ACCOUNT_NO, and BANK_ACCOUNT_NAME before production payments.');
  for (const origin of WEB_ORIGINS) {
    let parsed;
    try { parsed = new URL(origin); } catch { throw new Error('WEB_ORIGINS contains an invalid origin.'); }
    if (parsed.protocol !== 'https:') throw new Error('Production WEB_ORIGINS entries must use HTTPS.');
  }
}
if (!process.env.SESSION_SECRET) console.warn('WARNING: Set SESSION_SECRET in .env before deploying.');
if (!ADMIN_EMAILS.size) console.warn('WARNING: Admin access is disabled until studio emails are added to ADMIN_EMAILS.');
if (!(SMTP_HOST && SMTP_USER && SMTP_PASS)) console.warn('WARNING: Email notices will stay queued until SMTP_HOST, SMTP_USER, and SMTP_PASS are configured.');
if (Boolean(VAPID_PUBLIC_KEY) !== Boolean(VAPID_PRIVATE_KEY)) console.warn('WARNING: Web Push needs both VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.');
if (!PUSH_ENABLED) console.warn('WARNING: Browser push is disabled until VAPID keys are configured.');
if (R2_CONFIGURED && !(S3Client && getSignedUrl)) console.warn('WARNING: R2 is configured but @aws-sdk/client-s3 / @aws-sdk/s3-request-presigner are not installed. Run npm install.');
if (!R2_ENABLED) console.info(`INFO: File uploads are stored in PostgreSQL (max ${MAX_FILE_SIZE_MB} MB/file) because R2_* is not configured.`);
if (!PAYMENT_WEBHOOK_SECRET) console.warn('WARNING: Auto VietQR webhook verification is disabled until PAYMENT_WEBHOOK_SECRET is configured.');
if (PUSH_ENABLED) webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

const pool = new Pool({ ...postgresConfig, max: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
const r2Client = R2_ENABLED ? new S3Client({
  region: 'auto',
  endpoint: R2_ENDPOINT,
  credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  forcePathStyle: true,
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED'
}) : null;
const mailTransport = SMTP_HOST && SMTP_USER && SMTP_PASS ? nodemailer.createTransport({
  host: SMTP_HOST, port: SMTP_PORT, secure: SMTP_SECURE,
  auth: { user: SMTP_USER, pass: SMTP_PASS },
  connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000
}) : null;
const rates = new Map();
let googleKeysCache = { expires: 0, keys: [] };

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
function normalizeEmail(value) { return String(value || '').trim().toLowerCase(); }
const ORDER_OPTION_LABELS = { rush: 'Làm gấp (+30%)', src: 'Giao file nguồn', rev: 'Sửa thêm 2 lần' };
const DAY_MS = 24 * 60 * 60 * 1000;
function normalizeOrderOptions(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > Object.keys(ORDER_OPTION_LABELS).length) fail(400, 'Tuỳ chọn đơn hàng không hợp lệ.');
  const seen = new Set();
  for (const option of value) {
    if (typeof option !== 'string' || !Object.hasOwn(ORDER_OPTION_LABELS, option) || seen.has(option)) fail(400, 'Tuỳ chọn đơn hàng không hợp lệ.');
    seen.add(option);
  }
  return [...seen];
}
function calculateOrderPrice(service, packageName, optionKeys) {
  if (!Object.hasOwn(PRICING, service)) fail(400, 'Dịch vụ không hợp lệ. Hãy tải lại trang.');
  const packages = PRICING[service];
  if (packages === null) {
    if (packageName !== 'Theo yêu cầu') fail(400, 'Gói dịch vụ không hợp lệ.');
    return null;
  }
  const selected = packages.find(item => item[0] === packageName);
  if (!selected) fail(400, 'Gói dịch vụ không hợp lệ. Hãy chọn lại gói.');
  return Math.round(selected[1] * (optionKeys.includes('rush') ? 1.3 : 1));
}
function parseVietnamSlot(dateValue, timeValue, label) {
  const date = String(dateValue || ''), time = String(timeValue || '');
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeMatch = /^(\d{2}):00$/.exec(time);
  if (!dateMatch || !timeMatch) fail(400, `${label} không hợp lệ.`);
  const year = Number(dateMatch[1]), month = Number(dateMatch[2]), day = Number(dateMatch[3]), hour = Number(timeMatch[1]);
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day || hour < 8 || hour > 20) fail(400, `${label} không hợp lệ.`);
  const dayOrdinal = Math.floor(calendar.getTime() / DAY_MS);
  if (calendar.getUTCDay() === 0) fail(400, 'Không thể đặt lịch vào Chủ nhật.');
  return { date, time, dayOrdinal, timestamp: Date.UTC(year, month - 1, day, hour) - 7 * 60 * 60 * 1000 };
}
function vietnamTodayOrdinal() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const fields = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return Math.floor(Date.UTC(Number(fields.year), Number(fields.month) - 1, Number(fields.day)) / DAY_MS);
}
function validateOrderSchedule(d1, h1, d2, h2, allowPast = false) {
  const start = parseVietnamSlot(d1, h1, 'Thời gian bắt đầu'), due = parseVietnamSlot(d2, h2, 'Hạn giao');
  if (!allowPast && start.timestamp <= Date.now()) fail(400, 'Thời gian bắt đầu đã qua. Hãy chọn giờ khác.');
  if (due.timestamp <= start.timestamp) fail(400, 'Hạn giao phải sau thời điểm bắt đầu.');
  if (!allowPast && start.dayOrdinal > vietnamTodayOrdinal() + 59) fail(400, 'Ngày bắt đầu chỉ được chọn trong vòng 60 ngày tới.');
  if (due.dayOrdinal - start.dayOrdinal > 59) fail(400, 'Hạn giao chỉ được chọn tối đa 59 ngày sau ngày bắt đầu.');
  return { start, due };
}
function publicUser(row) {
  return row ? { id: row.id, email: row.email, name: row.name, phone: row.phone || '', picture: row.picture || '', method: row.method, role: row.role === 'admin' && ADMIN_EMAILS.has(normalizeEmail(row.email)) && row.session_method === 'Google' ? 'admin' : 'customer', created: row.created || row.created_at } : null;
}
function fail(status, message) { const e = new Error(message); e.status = status; throw e; }
function hmac(value) { return crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('base64url'); }
function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function cookieHeader(name, value, maxAge) { return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${PROD ? '; Secure' : ''}`; }
function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
  return out;
}
async function sessionUser(req) {
  const value = parseCookies(req.headers.cookie).f4t_session || '';
  const i = value.lastIndexOf('.'); if (i < 1) return null;
  const sid = value.slice(0, i), sig = value.slice(i + 1); if (!safeEqual(sig, hmac(sid))) return null;
  const tokenHash = crypto.createHash('sha256').update(sid).digest('hex');
  const result = await pool.query(`SELECT u.id,u.email,u.name,u.phone,u.picture,u.method,u.role,u.created_at,
      s.auth_method AS session_method FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.token_hash=$1 AND s.expires_at > $2
        AND (s.auth_method='Google' OR u.email_verified=TRUE)`, [tokenHash, Date.now()]);
  return result.rows[0] || null;
}
async function createSession(res, userId, authMethod) {
  const sid = crypto.randomBytes(32).toString('base64url'); const expires = Date.now() + 7 * 24 * 60 * 60 * 1000;
  await pool.query('INSERT INTO sessions(token_hash,user_id,expires_at,auth_method) VALUES($1,$2,$3,$4)', [crypto.createHash('sha256').update(sid).digest('hex'), userId, expires, authMethod === 'Google' ? 'Google' : 'Email']);
  res.setHeader('Set-Cookie', cookieHeader('f4t_session', `${sid}.${hmac(sid)}`, 7 * 24 * 60 * 60));
}
async function clearSession(req, res) {
  const value = parseCookies(req.headers.cookie).f4t_session || ''; const i = value.lastIndexOf('.');
  if (i > 0 && safeEqual(value.slice(i + 1), hmac(value.slice(0, i)))) {
    await pool.query('DELETE FROM sessions WHERE token_hash=$1', [crypto.createHash('sha256').update(value.slice(0, i)).digest('hex')]);
  }
  res.setHeader('Set-Cookie', cookieHeader('f4t_session', '', 0));
}
function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(body);
}
function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function formatMoney(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? `${amount.toLocaleString('vi-VN', { maximumFractionDigits: 0 })} ₫` : 'Chờ báo giá';
}
async function sendNotificationMail(options) {
  if (!mailTransport) throw new Error('SMTP is not configured.');
  if (!options.to) throw new Error('Email recipient is empty.');
  const result = await mailTransport.sendMail({ from: MAIL_FROM, ...options });
  if (result.rejected && result.rejected.length) throw new Error('SMTP rejected one or more recipients.');
}
async function enqueueEmail(db, dedupeKey, options) {
  if (!options || !options.to) return;
  await db.query('INSERT INTO email_outbox(dedupe_key,payload) VALUES($1,$2::jsonb) ON CONFLICT(dedupe_key) DO NOTHING', [dedupeKey, JSON.stringify(options)]);
}
async function enqueueAdminPush(db, dedupeKey, payload) {
  if (!PUSH_ENABLED || !ADMIN_EMAILS.size) return;
  const sql = "INSERT INTO push_outbox(dedupe_key,endpoint,payload) " +
    "SELECT $1 || ':' || s.endpoint, s.endpoint, $2::jsonb FROM push_subscriptions s " +
    "JOIN users u ON u.id=s.user_id WHERE u.role='admin' AND lower(u.email)=ANY($3::text[]) " +
    "ON CONFLICT(dedupe_key) DO NOTHING";
  await db.query(sql, [dedupeKey, JSON.stringify(payload), [...ADMIN_EMAILS]]);
}
async function claimEmailBatch() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const sql = "WITH picked AS (SELECT id FROM email_outbox WHERE (status='pending' AND next_attempt_at<=NOW()) OR (status='processing' AND locked_at<NOW()-INTERVAL '10 minutes') ORDER BY id LIMIT 5 FOR UPDATE SKIP LOCKED) " +
      "UPDATE email_outbox e SET status='processing',locked_at=NOW(),updated_at=NOW() FROM picked WHERE e.id=picked.id RETURNING e.id,e.payload,e.attempts";
    const result = await client.query(sql);
    await client.query('COMMIT'); return result.rows;
  } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
}
async function claimPushBatch() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const sql = "WITH picked AS (SELECT q.id,s.endpoint,s.p256dh,s.auth FROM push_outbox q JOIN push_subscriptions s ON s.endpoint=q.endpoint " +
      "WHERE (q.status='pending' AND q.next_attempt_at<=NOW()) OR (q.status='processing' AND q.locked_at<NOW()-INTERVAL '10 minutes') " +
      "ORDER BY q.id LIMIT 10 FOR UPDATE OF q SKIP LOCKED), locked AS (UPDATE push_outbox q SET status='processing',locked_at=NOW(),updated_at=NOW() " +
      "FROM picked WHERE q.id=picked.id RETURNING q.id,q.endpoint,q.payload,q.attempts) " +
      "SELECT locked.*,picked.p256dh,picked.auth FROM locked JOIN picked ON picked.id=locked.id";
    const result = await client.query(sql);
    await client.query('COMMIT'); return result.rows;
  } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
}
async function drainEmailOutbox() {
  const rows = await claimEmailBatch();
  await Promise.all(rows.map(async row => {
    try {
      await sendNotificationMail(row.payload);
      await pool.query("UPDATE email_outbox SET status='sent',payload='{}'::jsonb,sent_at=NOW(),locked_at=NULL,last_error='',updated_at=NOW() WHERE id=$1", [row.id]);
      console.info('Email outbox delivered:', row.id);
    } catch (error) {
      const sql = "UPDATE email_outbox SET status='pending',attempts=attempts+1,locked_at=NULL,next_attempt_at=NOW()+make_interval(secs=>LEAST(21600::double precision,30*power(2,LEAST(attempts,10)))),last_error=$2,updated_at=NOW() WHERE id=$1";
      await pool.query(sql, [row.id, String(error.message || error).slice(0,800)]);
      console.error('Email outbox retry scheduled:', row.id, String(error.message || error).slice(0,250));
    }
  }));
}
async function drainPushOutbox() {
  if (!PUSH_ENABLED) return;
  const rows = await claimPushBatch();
  await Promise.all(rows.map(async row => {
    try {
      const sub = { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } };
      await webpush.sendNotification(sub, JSON.stringify(row.payload), { TTL: 86400 });
      await pool.query("UPDATE push_outbox SET status='sent',sent_at=NOW(),locked_at=NULL,last_error='',updated_at=NOW() WHERE id=$1", [row.id]);
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await pool.query('DELETE FROM push_subscriptions WHERE endpoint=$1', [row.endpoint]);
        console.info('Removed expired browser push subscription.'); return;
      }
      const sql = "UPDATE push_outbox SET status='pending',attempts=attempts+1,locked_at=NULL,next_attempt_at=NOW()+make_interval(secs=>LEAST(21600::double precision,30*power(2,LEAST(attempts,10)))),last_error=$2,updated_at=NOW() WHERE id=$1";
      await pool.query(sql, [row.id, String(error.message || error).slice(0,800)]);
      console.error('Push outbox retry scheduled:', row.id, String(error.message || error).slice(0,250));
    }
  }));
}
let emailWorkerBusy = false, pushWorkerBusy = false;
async function runEmailWorker() { if (emailWorkerBusy) return; emailWorkerBusy=true; try { await drainEmailOutbox(); } catch (error) { console.error('Email outbox worker failed:', error.message); } finally { emailWorkerBusy=false; } }
async function runPushWorker() { if (pushWorkerBusy) return; pushWorkerBusy=true; try { await drainPushOutbox(); } catch (error) { console.error('Push outbox worker failed:', error.message); } finally { pushWorkerBusy=false; } }
function notifyAdminsNewOrder(order) {
  const recipients = [...ADMIN_EMAILS];
  if (!recipients.length) return null;
  const rows = [
    ['Mã đơn', order.id], ['Khách hàng', order.customer_name], ['Email khách', order.customer_email],
    ['Công việc', order.title], ['Dịch vụ / gói', `${order.service || ''} · ${order.package_name || ''}`],
    ['Giá', order.price == null ? 'Chờ báo giá riêng' : formatMoney(order.price)],
    ['Thời gian', `${order.payload?.d1 || ''} ${order.payload?.h1 || ''} → ${order.payload?.d2 || ''} ${order.payload?.h2 || ''}`],
    ['Trạng thái', order.status]
  ];
  const details = rows.map(([label, value]) => `<tr><th style="text-align:left;padding:6px 12px 6px 0">${escapeHtml(label)}</th><td style="padding:6px 0">${escapeHtml(value)}</td></tr>`).join('');
  return {
    to: recipients.join(','), subject: `[F4T Studio] Có đơn đặt lịch mới ${order.id}`,
    text: `Có đơn đặt lịch mới.\n${rows.map(([label, value]) => `${label}: ${value}`).join('\n')}\nĐăng nhập trang quản trị F4T Studio để xem và xử lý đơn.`,
    html: `<div style="font-family:Arial,sans-serif;color:#20202a;max-width:620px;margin:auto"><h2>F4T Studio · Có đơn đặt lịch mới</h2><p>Khách hàng vừa gửi một đơn đặt lịch.</p><table>${details}</table><p>Đăng nhập trang quản trị F4T Studio để xem và xử lý đơn.</p></div>`
  };
}
function notifyCustomerOrderCompleted(email, customerName, order) {
  if (!email) return null;
  const title = order.title || 'đơn dịch vụ';
  const subject = `[F4T Studio] Đơn ${order.id} đã hoàn thành`;
  const text = `Chào ${customerName || 'bạn'},\n\nF4T Studio đã hoàn thành đơn ${order.id} (${title}). Cảm ơn bạn đã sử dụng dịch vụ của F4T Studio.`;
  const html = `<div style="font-family:Arial,sans-serif;color:#20202a;max-width:620px;margin:auto"><h2>Đơn hàng đã hoàn thành</h2><p>Chào ${escapeHtml(customerName || 'bạn')},</p><p>F4T Studio đã hoàn thành đơn dịch vụ của bạn.</p><p><b>Mã đơn:</b> ${escapeHtml(order.id)}<br><b>Công việc:</b> ${escapeHtml(title)}</p><p>Cảm ơn bạn đã sử dụng dịch vụ của F4T Studio.</p></div>`;
  return { to: email, subject, text, html };
}
function notifyCustomerOrderQuoted(email, customerName, order, price, note) {
  if (!email) return null;
  const title = order.title || 'đơn dịch vụ';
  const payUrl = `${APP_BASE_URL}/#profile?tab=pay`;
  const noteLine = note ? `\nGhi chú từ studio: ${note}` : '';
  const noteHtml = note ? `<p><b>Ghi chú từ studio:</b> ${escapeHtml(note)}</p>` : '';
  return {
    to: email,
    subject: `[F4T Studio] Đã có báo giá cho đơn ${order.id}`,
    text: `Chào ${customerName || 'bạn'},\n\nF4T Studio đã báo giá cho đơn ${order.id} (${title}): ${formatMoney(price)}.${noteLine}\nVui lòng mở mục Thanh toán để quét mã VietQR:\n${payUrl}`,
    html: `<div style="font-family:Arial,sans-serif;color:#20202a;max-width:620px;margin:auto"><h2>Đã có báo giá đơn hàng</h2><p>Chào ${escapeHtml(customerName || 'bạn')},</p><p>F4T Studio đã gửi báo giá cho yêu cầu của bạn.</p><p><b>Mã đơn:</b> ${escapeHtml(order.id)}<br><b>Công việc:</b> ${escapeHtml(title)}<br><b>Chi phí:</b> ${escapeHtml(formatMoney(price))}</p>${noteHtml}<p><a href="${escapeHtml(payUrl)}" style="display:inline-block;padding:12px 18px;border-radius:9px;background:#8b75ff;color:#fff;text-decoration:none;font-weight:bold">Mở trang thanh toán</a></p></div>`
  };
}
function sendPasswordResetEmail(email, customerName, rawToken) {
  const resetUrl = `${APP_BASE_URL}/#reset?token=${encodeURIComponent(rawToken)}`;
  const greeting = customerName || 'bạn';
  return {
    to: email,
    subject: '[F4T Studio] Đặt lại mật khẩu tài khoản',
    text: `Chào ${greeting},\n\nMở liên kết sau để đặt mật khẩu mới (liên kết hết hạn sau 24 giờ và chỉ dùng được một lần):\n${resetUrl}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
    html: `<div style="font-family:Arial,sans-serif;color:#20202a;max-width:620px;margin:auto"><h2>Đặt lại mật khẩu F4T Studio</h2><p>Chào ${escapeHtml(greeting)},</p><p>Nhấn nút dưới đây để tạo mật khẩu mới. Liên kết có hiệu lực trong 24 giờ và chỉ dùng được một lần.</p><p><a href="${escapeHtml(resetUrl)}" style="display:inline-block;padding:12px 18px;border-radius:9px;background:#8b75ff;color:#fff;text-decoration:none;font-weight:bold">Đặt lại mật khẩu</a></p><p>Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.</p></div>`
  };
}
function sendEmailVerification(email, customerName, rawToken) {
  const verifyUrl = `${APP_BASE_URL}/#verify-email?token=${encodeURIComponent(rawToken)}`;
  const greeting = customerName || 'bạn';
  return {
    to: email,
    subject: '[F4T Studio] Xác minh email tài khoản',
    text: `Chào ${greeting},\n\nMở liên kết sau để xác minh địa chỉ email và kích hoạt tài khoản F4T Studio. Liên kết hết hạn sau 24 giờ và chỉ dùng được một lần:\n${verifyUrl}\n\nNếu bạn không tạo tài khoản này, hãy bỏ qua email.`,
    html: `<div style="font-family:Arial,sans-serif;color:#20202a;max-width:620px;margin:auto"><h2>Xác minh email F4T Studio</h2><p>Chào ${escapeHtml(greeting)},</p><p>Nhấn nút dưới đây để xác minh địa chỉ email và kích hoạt tài khoản. Liên kết có hiệu lực trong 24 giờ và chỉ dùng được một lần.</p><p><a href="${escapeHtml(verifyUrl)}" style="display:inline-block;padding:12px 18px;border-radius:9px;background:#8b75ff;color:#fff;text-decoration:none;font-weight:bold">Xác minh email</a></p><p>Nếu bạn không tạo tài khoản này, hãy bỏ qua email.</p></div>`
  };
}
async function queueEmailVerification(client, account) {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  await client.query('DELETE FROM email_verification_tokens WHERE user_id=$1', [account.id]);
  await client.query('INSERT INTO email_verification_tokens(token_hash,user_id,expires_at) VALUES($1,$2,$3)', [tokenHash, account.id, Date.now() + 24 * 60 * 60_000]);
  await enqueueEmail(client, 'email-verification:' + tokenHash, sendEmailVerification(account.email, account.name, rawToken));
}
async function bodyJson(req) {
  let body = ''; for await (const chunk of req) { body += chunk; if (body.length > 1_000_000) fail(413, 'Yêu cầu quá lớn.'); }
  if (!body) return {}; try { return JSON.parse(body); } catch { fail(400, 'Dữ liệu JSON không hợp lệ.'); }
}
async function bodyBinary(req, maxBytes) {
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > maxBytes) {
    fail(413, `File vượt quá giới hạn ${Math.round(maxBytes / (1024 * 1024))} MB.`);
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      fail(413, `File vượt quá giới hạn ${Math.round(maxBytes / (1024 * 1024))} MB.`);
    }
    chunks.push(buf);
  }
  const combined = Buffer.concat(chunks);
  if (!combined.length) fail(400, 'File rỗng không thể tải lên.');
  return combined;
}
function parseOrderStorageKey(orderId, storageKey) {
  const prefix = `orders/${orderId}/`;
  if (!storageKey || !storageKey.startsWith(prefix) || storageKey.includes('..')) return null;
  const rest = storageKey.slice(prefix.length);
  const slash = rest.indexOf('/');
  if (slash <= 0 || slash === rest.length - 1) return null;
  const kind = rest.slice(0, slash);
  if (!['input', 'draft', 'final'].includes(kind)) return null;
  return { kind };
}
function isAdminUser(user) {
  return Boolean(user && user.role === 'admin' && user.session_method === 'Google' && ADMIN_EMAILS.has(normalizeEmail(user.email)));
}
function requireUser(user) { if (!user) fail(401, 'Vui lòng đăng nhập để tiếp tục.'); }
function requireAdmin(user) { requireUser(user); if (!isAdminUser(user)) fail(403, 'Chỉ thành viên studio đăng nhập bằng Google đã xác minh mới được quản trị.'); }
async function requireOrderAccess(db, orderId, user) {
  const result = await db.query('SELECT * FROM orders WHERE id=$1', [orderId]);
  const order = result.rows[0];
  if (!order) fail(404, 'Đơn không tồn tại.');
  if (isAdminUser(user)) return { order, role: 'admin' };
  if (order.user_id === user.id) return { order, role: 'customer' };
  fail(403, 'Bạn không có quyền truy cập đơn hàng này.');
}
async function createUserNotification(db, userId, orderId, title, body) {
  await db.query('INSERT INTO user_notifications(user_id,order_id,title,body) VALUES($1,$2,$3,$4)', [userId, orderId || null, String(title || '').slice(0, 180), String(body || '').slice(0, 800)]);
}
async function recordOrderStatusChange(db, orderId, fromStatus, toStatus, actorUserId, actorRole, note = '') {
  await db.query(
    `INSERT INTO order_status_history(order_id,from_status,to_status,actor_user_id,actor_role,note)
     VALUES($1,$2,$3,$4,$5,$6)`,
    [orderId, fromStatus || null, toStatus, actorUserId || null, actorRole, String(note || '').slice(0, 500)]
  );
}
function orderPublic(row) {
  if (!row) return null;
  const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
  const iso = value => value ? new Date(value).toISOString() : null;
  const price = row.price == null ? null : Number(row.price);
  const paidMethod = row.payment_method === 'vietqr_auto' ? 'Chuyển khoản VietQR (tự động xác nhận)' : 'Chuyển khoản QR (admin đã xác nhận)';
  return {
    ...payload,
    id: row.id,
    price,
    status: row.status,
    quoteNote: row.quote_note || '',
    cancelReason: row.cancel_reason || '',
    quotedAt: iso(row.quoted_at),
    paid: row.paid_at ? { method: paidMethod, at: iso(row.paid_at), amount: price } : null,
    paymentSubmittedAt: iso(row.payment_submitted_at),
    acceptedAt: iso(row.accepted_at),
    startedAt: iso(row.started_at),
    completedAt: iso(row.completed_at),
    cancelledAt: iso(row.cancelled_at),
    created: iso(row.created_at),
    customerEmail: row.customer_email,
    customerName: row.customer_name
  };
}
function clientIp(req) {
  if (TRUST_PROXY) {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (forwarded) return forwarded;
    const realIp = String(req.headers['x-real-ip'] || '').trim();
    if (realIp) return realIp;
  }
  return req.socket?.remoteAddress || 'unknown';
}
function rateLimit(req, bucket, limit) {
  const key = `${bucket}:${clientIp(req)}`, now = Date.now(); const item = rates.get(key) || { start: now, count: 0 };
  if (now - item.start > 15 * 60_000) { item.start = now; item.count = 0; }
  item.count++; rates.set(key, item); if (item.count > limit) fail(429, 'Thử lại sau ít phút.');
}
function sanitizeFileName(rawName) {
  const base = path.posix.basename(String(rawName || '').replace(/\\/g, '/'));
  const cleaned = base.replace(/[\x00-\x1f<>:"/\\|?*]+/g, '_').replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') return 'file';
  return cleaned.slice(0, 150);
}
function contentDispositionAttachment(fileName) {
  const safe = sanitizeFileName(fileName);
  const asciiFallback = safe.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}
function extractWebhookSecret(req) {
  const auth = String(req.headers.authorization || '').trim();
  if (/^apikey\s+/i.test(auth)) return auth.replace(/^apikey\s+/i, '').trim();
  const secureToken = String(req.headers['secure-token'] || '').trim();
  if (secureToken) return secureToken;
  return '';
}
function verifyWebhookAuth(req) {
  if (!PAYMENT_WEBHOOK_SECRET) fail(503, 'Webhook thanh toán chưa được cấu hình.');
  const provided = extractWebhookSecret(req);
  if (!provided || !safeEqual(provided, PAYMENT_WEBHOOK_SECRET)) fail(401, 'Khóa xác thực webhook không hợp lệ.');
}
function extractOrderCodeFromPayment(content) {
  const match = /(?:^|[^A-Z0-9])(F4T[A-F0-9]{8})(?:[^A-Z0-9]|$)/i.exec(String(content || ''));
  return match ? match[1].toUpperCase() : null;
}
function normalizeWebhookTransactions(body) {
  if (body && Array.isArray(body.data)) return body.data;
  if (body && typeof body === 'object') return [body];
  return [];
}
function hashPassword(password) { const salt = crypto.randomBytes(16); return `scrypt$${salt.toString('base64url')}$${crypto.scryptSync(password, salt, 64).toString('base64url')}`; }
function verifyPassword(password, stored) {
  const [kind, saltText, hashText] = String(stored).split('$'); if (kind !== 'scrypt') return false;
  const expected = Buffer.from(hashText, 'base64url'), actual = crypto.scryptSync(password, Buffer.from(saltText, 'base64url'), expected.length); return safeEqual(actual, expected);
}
function base64urlJson(value) { return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')); }
async function googleKeys() {
  if (googleKeysCache.expires > Date.now()) return googleKeysCache.keys;
  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs'); if (!response.ok) fail(503, 'Không xác minh được Google lúc này.');
  const body = await response.json(); const maxAge = Number((response.headers.get('cache-control') || '').match(/max-age=(\d+)/)?.[1] || 3600);
  googleKeysCache = { keys: body.keys || [], expires: Date.now() + maxAge * 1000 }; return googleKeysCache.keys;
}
async function verifyGoogleCredential(token) {
  const parts = token.split('.'); if (parts.length !== 3) fail(401, 'Thông tin đăng nhập Google không hợp lệ.');
  let header, claims; try { header = base64urlJson(parts[0]); claims = base64urlJson(parts[1]); } catch { fail(401, 'Thông tin đăng nhập Google không hợp lệ.'); }
  if (header.alg !== 'RS256' || !header.kid) fail(401, 'Chữ ký Google không hợp lệ.');
  let jwk = (await googleKeys()).find(key => key.kid === header.kid);
  if (!jwk) { googleKeysCache.expires = 0; jwk = (await googleKeys()).find(key => key.kid === header.kid); if (!jwk) fail(401, 'Không xác minh được chữ ký Google.'); }
  const key = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const valid = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'));
  const now = Math.floor(Date.now() / 1000);
  if (!valid || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) || claims.aud !== GOOGLE_CLIENT_ID || claims.exp < now || claims.iat > now + 60 || String(claims.email_verified) !== 'true') fail(401, 'Không xác minh được tài khoản Google.');
  return claims;
}

async function processWebhookTransaction(tx, defaultProvider) {
  const provider = (tx.transferType !== undefined || tx.transferAmount !== undefined) ? 'sepay' : defaultProvider;
  const externalId = String(tx.id ?? tx.tid ?? tx.referenceCode ?? '').trim().slice(0, 120);
  if (!externalId) fail(400, 'Thiếu mã giao dịch trong webhook.');
  if (tx.transferType != null && String(tx.transferType).toLowerCase() !== 'in') {
    return { externalId, ignored: true, reason: 'outgoing' };
  }
  const amount = Number(tx.transferAmount ?? tx.amount ?? 0);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return { externalId, ignored: true, reason: 'non_positive_amount' };
  }
  const content = String(tx.content || tx.description || tx.code || '').trim().slice(0, 1000);
  const orderId = extractOrderCodeFromPayment(content);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const inserted = await client.query(
      `INSERT INTO payment_webhook_events(provider,external_id,order_id,amount,content,processed,raw_payload)
       VALUES($1,$2,NULL,$3,$4,FALSE,$5::jsonb)
       ON CONFLICT(provider,external_id) DO NOTHING RETURNING id`,
      [provider, externalId, amount, content, JSON.stringify(tx)]
    );
    if (!inserted.rowCount) {
      await client.query('COMMIT');
      return { externalId, orderId, duplicate: true, approved: false };
    }
    const eventId = inserted.rows[0].id;
    let approved = false;
    let matched = false;
    if (orderId) {
      const orderRes = await client.query(
        `SELECT o.*, u.email AS customer_email, u.name AS customer_name
         FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id=$1 FOR UPDATE OF o`,
        [orderId]
      );
      const order = orderRes.rows[0];
      if (order) {
        matched = true;
        await client.query('UPDATE payment_webhook_events SET order_id=$2 WHERE id=$1', [eventId, order.id]);
        if (['awaiting_payment', 'awaiting_review'].includes(order.status) && order.price != null && amount >= Number(order.price)) {
          await client.query(`UPDATE orders SET status='ready',paid_at=NOW(),updated_at=NOW() WHERE id=$1`, [order.id]);
          await recordOrderStatusChange(client, order.id, order.status, 'ready', null, 'system', `Webhook ${provider} xác nhận giao dịch ${externalId}.`);
          await client.query(
            `INSERT INTO payments(order_id,amount,method,status,transfer_reference,verified_at)
             VALUES($1,$2,'vietqr_auto','verified',$3,NOW())
             ON CONFLICT(order_id) DO UPDATE SET amount=EXCLUDED.amount,status='verified',method='vietqr_auto',transfer_reference=EXCLUDED.transfer_reference,verified_at=NOW()`,
            [order.id, amount, externalId]
          );
          await client.query('UPDATE payment_webhook_events SET processed=TRUE WHERE id=$1', [eventId]);
          await createUserNotification(
            client,
            order.user_id,
            order.id,
            `Đã nhận thanh toán đơn ${order.id}`,
            `Hệ thống đã tự động xác nhận chuyển khoản ${formatMoney(amount)} cho đơn "${order.title}". Đơn đang chờ studio tiếp nhận.`
          );
          await enqueueAdminPush(client, 'payment-auto:' + order.id, {
            title: `F4T Studio · Đã nhận tiền ${order.id}`,
            body: `Khách vừa chuyển khoản đủ (${formatMoney(amount)}) · Sẵn sàng nhận đơn "${order.title}"`,
            url: '/#profile?tab=admin',
            tag: 'payment-' + order.id
          });
          approved = true;
        }
      }
    }
    await client.query('COMMIT');
    return { externalId, orderId, matched, approved, duplicate: false };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    throw error;
  } finally {
    client.release();
  }
}

async function api(req, res, url) {
  if (url.pathname === '/api/health' && req.method === 'GET') {
    await pool.query('SELECT 1'); return json(res, 200, { ok: true, service: 'f4t-studio', database: 'postgresql' });
  }
  if (url.pathname === '/api/config' && req.method === 'GET') {
    return json(res, 200, {
      googleClientId: GOOGLE_CLIENT_ID,
      payment: BANK,
      maxFileSizeMb: MAX_FILE_SIZE_MB,
      r2Enabled: R2_ENABLED,
      fileStorageMode: R2_ENABLED ? 'r2' : 'pg'
    });
  }
  if (url.pathname === '/api/push/config' && req.method === 'GET') return json(res, 200, { enabled: PUSH_ENABLED, publicKey: PUSH_ENABLED ? VAPID_PUBLIC_KEY : '' });
  if (url.pathname === '/api/availability' && req.method === 'GET') {
    const activeOrders = await pool.query("SELECT payload FROM orders WHERE status NOT IN ('cancelled','done')");
    const ranges = [];
    for (const row of activeOrders.rows) {
      const p = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
      if (!p || !p.d1 || !p.h1 || !p.d2 || !p.h2) continue;
      try {
        const start = parseVietnamSlot(p.d1, p.h1, 'Lịch hiện có');
        const due = parseVietnamSlot(p.d2, p.h2, 'Hạn giao hiện có');
        ranges.push({ d1: start.date, h1: start.time, d2: due.date, h2: due.time, startMs: start.timestamp, dueMs: due.timestamp });
      } catch {}
    }
    return json(res, 200, { ranges });
  }
  if (url.pathname === '/api/webhooks/payment' && req.method === 'POST') {
    verifyWebhookAuth(req);
    const b = await bodyJson(req);
    const transactions = normalizeWebhookTransactions(b);
    if (!transactions.length) fail(400, 'Không có dữ liệu giao dịch trong webhook.');
    const defaultProvider = req.headers['secure-token'] ? 'casso' : 'sepay';
    const results = [];
    for (const tx of transactions) results.push(await processWebhookTransaction(tx, defaultProvider));
    const first = results[0] || {};
    return json(res, 200, { ok: true, results, approved: Boolean(first.approved), duplicate: Boolean(first.duplicate), orderId: first.orderId || null });
  }
  const user = await sessionUser(req);
  if (url.pathname === '/api/auth/me' && req.method === 'GET') return json(res, 200, { user: publicUser(user) });

  if (url.pathname === '/api/auth/register' && req.method === 'POST') {
    rateLimit(req, 'register', 8);
    const b = await bodyJson(req), email = normalizeEmail(b.email), name = String(b.name || '').trim(), password = String(b.password || '');
    if (!/^\S+@\S+\.\S+$/.test(email)) fail(400, 'Email không hợp lệ.');
    if (name.length < 2 || name.length > 80) fail(400, 'Tên cần từ 2 đến 80 ký tự.');
    if (password.length < 8 || password.length > 200) fail(400, 'Mật khẩu cần ít nhất 8 ký tự.');
    if (ADMIN_EMAILS.has(email)) fail(403, 'Tài khoản thành viên studio phải đăng nhập bằng Google đã xác minh.');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(`INSERT INTO users(email,name,password_hash,role,email_verified)
        VALUES($1,$2,$3,'customer',FALSE) ON CONFLICT(email) DO NOTHING
        RETURNING id,email,name,password_hash,email_verified`, [email, name, hashPassword(password)]);
      let account = inserted.rows[0];
      if (!account) {
        const existing = await client.query('SELECT id,email,name,password_hash,email_verified FROM users WHERE email=$1 FOR UPDATE', [email]);
        account = existing.rows[0];
      }
      if (account && account.password_hash && !account.email_verified) await queueEmailVerification(client, account);
      await client.query('COMMIT');
      return json(res, 202, { ok: true, message: 'Nếu địa chỉ email đủ điều kiện, liên kết xác minh sẽ được gửi. Hãy kiểm tra hộp thư đến và thư rác.' });
    } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
  }
  if (url.pathname === '/api/auth/resend-verification' && req.method === 'POST') {
    rateLimit(req, 'email-verification-resend', 4);
    const b = await bodyJson(req), email = normalizeEmail(b.email);
    if (/^\S+@\S+\.\S+$/.test(email)) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await client.query(`SELECT id,email,name FROM users
          WHERE email=$1 AND password_hash IS NOT NULL AND email_verified=FALSE FOR UPDATE`, [email]);
        if (result.rowCount) await queueEmailVerification(client, result.rows[0]);
        await client.query('COMMIT');
      } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
    }
    return json(res, 200, { ok: true, message: 'Nếu tài khoản cần xác minh, liên kết mới sẽ được gửi đến email đó.' });
  }
  if (url.pathname === '/api/auth/verify-email' && req.method === 'POST') {
    rateLimit(req, 'email-verification-submit', 10);
    const b = await bodyJson(req), rawToken = String(b.token || '');
    if (rawToken.length < 32 || rawToken.length > 200) fail(400, 'Liên kết xác minh không hợp lệ hoặc đã hết hạn.');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex'), client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(`SELECT t.user_id FROM email_verification_tokens t
        JOIN users u ON u.id=t.user_id
        WHERE t.token_hash=$1 AND t.expires_at>$2 AND u.password_hash IS NOT NULL AND u.email_verified=FALSE
        FOR UPDATE OF t,u`, [tokenHash, Date.now()]);
      if (!result.rowCount) { await client.query('ROLLBACK'); fail(400, 'Liên kết xác minh không hợp lệ, đã hết hạn hoặc đã được sử dụng.'); }
      const userId = result.rows[0].user_id;
      await client.query('UPDATE users SET email_verified=TRUE WHERE id=$1', [userId]);
      await client.query('DELETE FROM email_verification_tokens WHERE user_id=$1', [userId]);
      await client.query("DELETE FROM sessions WHERE user_id=$1 AND auth_method='Email'", [userId]);
      await client.query('COMMIT');
      return json(res, 200, { ok: true, message: 'Email đã được xác minh. Bây giờ bạn có thể đăng nhập.' });
    } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
  }
  if (url.pathname === '/api/auth/login' && req.method === 'POST') {
    rateLimit(req, 'login', 12);
    const b = await bodyJson(req), email = normalizeEmail(b.email), password = String(b.password || '');
    if (ADMIN_EMAILS.has(email)) fail(403, 'Tài khoản thành viên studio phải đăng nhập bằng Google đã xác minh.');
    const result = await pool.query('SELECT * FROM users WHERE email=$1', [email]); const row = result.rows[0];
    if (!row || !row.password_hash || !verifyPassword(password, row.password_hash)) fail(401, 'Email hoặc mật khẩu chưa đúng.');
    if (!row.email_verified) return json(res, 403, { error: 'Bạn cần xác minh email trước khi đăng nhập. Hãy kiểm tra thư hoặc gửi lại liên kết.', code: 'EMAIL_NOT_VERIFIED' });
    const updated = await pool.query(`UPDATE users SET role='customer' WHERE id=$1 RETURNING id,email,name,phone,picture,method,role,created_at`, [row.id]);
    await createSession(res, row.id, 'Email'); return json(res, 200, { user: publicUser(updated.rows[0]) });
  }
  if (url.pathname === '/api/auth/google' && req.method === 'POST') {
    rateLimit(req, 'google', 12); if (!GOOGLE_CLIENT_ID) fail(503, 'Chưa cấu hình Google Client ID trên máy chủ.');
    const b = await bodyJson(req), claims = await verifyGoogleCredential(String(b.credential || ''));
    if (claims.aud !== GOOGLE_CLIENT_ID || !claims.email || String(claims.email_verified) !== 'true') fail(401, 'Tài khoản Google chưa được xác minh cho ứng dụng này.');
    const email = normalizeEmail(claims.email), role = ADMIN_EMAILS.has(email) ? 'admin' : 'customer';
    const result = await pool.query(`INSERT INTO users(email,name,picture,method,role,email_verified) VALUES($1,$2,$3,'Google',$4,TRUE)
      ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name,picture=COALESCE(NULLIF(EXCLUDED.picture,''),users.picture),method='Google',role=EXCLUDED.role,
      password_hash=CASE WHEN EXCLUDED.role='admin' THEN NULL ELSE users.password_hash END,email_verified=TRUE
      RETURNING id,email,name,phone,picture,method,role,created_at`, [email, String(claims.name || email.split('@')[0]).slice(0, 80), String(claims.picture || ''), role]);
    const row = result.rows[0]; await createSession(res, row.id, 'Google'); return json(res, 200, { user: publicUser({ ...row, session_method: 'Google' }) });
  }
  if (url.pathname === '/api/auth/logout' && req.method === 'POST') { await clearSession(req, res); return json(res, 200, { ok: true }); }
  if (url.pathname === '/api/auth/profile' && req.method === 'PATCH') {
    requireUser(user); const b = await bodyJson(req), name = String(b.name || '').trim(), phone = String(b.phone || '').trim();
    if (name.length < 2 || name.length > 80) fail(400, 'Tên cần từ 2 đến 80 ký tự.');
    if (phone && !/^[0-9+\s().-]{8,20}$/.test(phone)) fail(400, 'Số điện thoại không hợp lệ.');
    const result = await pool.query('UPDATE users SET name=$1,phone=$2 WHERE id=$3 RETURNING id,email,name,phone,picture,method,role,created_at', [name, phone, user.id]);
    return json(res, 200, { user: publicUser({ ...result.rows[0], session_method: user.session_method }) });
  }
  if (url.pathname === '/api/auth/forgot-password' && req.method === 'POST') {
    rateLimit(req, 'password-reset', 5);
    const b = await bodyJson(req), email = normalizeEmail(b.email);
    if (/^\S+@\S+\.\S+$/.test(email)) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await client.query('SELECT id,email,name FROM users WHERE email=$1 AND password_hash IS NOT NULL AND email_verified=TRUE', [email]);
        const account = result.rows[0];
        if (account) {
          const rawToken = crypto.randomBytes(32).toString('base64url');
          const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
          await client.query('DELETE FROM password_reset_tokens WHERE user_id=$1', [account.id]);
          await client.query('INSERT INTO password_reset_tokens(token_hash,user_id,expires_at) VALUES($1,$2,$3)', [tokenHash, account.id, Date.now() + 24 * 60 * 60_000]);
          await enqueueEmail(client, 'password-reset:' + tokenHash, sendPasswordResetEmail(account.email, account.name, rawToken));
        }
        await client.query('COMMIT');
      } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
    }
    return json(res, 200, { ok: true, message: 'Nếu email có tài khoản phù hợp, hướng dẫn đặt lại mật khẩu sẽ được gửi đến email đó.' });
  }
  if (url.pathname === '/api/auth/reset-password' && req.method === 'POST') {
    rateLimit(req, 'password-reset-submit', 10);
    const b = await bodyJson(req), rawToken = String(b.token || ''), password = String(b.password || '');
    if (rawToken.length < 32 || rawToken.length > 200) fail(400, 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
    if (password.length < 8 || password.length > 200 || !/\d/.test(password) || !/[^A-Za-z0-9\s]/.test(password)) {
      fail(400, 'Mật khẩu cần ít nhất 8 ký tự, có chữ số và ký tự đặc biệt.');
    }
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex'), client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(`SELECT t.user_id FROM password_reset_tokens t
        JOIN users u ON u.id=t.user_id
        WHERE t.token_hash=$1 AND t.expires_at>$2 AND u.password_hash IS NOT NULL
        FOR UPDATE OF t`, [tokenHash, Date.now()]);
      if (!result.rowCount) { await client.query('ROLLBACK'); fail(400, 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.'); }
      const userId = result.rows[0].user_id;
      await client.query('UPDATE users SET password_hash=$1 WHERE id=$2', [hashPassword(password), userId]);
      await client.query('DELETE FROM password_reset_tokens WHERE user_id=$1', [userId]);
      await client.query('DELETE FROM email_verification_tokens WHERE user_id=$1', [userId]);
      await client.query('DELETE FROM sessions WHERE user_id=$1', [userId]);
      await client.query('COMMIT');
      return json(res, 200, { ok: true, message: 'Đặt lại mật khẩu thành công. Hãy đăng nhập lại.' });
    } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
  }

  if (url.pathname === '/api/notifications' && req.method === 'GET') {
    requireUser(user);
    const listRes = await pool.query(
      'SELECT id,order_id,title,body,is_read,created_at FROM user_notifications WHERE user_id=$1 ORDER BY id DESC LIMIT 30',
      [user.id]
    );
    const countRes = await pool.query('SELECT COUNT(*)::int AS unread_count FROM user_notifications WHERE user_id=$1 AND is_read=FALSE', [user.id]);
    return json(res, 200, { notifications: listRes.rows, unreadCount: Number(countRes.rows[0]?.unread_count || 0) });
  }
  if (url.pathname === '/api/notifications/read' && req.method === 'POST') {
    requireUser(user);
    const b = await bodyJson(req);
    if (b.id != null) {
      const notifId = Number(b.id);
      if (!Number.isSafeInteger(notifId) || notifId <= 0) fail(400, 'Mã thông báo không hợp lệ.');
      await pool.query('UPDATE user_notifications SET is_read=TRUE WHERE id=$1 AND user_id=$2', [notifId, user.id]);
    } else {
      await pool.query('UPDATE user_notifications SET is_read=TRUE WHERE user_id=$1 AND is_read=FALSE', [user.id]);
    }
    return json(res, 200, { ok: true });
  }

  if (url.pathname === '/api/orders' && req.method === 'GET') {
    requireUser(user);
    const result = await pool.query(
      `SELECT o.*, p.method AS payment_method
       FROM orders o LEFT JOIN payments p ON p.order_id=o.id
       WHERE o.user_id=$1 ORDER BY o.created_at DESC`,
      [user.id]
    );
    return json(res, 200, { orders: result.rows.map(orderPublic) });
  }
  if (url.pathname === '/api/orders' && req.method === 'POST') {
    requireUser(user);
    const b = await bodyJson(req), title = String(b.title || '').trim(), service = String(b.job || '').trim(), packageName = String(b.pkg || '').trim();
    if (!title || title.length > 160 || !service || service.length > 100 || !packageName || packageName.length > 100) fail(400, 'Thiếu tên công việc, dịch vụ hoặc gói.');
    const optionKeys = normalizeOrderOptions(b.opts), price = calculateOrderPrice(service, packageName, optionKeys);
    if (Object.hasOwn(b, 'price') && b.price !== null && (price === null || !Number.isSafeInteger(Number(b.price)) || Number(b.price) !== price)) fail(409, 'Giá đơn không khớp với bảng giá hiện tại. Hãy tải lại trang và kiểm tra đơn.');
    if (price === null && Object.hasOwn(b, 'price') && b.price !== null) fail(409, 'Đơn cần báo giá không thể có giá cố định.');
    const channel = String(b.contactChannel || ''); if (!['email', 'zalo'].includes(channel)) fail(400, 'Kênh liên hệ không hợp lệ.');
    const contact = String(b.contact || '').trim();
    if (channel === 'email' && !/^\S+@\S+\.\S+$/.test(contact)) fail(400, 'Email liên hệ không hợp lệ.');
    if (channel === 'zalo' && (!/^[0-9+\s().-]{8,20}$/.test(contact) || contact.replace(/\D/g, '').length < 8)) fail(400, 'Số điện thoại liên hệ không hợp lệ.');
    const schedule = validateOrderSchedule(b.d1, b.h1, b.d2, b.h2, Boolean(req.headers['idempotency-key']));
    const idempotencyKey = String(req.headers['idempotency-key'] || '').trim();
    if (idempotencyKey && !/^[A-Za-z0-9_-]{16,128}$/.test(idempotencyKey)) fail(400, 'Khóa yêu cầu không hợp lệ.');
    const id = 'F4T' + crypto.randomBytes(4).toString('hex').toUpperCase();
    const status = price === null ? 'quote' : 'awaiting_payment';
    const payload = { title, job: service, pkg: packageName, price, opts: optionKeys.map(key => ORDER_OPTION_LABELS[key]), desc: String(b.desc || '').slice(0, 5000), d1: schedule.start.date, h1: schedule.start.time, d2: schedule.due.date, h2: schedule.due.time, contact, contactChannel: channel };
    const requestHash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (idempotencyKey) {
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`order:${user.id}:${idempotencyKey}`]);
        const previous = await client.query('SELECT order_id,request_hash FROM order_request_keys WHERE user_id=$1 AND idempotency_key=$2', [user.id, idempotencyKey]);
        if (previous.rowCount) {
          if (previous.rows[0].request_hash !== requestHash) fail(409, 'Khóa yêu cầu này đã được dùng cho nội dung đơn khác. Hãy tải lại biểu mẫu.');
          const existingOrder = await client.query(
            `SELECT o.*,u.email AS customer_email,u.name AS customer_name,p.method AS payment_method
             FROM orders o JOIN users u ON u.id=o.user_id LEFT JOIN payments p ON p.order_id=o.id WHERE o.id=$1`,
            [previous.rows[0].order_id]
          );
          if (!existingOrder.rowCount) fail(409, 'Không tìm thấy đơn đã tạo cho lần gửi trước.');
          await client.query('COMMIT');
          return json(res, 200, { order: orderPublic(existingOrder.rows[0]), idempotentReplay: true });
        }
        validateOrderSchedule(b.d1, b.h1, b.d2, b.h2);
      }
      // Serialize booking creation so two simultaneous requests cannot claim the same start slot.
      await client.query('SELECT pg_advisory_xact_lock(134678916, 1)');
      const activeOrders = await client.query("SELECT id,payload FROM orders WHERE status NOT IN ('cancelled','done')");
      for (const active of activeOrders.rows) {
        const previousPayload = typeof active.payload === 'string' ? JSON.parse(active.payload) : active.payload;
        if (!previousPayload || !previousPayload.d1 || !previousPayload.h1 || !previousPayload.d2 || !previousPayload.h2) continue;
        try {
          const occupiedStart = parseVietnamSlot(previousPayload.d1, previousPayload.h1, 'Lịch hiện có');
          const occupiedDue = parseVietnamSlot(previousPayload.d2, previousPayload.h2, 'Hạn giao hiện có');
          if (occupiedStart.timestamp < schedule.due.timestamp && occupiedDue.timestamp > schedule.start.timestamp) {
            fail(409, 'Khung giờ này bị trùng với một đơn đang hoạt động. Hãy chọn khoảng thời gian khác.');
          }
        } catch (error) { if (error.status === 409) throw error; }
      }
      const result = await client.query(`INSERT INTO orders(id,user_id,title,service,package_name,price,payload,status)
        VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8) RETURNING *`, [id, user.id, title, service, packageName, price, JSON.stringify(payload), status]);
      await recordOrderStatusChange(client, id, null, status, user.id, 'customer', 'Khách tạo đơn.');
      if (idempotencyKey) await client.query('INSERT INTO order_request_keys(user_id,idempotency_key,request_hash,order_id) VALUES($1,$2,$3,$4)', [user.id, idempotencyKey, requestHash, id]);
      await client.query('INSERT INTO order_slot_reservations(order_id,slot_at) VALUES($1,$2)', [id, new Date(schedule.start.timestamp)]);
      if (price !== null) await client.query(`INSERT INTO payments(order_id,amount,transfer_reference) VALUES($1,$2,$1)`, [id, price]);
      const savedOrder = { ...result.rows[0], customer_email: user.email, customer_name: user.name };
      await enqueueEmail(client, 'new-order:' + id, notifyAdminsNewOrder(savedOrder));
      await enqueueAdminPush(client, 'new-order:' + id, { title: 'F4T Studio · Có đơn mới', body: 'Đơn ' + id + ' · ' + title, url: '/#profile?tab=admin', tag: 'order-' + id });
      await client.query('COMMIT');
      return json(res, 201, { order: orderPublic(savedOrder) });
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch {}
      if (error.code === '23505' && error.constraint === 'idx_order_slot_reservations_active_slot') fail(409, 'Khung giờ bắt đầu vừa được đặt. Hãy chọn ngày hoặc giờ khác.');
      throw error;
    } finally { client.release(); }
  }
  const cancelMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/cancel$/);
  if (cancelMatch && req.method === 'POST') {
    requireUser(user); const id = decodeURIComponent(cancelMatch[1]), client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(`UPDATE orders SET status='cancelled',cancelled_at=NOW(),updated_at=NOW()
        WHERE id=$1 AND user_id=$2 AND status IN ('quote','awaiting_payment') RETURNING *`, [id, user.id]);
      if (!result.rowCount) {
        const found = await client.query('SELECT status FROM orders WHERE id=$1 AND user_id=$2', [id, user.id]);
        await client.query('ROLLBACK');
        if (!found.rowCount) fail(404, 'Không tìm thấy đơn này trong tài khoản của bạn.');
        fail(409, 'Đơn này không thể tự hủy. Nếu bạn đã chuyển khoản hoặc studio đang xử lý, hãy liên hệ studio.');
      }
      await recordOrderStatusChange(client, id, result.rows[0].status === 'cancelled' ? (result.rows[0].price == null ? 'quote' : 'awaiting_payment') : null, 'cancelled', user.id, 'customer', 'Khách hủy đơn.');
      await client.query("UPDATE payments SET status='cancelled' WHERE order_id=$1 AND status='pending'", [id]);
      await client.query('UPDATE order_slot_reservations SET active=FALSE WHERE order_id=$1', [id]);
      await client.query('COMMIT');
      return json(res, 200, { order: orderPublic(result.rows[0]), message: 'Đơn đã được hủy.' });
    } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
  }
  const paymentMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/payment-submitted$/);
  if (paymentMatch && req.method === 'POST') {
    requireUser(user); const id = decodeURIComponent(paymentMatch[1]);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(`UPDATE orders SET status='awaiting_review',payment_submitted_at=NOW(),updated_at=NOW()
        WHERE id=$1 AND user_id=$2 AND status='awaiting_payment' RETURNING *`, [id, user.id]);
      if (!result.rowCount) {
        const found = await client.query('SELECT status FROM orders WHERE id=$1 AND user_id=$2', [id, user.id]);
        await client.query('ROLLBACK');
        if (!found.rowCount) fail(404, 'Đơn không tồn tại.'); fail(409, 'Đơn này không còn chờ thanh toán.');
      }
      await client.query(`UPDATE payments SET status='reported',reported_at=NOW() WHERE order_id=$1 AND status='pending'`, [id]);
      await recordOrderStatusChange(client, id, 'awaiting_payment', 'awaiting_review', user.id, 'customer', 'Khách báo đã chuyển khoản.');
      await client.query('COMMIT'); return json(res, 200, { order: orderPublic(result.rows[0]) });
    } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
  }
  const messagesMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/messages$/);
  if (messagesMatch && req.method === 'GET') {
    requireUser(user);
    const id = decodeURIComponent(messagesMatch[1]);
    await requireOrderAccess(pool, id, user);
    const result = await pool.query(
      `SELECT m.id, m.order_id, m.user_id, m.sender_role, m.body, m.created_at, u.name AS sender_name
       FROM order_messages m JOIN users u ON u.id=m.user_id
       WHERE m.order_id=$1 ORDER BY m.id ASC LIMIT 200`,
      [id]
    );
    return json(res, 200, { messages: result.rows });
  }
  if (messagesMatch && req.method === 'POST') {
    requireUser(user);
    const id = decodeURIComponent(messagesMatch[1]);
    const b = await bodyJson(req), body = String(b.body || '').trim();
    if (!body || body.length > 4000) fail(400, 'Nội dung tin nhắn cần từ 1 đến 4.000 ký tự.');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { order, role: senderRole } = await requireOrderAccess(client, id, user);
      const inserted = await client.query(
        'INSERT INTO order_messages(order_id,user_id,sender_role,body) VALUES($1,$2,$3,$4) RETURNING *',
        [order.id, user.id, senderRole, body]
      );
      const message = { ...inserted.rows[0], sender_name: user.name };
      if (senderRole === 'admin') {
        await createUserNotification(
          client,
          order.user_id,
          order.id,
          `Tin nhắn mới về đơn ${order.id}`,
          body.slice(0, 140)
        );
      } else {
        await enqueueAdminPush(client, 'msg:' + message.id, {
          title: `F4T Studio · Tin nhắn mới (${order.id})`,
          body: `${user.name}: ${body.slice(0, 100)}`,
          url: '/#profile?tab=admin',
          tag: 'msg-' + order.id
        });
      }
      await client.query('COMMIT');
      return json(res, 201, { message });
    } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
  }

  const filesPresignMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/files\/presign$/);
  if (filesPresignMatch && req.method === 'POST') {
    requireUser(user);
    const id = decodeURIComponent(filesPresignMatch[1]);
    const b = await bodyJson(req);
    const { order, role: uploaderRole } = await requireOrderAccess(pool, id, user);
    if (order.status === 'cancelled') fail(409, 'Không thể tải file lên đơn đã hủy.');
    const kind = String(b.kind || (uploaderRole === 'admin' ? 'draft' : 'input')).trim();
    if (uploaderRole === 'customer' && kind !== 'input') fail(403, 'Khách hàng chỉ được tải lên tài liệu đầu vào.');
    if (uploaderRole === 'admin' && !['draft', 'final'].includes(kind)) fail(400, 'Loại file admin không hợp lệ.');
    const fileName = sanitizeFileName(b.fileName);
    const fileSize = Number(b.fileSize);
    if (!Number.isSafeInteger(fileSize) || fileSize <= 0 || fileSize > MAX_FILE_SIZE_BYTES) {
      fail(400, `Kích thước file không hợp lệ (tối đa ${MAX_FILE_SIZE_MB} MB).`);
    }
    const mimeType = String(b.mimeType || 'application/octet-stream').trim().slice(0, 120) || 'application/octet-stream';
    const storageKey = `orders/${order.id}/${kind}/${crypto.randomUUID()}-${fileName}`;
    if (R2_ENABLED && r2Client) {
      const command = new PutObjectCommand({ Bucket: R2_BUCKET, Key: storageKey, ContentType: mimeType });
      const uploadUrl = await getSignedUrl(r2Client, command, { expiresIn: 300 });
      return json(res, 200, { storageMode: 'r2', uploadUrl, storageKey, mimeType, fileName, kind, expiresIn: 300 });
    }
    const uploadUrl = `/api/orders/${encodeURIComponent(order.id)}/files/upload?storageKey=${encodeURIComponent(storageKey)}`;
    return json(res, 200, { storageMode: 'pg', uploadUrl, storageKey, mimeType, fileName, kind, expiresIn: 300 });
  }

  const filesUploadMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/files\/upload$/);
  if (filesUploadMatch && req.method === 'PUT') {
    requireUser(user);
    const id = decodeURIComponent(filesUploadMatch[1]);
    const storageKey = String(url.searchParams.get('storageKey') || '').trim();
    const { order, role: uploaderRole } = await requireOrderAccess(pool, id, user);
    if (order.status === 'cancelled') fail(409, 'Không thể tải file lên đơn đã hủy.');
    const parsedKey = parseOrderStorageKey(order.id, storageKey);
    if (!parsedKey) fail(400, 'Khóa lưu trữ file không hợp lệ.');
    if (uploaderRole === 'customer' && parsedKey.kind !== 'input') fail(403, 'Khách hàng chỉ được tải lên tài liệu đầu vào.');
    if (uploaderRole === 'admin' && !['draft', 'final'].includes(parsedKey.kind)) fail(400, 'Loại file admin không hợp lệ.');
    const data = await bodyBinary(req, MAX_FILE_SIZE_BYTES);
    await pool.query(
      `INSERT INTO order_file_blobs(storage_key,order_id,data) VALUES($1,$2,$3)
       ON CONFLICT(storage_key) DO UPDATE SET data=EXCLUDED.data`,
      [storageKey, order.id, data]
    );
    return json(res, 200, { ok: true, storageKey, byteSize: data.length });
  }

  const filesConfirmMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/files\/confirm$/);
  if (filesConfirmMatch && req.method === 'POST') {
    requireUser(user);
    const id = decodeURIComponent(filesConfirmMatch[1]);
    const b = await bodyJson(req);
    const storageKey = String(b.storageKey || '').trim();
    const fileName = sanitizeFileName(b.fileName);
    const fileSize = Number(b.fileSize);
    const mimeType = String(b.mimeType || 'application/octet-stream').trim().slice(0, 120) || 'application/octet-stream';
    const { order, role: uploaderRole } = await requireOrderAccess(pool, id, user);
    const kind = String(b.kind || (uploaderRole === 'admin' ? 'draft' : 'input')).trim();
    if (uploaderRole === 'customer' && kind !== 'input') fail(403, 'Khách hàng chỉ được gửi tài liệu đầu vào.');
    if (uploaderRole === 'admin' && !['draft', 'final'].includes(kind)) fail(400, 'Loại file admin không hợp lệ.');
    if (!storageKey.startsWith(`orders/${order.id}/${kind}/`) || storageKey.includes('..')) fail(400, 'Khóa lưu trữ file không hợp lệ.');
    if (!Number.isSafeInteger(fileSize) || fileSize <= 0 || fileSize > MAX_FILE_SIZE_BYTES) {
      fail(400, `Kích thước file không hợp lệ (tối đa ${MAX_FILE_SIZE_MB} MB).`);
    }
    let verifiedSize = fileSize;
    if (R2_ENABLED && r2Client) {
      let head;
      try {
        head = await r2Client.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: storageKey }));
      } catch {
        fail(400, 'Chưa tìm thấy file trên máy chủ lưu trữ. Hãy thử tải lên lại.');
      }
      verifiedSize = Number(head?.ContentLength || fileSize);
    } else {
      const blobCheck = await pool.query(
        'SELECT octet_length(data)::bigint AS byte_size FROM order_file_blobs WHERE storage_key=$1 AND order_id=$2',
        [storageKey, order.id]
      );
      if (!blobCheck.rowCount) fail(400, 'Chưa tìm thấy dữ liệu file đã tải lên. Hãy thử tải lại.');
      verifiedSize = Number(blobCheck.rows[0].byte_size);
    }
    if (!Number.isFinite(verifiedSize) || verifiedSize <= 0 || verifiedSize > MAX_FILE_SIZE_BYTES) {
      fail(400, `File vượt quá giới hạn ${MAX_FILE_SIZE_MB} MB.`);
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        `INSERT INTO order_files(order_id,uploaded_by,uploader_role,kind,file_name,file_size,mime_type,storage_key)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [order.id, user.id, uploaderRole, kind, fileName, verifiedSize, mimeType, storageKey]
      );
      if (uploaderRole === 'admin') {
        const label = kind === 'final' ? 'Thành phẩm' : 'Bản nháp';
        await createUserNotification(
          client,
          order.user_id,
          order.id,
          `Có file ${label.toLowerCase()} cho đơn ${order.id}`,
          `Studio vừa tải lên ${label.toLowerCase()}: ${fileName}`
        );
      }
      await client.query('COMMIT');
      return json(res, 201, { file: { ...inserted.rows[0], uploader_name: user.name } });
    } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
  }

  const fileDownloadMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/files\/(\d+)\/download$/);
  if (fileDownloadMatch && req.method === 'GET') {
    requireUser(user);
    const id = decodeURIComponent(fileDownloadMatch[1]);
    const fileId = Number(fileDownloadMatch[2]);
    await requireOrderAccess(pool, id, user);
    const result = await pool.query(
      `SELECT f.file_name, f.mime_type, b.data
       FROM order_files f JOIN order_file_blobs b ON b.storage_key=f.storage_key
       WHERE f.order_id=$1 AND f.id=$2`,
      [id, fileId]
    );
    const row = result.rows[0];
    if (!row) fail(404, 'Không tìm thấy tệp tin này.');
    const data = Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data);
    res.writeHead(200, {
      'Content-Type': row.mime_type || 'application/octet-stream',
      'Content-Length': data.length,
      'Content-Disposition': contentDispositionAttachment(row.file_name),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    return res.end(data);
  }

  const filesListMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/files$/);
  if (filesListMatch && req.method === 'GET') {
    requireUser(user);
    const id = decodeURIComponent(filesListMatch[1]);
    await requireOrderAccess(pool, id, user);
    const result = await pool.query(
      `SELECT f.*, u.name AS uploader_name,
         EXISTS (SELECT 1 FROM order_file_blobs b WHERE b.storage_key=f.storage_key) AS has_pg_blob
       FROM order_files f JOIN users u ON u.id=f.uploaded_by
       WHERE f.order_id=$1 ORDER BY f.created_at DESC, f.id DESC`,
      [id]
    );
    const filesWithUrls = await Promise.all(result.rows.map(async row => {
      let downloadUrl = null;
      if (row.has_pg_blob) {
        downloadUrl = `/api/orders/${encodeURIComponent(row.order_id)}/files/${encodeURIComponent(row.id)}/download`;
      } else if (R2_ENABLED && r2Client) {
        downloadUrl = await getSignedUrl(
          r2Client,
          new GetObjectCommand({
            Bucket: R2_BUCKET,
            Key: row.storage_key,
            ResponseContentDisposition: contentDispositionAttachment(row.file_name)
          }),
          { expiresIn: 600 }
        );
      }
      return {
        id: row.id,
        order_id: row.order_id,
        uploader_role: row.uploader_role,
        uploader_name: row.uploader_name,
        kind: row.kind,
        file_name: row.file_name,
        file_size: Number(row.file_size),
        mime_type: row.mime_type,
        created_at: row.created_at,
        downloadUrl
      };
    }));
    return json(res, 200, { files: filesWithUrls });
  }

  if (url.pathname === '/api/admin/orders' && req.method === 'GET') {
    requireAdmin(user); const status = url.searchParams.get('status') || '', q = (url.searchParams.get('q') || '').trim().slice(0, 160);
    const due = url.searchParams.get('due') || '';
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) fail(400, 'Ngày hạn giao không hợp lệ.');
    const page = Math.max(1, Math.min(100000, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1));
    const pageSize = Math.max(5, Math.min(100, Number.parseInt(url.searchParams.get('pageSize') || '20', 10) || 20));
    const offset = (page - 1) * pageSize;
    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total FROM orders o JOIN users u ON u.id=o.user_id
       WHERE ($1='' OR o.status=$1) AND ($2='' OR CONCAT_WS(' ',o.id,o.title,u.email,u.name,o.service) ILIKE $3)
         AND ($4='' OR o.payload->>'d2'=$4)`,
      [status, q, `%${q}%`, due]
    );
    const statusCountsResult = await pool.query(
      `SELECT COUNT(*) FILTER (WHERE o.status='quote')::int AS quote,
              COUNT(*) FILTER (WHERE o.status='awaiting_payment')::int AS awaiting_payment,
              COUNT(*) FILTER (WHERE o.status='awaiting_review')::int AS awaiting_review,
              COUNT(*) FILTER (WHERE o.status='ready')::int AS ready,
              COUNT(*) FILTER (WHERE o.status='accepted')::int AS accepted,
              COUNT(*) FILTER (WHERE o.status='in_progress')::int AS in_progress,
              COUNT(*) FILTER (WHERE o.status='done')::int AS done,
              COUNT(*) FILTER (WHERE o.status='cancelled')::int AS cancelled
       FROM orders o JOIN users u ON u.id=o.user_id
       WHERE ($1='' OR CONCAT_WS(' ',o.id,o.title,u.email,u.name,o.service) ILIKE $2)
         AND ($3='' OR o.payload->>'d2'=$3)`,
      [q, `%${q}%`, due]
    );
    const result = await pool.query(
      `SELECT o.*, u.email AS customer_email, u.name AS customer_name, p.method AS payment_method
       FROM orders o
       JOIN users u ON u.id=o.user_id
       LEFT JOIN payments p ON p.order_id=o.id
       WHERE ($1='' OR o.status=$1) AND ($2='' OR CONCAT_WS(' ',o.id,o.title,u.email,u.name,o.service) ILIKE $3)
         AND ($6='' OR o.payload->>'d2'=$6)
       ORDER BY o.created_at DESC,o.id DESC LIMIT $4 OFFSET $5`,
      [status, q, `%${q}%`, pageSize, offset, due]
    );
    const total = Number(countResult.rows[0]?.total || 0);
    return json(res, 200, { orders: result.rows.map(orderPublic), page, pageSize, total, pageCount: Math.ceil(total / pageSize), statusCounts: statusCountsResult.rows[0] || {} });
  }
  const auditMatch = url.pathname.match(/^\/api\/admin\/orders\/([^/]+)\/history$/);
  if (auditMatch && req.method === 'GET') {
    requireAdmin(user);
    const result = await pool.query(`SELECT from_status,to_status,actor_role,note,created_at
      FROM order_status_history WHERE order_id=$1 ORDER BY id ASC LIMIT 200`, [decodeURIComponent(auditMatch[1])]);
    return json(res, 200, { history: result.rows });
  }
  if (url.pathname === '/api/admin/notifications/status' && req.method === 'GET') {
    requireAdmin(user);
    const result = await pool.query("SELECT (SELECT COUNT(*) FROM email_outbox WHERE status IN ('pending','processing')) AS email_pending, (SELECT COUNT(*) FROM email_outbox WHERE attempts>0 AND status='pending') AS email_retrying, (SELECT MIN(next_attempt_at) FROM email_outbox WHERE status='pending') AS email_next_retry, (SELECT MAX(updated_at) FROM email_outbox WHERE last_error<>'') AS email_last_failure, (SELECT COUNT(*) FROM push_subscriptions s JOIN users u ON u.id=s.user_id WHERE u.role='admin' AND lower(u.email)=ANY($1::text[])) AS admin_push_subscriptions, (SELECT COUNT(*) FROM push_outbox WHERE status IN ('pending','processing')) AS push_pending", [[...ADMIN_EMAILS]]);
    return json(res, 200, { emailConfigured: Boolean(mailTransport), pushEnabled: PUSH_ENABLED, ...result.rows[0] });
  }
  if (url.pathname === '/api/admin/notifications/retry' && req.method === 'POST') {
    requireAdmin(user);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const email = await client.query("UPDATE email_outbox SET next_attempt_at=NOW(),updated_at=NOW() WHERE status='pending' AND attempts>0");
      const push = await client.query("UPDATE push_outbox SET next_attempt_at=NOW(),updated_at=NOW() WHERE status='pending' AND attempts>0");
      await client.query('COMMIT');
      void runEmailWorker(); void runPushWorker();
      return json(res, 200, { email: email.rowCount, push: push.rowCount });
    } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
  }
  if (url.pathname === '/api/admin/diagnostics' && req.method === 'GET') {
    requireAdmin(user);
    const result = await pool.query(`SELECT
      (SELECT COUNT(*)::int FROM payment_webhook_events WHERE processed=FALSE AND created_at>NOW()-INTERVAL '24 hours') AS unmatched_payments_24h,
      (SELECT COUNT(*)::int FROM email_outbox WHERE status='pending' AND attempts>0) AS email_retries,
      (SELECT COUNT(*)::int FROM push_outbox WHERE status='pending' AND attempts>0) AS push_retries`);
    return json(res, 200, { database: 'ok', webhookConfigured: Boolean(PAYMENT_WEBHOOK_SECRET), storage: R2_ENABLED ? 'r2' : 'postgresql', ...result.rows[0] });
  }
  if (url.pathname === '/api/admin/push-subscriptions' && req.method === 'POST') {
    requireAdmin(user); if (!PUSH_ENABLED) fail(503, 'Thông báo đẩy chưa được cấu hình trên máy chủ.');
    const b = await bodyJson(req), sub = b.subscription || {}, endpoint = String(sub.endpoint || ''), keys = sub.keys || {};
    let endpointUrl; try { endpointUrl = new URL(endpoint); } catch { fail(400, 'Đăng ký trình duyệt không hợp lệ.'); }
    if (endpointUrl.protocol !== 'https:' || endpoint.length > 3000 || String(keys.p256dh || '').length < 20 || String(keys.auth || '').length < 10) fail(400, 'Đăng ký trình duyệt không hợp lệ.');
    await pool.query("INSERT INTO push_subscriptions(endpoint,user_id,p256dh,auth) VALUES($1,$2,$3,$4) ON CONFLICT(endpoint) DO UPDATE SET user_id=EXCLUDED.user_id,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth,updated_at=NOW()", [endpoint,user.id,String(keys.p256dh),String(keys.auth)]);
    return json(res, 201, { ok: true });
  }
  if (url.pathname === '/api/admin/push-subscriptions/remove' && req.method === 'POST') {
    requireAdmin(user); const b = await bodyJson(req), endpoint = String(b.endpoint || '').slice(0,3000);
    await pool.query('DELETE FROM push_subscriptions WHERE endpoint=$1 AND user_id=$2', [endpoint,user.id]);
    return json(res, 200, { ok: true });
  }
  const quoteMatch = url.pathname.match(/^\/api\/admin\/orders\/([^/]+)\/quote$/);
  if (quoteMatch && req.method === 'POST') {
    requireAdmin(user);
    const id = decodeURIComponent(quoteMatch[1]), b = await bodyJson(req);
    const price = Number(b.price), note = String(b.note || '').trim().slice(0, 1000);
    if (!Number.isSafeInteger(price) || price <= 0 || price > 1_000_000_000) fail(400, 'Giá báo phải là số nguyên dương hợp lệ (VNĐ).');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(
        `SELECT o.*, u.email AS customer_email, u.name AS customer_name
         FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id=$1 FOR UPDATE OF o`,
        [id]
      );
      const existing = found.rows[0];
      if (!existing) { await client.query('ROLLBACK'); fail(404, 'Đơn không tồn tại.'); }
      if (existing.status !== 'quote') { await client.query('ROLLBACK'); fail(409, 'Chỉ báo giá được cho đơn đang ở trạng thái chờ báo giá.'); }
      const updated = await client.query(
        `UPDATE orders SET price=$1,quote_note=$2,quoted_at=NOW(),status='awaiting_payment',updated_at=NOW()
         WHERE id=$3 RETURNING *`,
        [price, note, id]
      );
      await recordOrderStatusChange(client, id, 'quote', 'awaiting_payment', user.id, 'admin', 'Studio gửi báo giá.');
      await client.query(
        `INSERT INTO payments(order_id,amount,method,status,transfer_reference)
         VALUES($1,$2,'vietqr_transfer','pending',$1)
         ON CONFLICT(order_id) DO UPDATE SET amount=EXCLUDED.amount,status='pending',method='vietqr_transfer',transfer_reference=$1`,
        [id, price]
      );
      await createUserNotification(
        client,
        existing.user_id,
        id,
        `Đã có báo giá đơn ${id}`,
        `Studio đã báo giá ${formatMoney(price)} cho đơn "${existing.title}".${note ? ' Ghi chú: ' + note : ''} Hãy vào mục Thanh toán để quét QR.`
      );
      await enqueueEmail(client, `quote-order:${id}:${price}`, notifyCustomerOrderQuoted(existing.customer_email, existing.customer_name, updated.rows[0], price, note));
      await client.query('COMMIT');
      return json(res, 200, { order: orderPublic({ ...updated.rows[0], customer_email: existing.customer_email, customer_name: existing.customer_name }) });
    } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
  }

  const adminCancelMatch = url.pathname.match(/^\/api\/admin\/orders\/([^/]+)\/cancel$/);
  if (adminCancelMatch && req.method === 'POST') {
    requireAdmin(user);
    const id = decodeURIComponent(adminCancelMatch[1]), b = await bodyJson(req);
    const reason = String(b.reason || '').trim().slice(0, 500);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(
        `SELECT o.*, u.email AS customer_email, u.name AS customer_name
         FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id=$1 FOR UPDATE OF o`,
        [id]
      );
      const existing = found.rows[0];
      if (!existing) { await client.query('ROLLBACK'); fail(404, 'Đơn không tồn tại.'); }
      if (existing.status === 'done' || existing.status === 'cancelled') {
        await client.query('ROLLBACK'); fail(409, 'Không thể hủy đơn đã hoàn thành hoặc đã hủy.');
      }
      const updated = await client.query(
        `UPDATE orders SET status='cancelled',cancel_reason=$2,cancelled_at=NOW(),updated_at=NOW()
         WHERE id=$1 RETURNING *`,
        [id, reason]
      );
      await recordOrderStatusChange(client, id, existing.status, 'cancelled', user.id, 'admin', reason);
      await client.query("UPDATE payments SET status='cancelled' WHERE order_id=$1 AND status IN ('pending','reported')", [id]);
      await client.query('UPDATE order_slot_reservations SET active=FALSE WHERE order_id=$1', [id]);
      await createUserNotification(
        client,
        existing.user_id,
        id,
        `Đơn ${id} đã được hủy`,
        `Đơn "${existing.title}" đã bị hủy bởi studio.${reason ? ' Lý do: ' + reason : ''}`
      );
      await client.query('COMMIT');
      return json(res, 200, { order: orderPublic({ ...updated.rows[0], customer_email: existing.customer_email, customer_name: existing.customer_name }) });
    } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
  }

  const transitionMatch = url.pathname.match(/^\/api\/admin\/orders\/([^/]+)\/transition$/);
  if (transitionMatch && req.method === 'POST') {
    requireAdmin(user); const b = await bodyJson(req), next = String(b.status || ''), id = decodeURIComponent(transitionMatch[1]);
    const allowed = { ready: 'awaiting_review', accepted: 'ready', in_progress: 'accepted', done: 'in_progress' }; const expected = allowed[next];
    if (!expected) fail(400, 'Trạng thái đơn không hợp lệ.');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(`UPDATE orders SET status=$1,updated_at=NOW(),
        paid_at=CASE WHEN $1='ready' THEN NOW() ELSE paid_at END,
        accepted_at=CASE WHEN $1='accepted' THEN NOW() ELSE accepted_at END,
        started_at=CASE WHEN $1='in_progress' THEN NOW() ELSE started_at END,
        completed_at=CASE WHEN $1='done' THEN NOW() ELSE completed_at END
        WHERE id=$2 AND status=$3 RETURNING *`, [next, id, expected]);
      if (!result.rowCount) {
        const found = await client.query('SELECT id FROM orders WHERE id=$1', [id]); await client.query('ROLLBACK');
        if (!found.rowCount) fail(404, 'Đơn không tồn tại.'); fail(409, 'Trạng thái đơn vừa thay đổi. Tải lại bảng quản trị.');
      }
      await recordOrderStatusChange(client, id, expected, next, user.id, 'admin');
      const customerRow = (await client.query('SELECT u.id,u.email,u.name FROM users u JOIN orders o ON o.user_id=u.id WHERE o.id=$1', [id])).rows[0];
      if (next === 'ready') await client.query(`UPDATE payments SET status='verified',verified_at=NOW() WHERE order_id=$1`, [id]);
      if (next === 'done') await client.query('UPDATE order_slot_reservations SET active=FALSE WHERE order_id=$1', [id]);
      if (next === 'done' && customerRow) await enqueueEmail(client, 'completed-order:' + id, notifyCustomerOrderCompleted(customerRow.email, customerRow.name, result.rows[0]));
      if (customerRow) {
        const notifText = {
          ready: [`Thanh toán đơn ${id} đã được duyệt`, `Admin đã xác nhận thanh toán cho đơn "${result.rows[0].title}".`],
          accepted: [`Studio đã nhận đơn ${id}`, `Đơn "${result.rows[0].title}" đã được tiếp nhận.`],
          in_progress: [`Đơn ${id} đang được thực hiện`, `Studio đã bắt đầu thực hiện đơn "${result.rows[0].title}".`],
          done: [`Đơn ${id} đã hoàn thành`, `Đơn "${result.rows[0].title}" đã hoàn thành. Hãy vào Lịch sử để kiểm tra và tải thành phẩm.`]
        }[next];
        if (notifText) await createUserNotification(client, customerRow.id, id, notifText[0], notifText[1]);
      }
      await client.query('COMMIT');
      return json(res, 200, { order: orderPublic(result.rows[0]) });
    } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; } finally { client.release(); }
  }
  fail(404, 'Không tìm thấy API này.');
}

const files = { '/': ['index.html', 'text/html; charset=utf-8'], '/index.html': ['index.html', 'text/html; charset=utf-8'], '/privacy.html': ['privacy.html', 'text/html; charset=utf-8'], '/terms.html': ['terms.html', 'text/html; charset=utf-8'], '/script.js': ['script.js', 'text/javascript; charset=utf-8'], '/pricing-data.js': ['pricing-data.js', 'text/javascript; charset=utf-8'], '/chatbot.js': ['chatbot.js', 'text/javascript; charset=utf-8'], '/google-config.js': ['google-config.js', 'text/javascript; charset=utf-8'], '/service-worker.js': ['service-worker.js', 'text/javascript; charset=utf-8'], '/style.css': ['style.css', 'text/css; charset=utf-8'], '/assets/bank-qr.png': ['assets/bank-qr.png', 'image/png'] };
files['/hero-carousel.js'] = ['hero-carousel.js', 'text/javascript; charset=utf-8'];
for (const name of ['banner', 'services', 'pricing', 'deadlines', 'support']) {
  const asset = `f4t-studio-${name}.png`;
  files[`/assets/${asset}`] = [`assets/${asset}`, 'image/png'];
}
function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (WEB_ORIGINS.has(origin.replace(/\/+$/, ''))) return true;
  if (PROD) return false;
  try { const parsed = new URL(origin); return parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'); } catch { return false; }
}
const server = http.createServer(async (req, res) => {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();
  res.setHeader('X-Request-Id', requestId);
  res.on('finish', () => {
    if (req.method !== 'GET' || res.statusCode >= 500) {
      const orderId = /\/orders\/(F4T[A-F0-9]{8})(?:\/|$)/i.exec(req.url || '')?.[1] || null;
      console.info(JSON.stringify({ event: 'http_request', requestId, method: req.method, status: res.statusCode, durationMs: Date.now() - startedAt, orderId }));
    }
  });
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin'); res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  if (PROD) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()'); const origin = req.headers.origin;
  if (isAllowedOrigin(origin)) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Access-Control-Allow-Credentials', 'true'); res.setHeader('Vary', 'Origin'); }
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (req.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      if (!isAllowedOrigin(origin)) { res.writeHead(403); return res.end(); }
      res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key', 'Access-Control-Max-Age': '600' }); return res.end();
    }
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    const file = files[url.pathname]; if (!file || (req.method !== 'GET' && req.method !== 'HEAD')) { res.writeHead(404); return res.end('Not found'); }
    const contents = fs.readFileSync(path.join(ROOT, file[0]));
    res.writeHead(200, { 'Content-Type': file[1], 'Content-Length': contents.length, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' }); return res.end(req.method === 'HEAD' ? undefined : contents);
  } catch (error) {
    if (res.headersSent) return res.destroy(); const status = error.status || 500;
    if (status >= 500) console.error(JSON.stringify({ event: 'request_error', requestId, code: String(error.code || error.name || 'Error').slice(0, 80) }));
    return json(res, status, { error: status >= 500 ? 'Máy chủ gặp lỗi. Vui lòng thử lại.' : error.message, requestId });
  }
});

let cleanupTimer, emailOutboxTimer, pushOutboxTimer;
async function start() {
  const schema = fs.readFileSync(path.join(ROOT, 'schema.sql'), 'utf8');
  await pool.query(schema);
  emailOutboxTimer = setInterval(runEmailWorker, 5000).unref();
  pushOutboxTimer = setInterval(runPushWorker, 5000).unref();
  void runEmailWorker(); void runPushWorker();
  cleanupTimer = setInterval(() => {
    pool.query('DELETE FROM sessions WHERE expires_at < $1', [Date.now()]).catch(error => console.error('Session cleanup failed:', error.message));
    pool.query('DELETE FROM password_reset_tokens WHERE expires_at < $1', [Date.now()]).catch(error => console.error('Password reset token cleanup failed:', error.message));
    pool.query('DELETE FROM email_verification_tokens WHERE expires_at < $1', [Date.now()]).catch(error => console.error('Email verification token cleanup failed:', error.message));
    pool.query("DELETE FROM email_outbox WHERE status='sent' AND sent_at<NOW()-INTERVAL '90 days'").catch(error => console.error('Email outbox cleanup failed:', error.message));
    pool.query("DELETE FROM push_outbox WHERE status='sent' AND sent_at<NOW()-INTERVAL '90 days'").catch(error => console.error('Push outbox cleanup failed:', error.message));
    pool.query("DELETE FROM order_file_blobs b WHERE b.created_at < NOW() - INTERVAL '2 hours' AND NOT EXISTS (SELECT 1 FROM order_files f WHERE f.storage_key = b.storage_key)").catch(error => console.error('Orphan blob cleanup failed:', error.message));
    const cutoff = Date.now() - 15 * 60_000;
    for (const [k, v] of rates) { if (v.start < cutoff) rates.delete(k); }
  }, 60 * 60_000).unref();
  server.on('error', error => {
    if (error.code === 'EADDRINUSE') console.error(`Cổng ${PORT} đang được sử dụng. Dùng http://${HOST}:${PORT} nếu backend cũ đang chạy, hoặc dừng tiến trình cũ trước.`);
    else console.error('Không thể khởi chạy backend:', error);
    void pool.end(); process.exitCode = 1;
  });
  server.listen(PORT, HOST, () => console.log(`F4T Studio backend (PostgreSQL): http://${HOST}:${PORT}`));
}
async function shutdown() {
  if (cleanupTimer) clearInterval(cleanupTimer);
  if (emailOutboxTimer) clearInterval(emailOutboxTimer);
  if (pushOutboxTimer) clearInterval(pushOutboxTimer);
  server.close(async () => { await pool.end(); process.exit(0); });
}
if (require.main === module) {
  process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
  start().catch(async error => { console.error('Không kết nối hoặc khởi tạo được PostgreSQL:', error.message); await pool.end(); process.exitCode = 1; });
}

module.exports = {
  server,
  pool,
  api,
  start,
  shutdown,
  rateLimit,
  clientIp,
  extractOrderCodeFromPayment,
  extractWebhookSecret,
  verifyWebhookAuth,
  normalizeWebhookTransactions,
  processWebhookTransaction,
  sanitizeFileName,
  contentDispositionAttachment,
  parseVietnamSlot
};
