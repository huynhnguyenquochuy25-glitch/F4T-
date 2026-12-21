'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');

process.env.NODE_ENV = 'development';
process.env.TRUST_PROXY = 'true';
process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-chars';
process.env.ADMIN_EMAILS = 'admin@f4t.studio';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id';
process.env.PAYMENT_WEBHOOK_SECRET = 'test-sepay-secret-key';
process.env.PGPASSWORD = 'test-pg-password';

const app = require('../server.js');

function makeReq({ method = 'GET', url = '/', headers = {}, body = null, remoteAddress = '10.0.0.1' } = {}) {
  const payload = body == null ? null : (Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)));
  const stream = Readable.from(payload && payload.length ? [payload] : []);
  stream.method = method;
  stream.url = url;
  stream.headers = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  stream.socket = { remoteAddress };
  return stream;
}

function makeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    chunks: [],
    bodyText: '',
    headersSent: false,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    writeHead(status, headers = {}) {
      this.statusCode = status;
      for (const [k, v] of Object.entries(headers)) this.headers[k.toLowerCase()] = v;
      this.headersSent = true;
    },
    end(chunk) {
      if (chunk) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
        this.chunks.push(buf);
        this.bodyText += buf.toString('utf8');
      }
    },
    buffer() { return Buffer.concat(this.chunks); },
    json() { return JSON.parse(this.bodyText || '{}'); }
  };
  return res;
}

function makeInMemoryDb() {
  const state = {
    users: [
      { id: 1, email: 'customer-a@example.com', name: 'Customer A', phone: '', picture: '', method: 'Email', role: 'customer', email_verified: true, created_at: new Date().toISOString() },
      { id: 2, email: 'customer-b@example.com', name: 'Customer B', phone: '', picture: '', method: 'Email', role: 'customer', email_verified: true, created_at: new Date().toISOString() },
      { id: 9, email: 'admin@f4t.studio', name: 'Studio Admin', phone: '', picture: '', method: 'Google', role: 'admin', email_verified: true, created_at: new Date().toISOString() }
    ],
    sessions: new Map(),
    orders: [
      {
        id: 'F4TA1B2C3D4',
        user_id: 1,
        title: 'Slide báo cáo',
        service: 'Thiết kế PowerPoint',
        package_name: 'Tiêu chuẩn',
        price: 100000,
        payload: { title: 'Slide báo cáo', job: 'Thiết kế PowerPoint', pkg: 'Tiêu chuẩn', price: 100000, opts: [], desc: '', d1: '2026-12-20', h1: '09:00', d2: '2026-12-21', h2: '17:00', contact: 'customer-a@example.com', contactChannel: 'email' },
        status: 'awaiting_payment',
        quote_note: '',
        cancel_reason: '',
        quoted_at: null,
        paid_at: null,
        payment_submitted_at: null,
        accepted_at: null,
        started_at: null,
        completed_at: null,
        cancelled_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      {
        id: 'F4T00000002',
        user_id: 2,
        title: 'Việc khác riêng',
        service: 'Việc khác',
        package_name: 'Theo yêu cầu',
        price: null,
        payload: { title: 'Việc khác riêng', job: 'Việc khác', pkg: 'Theo yêu cầu', price: null, opts: [], desc: 'Thiết kế đặc biệt', d1: '2026-12-22', h1: '09:00', d2: '2026-12-23', h2: '17:00', contact: 'customer-b@example.com', contactChannel: 'email' },
        status: 'quote',
        quote_note: '',
        cancel_reason: '',
        quoted_at: null,
        paid_at: null,
        payment_submitted_at: null,
        accepted_at: null,
        started_at: null,
        completed_at: null,
        cancelled_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ],
    payments: [{ order_id: 'F4TA1B2C3D4', amount: 100000, method: 'vietqr_transfer', status: 'pending', transfer_reference: 'F4TA1B2C3D4', verified_at: null }],
    webhookEvents: [],
    orderHistory: [],
    orderKeys: new Map(),
    notifications: [],
    messages: [],
    files: [],
    fileBlobs: new Map(),
    emailOutbox: [],
    pushOutbox: [],
    reservations: [
      { order_id: 'F4TA1B2C3D4', active: true },
      { order_id: 'F4T00000002', active: true }
    ]
  };

  function makeSessionCookie(userId, authMethod) {
    const sid = `test-sid-${userId}-${authMethod}`;
    const tokenHash = crypto.createHash('sha256').update(sid).digest('hex');
    const sig = crypto.createHmac('sha256', process.env.SESSION_SECRET).update(sid).digest('base64url');
    state.sessions.set(tokenHash, { user_id: userId, auth_method: authMethod, expires_at: Date.now() + 3600_000 });
    return `f4t_session=${sid}.${sig}`;
  }

  async function query(sql, params = []) {
    const s = sql.replace(/\s+/g, ' ').trim();
    if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
    if (s.startsWith('INSERT INTO order_status_history')) {
      const [orderId, fromStatus, toStatus, actorUserId, actorRole, note] = params;
      const row = { id: state.orderHistory.length + 1, order_id: orderId, from_status: fromStatus, to_status: toStatus, actor_user_id: actorUserId, actor_role: actorRole, note };
      state.orderHistory.push(row);
      return { rows: [row], rowCount: 1 };
    }
    if (s.startsWith('SELECT pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
    if (s.startsWith('SELECT order_id,request_hash FROM order_request_keys')) {
      const row = state.orderKeys.get(`${params[0]}:${params[1]}`);
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (s.startsWith('INSERT INTO order_request_keys')) {
      const [userId, key, requestHash, orderId] = params;
      state.orderKeys.set(`${userId}:${key}`, { order_id: orderId, request_hash: requestHash });
      return { rows: [], rowCount: 1 };
    }
    if (s.startsWith("SELECT id,payload FROM orders WHERE status NOT IN")) {
      return { rows: state.orders.filter(o => o.status !== 'cancelled' && o.status !== 'done').map(o => ({ id: o.id, payload: o.payload })), rowCount: state.orders.length };
    }
    if (s.startsWith('INSERT INTO orders(id,user_id,title,service,package_name,price,payload,status)')) {
      const [id, userId, title, service, packageName, price, payload, status] = params;
      const order = { id, user_id: userId, title, service, package_name: packageName, price, payload: JSON.parse(payload), status, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      state.orders.push(order);
      return { rows: [order], rowCount: 1 };
    }
    if (s.startsWith('INSERT INTO order_slot_reservations')) return { rows: [], rowCount: 1 };
    if (s.startsWith('INSERT INTO payments(order_id,amount,transfer_reference)')) {
      const [orderId, amount] = params;
      state.payments.push({ order_id: orderId, amount, status: 'pending', method: 'vietqr_transfer', transfer_reference: orderId });
      return { rows: [], rowCount: 1 };
    }
    if (s.startsWith('SELECT o.*,u.email AS customer_email,u.name AS customer_name,p.method AS payment_method FROM orders o')) {
      const order = state.orders.find(o => o.id === params[0]);
      const u = order && state.users.find(x => x.id === order.user_id);
      return { rows: order && u ? [{ ...order, customer_email: u.email, customer_name: u.name }] : [], rowCount: order && u ? 1 : 0 };
    }
    if (s.includes('FROM sessions s JOIN users u')) {
      const [tokenHash, now] = params;
      const sess = state.sessions.get(tokenHash);
      if (!sess || sess.expires_at <= now) return { rows: [], rowCount: 0 };
      const u = state.users.find(x => x.id === sess.user_id);
      if (!u) return { rows: [], rowCount: 0 };
      return { rows: [{ ...u, session_method: sess.auth_method }], rowCount: 1 };
    }
    if (s.startsWith('INSERT INTO payment_webhook_events')) {
      const [provider, externalId, amount, content, rawPayload] = params;
      if (state.webhookEvents.some(e => e.provider === provider && e.external_id === externalId)) {
        return { rows: [], rowCount: 0 };
      }
      const ev = { id: state.webhookEvents.length + 1, provider, external_id: externalId, order_id: null, amount, content, processed: false, raw_payload: rawPayload };
      state.webhookEvents.push(ev);
      return { rows: [{ id: ev.id }], rowCount: 1 };
    }
    if (s.startsWith('SELECT o.*, u.email AS customer_email, u.name AS customer_name FROM orders o JOIN users u')) {
      const order = state.orders.find(o => o.id === params[0]);
      if (!order) return { rows: [], rowCount: 0 };
      const u = state.users.find(x => x.id === order.user_id);
      return { rows: [{ ...order, customer_email: u.email, customer_name: u.name }], rowCount: 1 };
    }
    if (s.startsWith('SELECT COUNT(*)::int AS total FROM orders o JOIN users u')) {
      const [status, q] = params;
      const rows = state.orders.filter(o => (!status || o.status === status) && (!q || [o.id, o.title, o.service].join(' ').toLowerCase().includes(q.toLowerCase())));
      return { rows: [{ total: rows.length }], rowCount: 1 };
    }
    if (s.startsWith("SELECT COUNT(*) FILTER (WHERE o.status='quote')")) {
      const counts = {};
      state.orders.forEach(o => { counts[o.status] = (counts[o.status] || 0) + 1; });
      return { rows: [counts], rowCount: 1 };
    }
    if (s.startsWith('SELECT o.*, u.email AS customer_email, u.name AS customer_name, p.method AS payment_method FROM orders o')) {
      const [status, q, , limit, offset] = params;
      const rows = state.orders.filter(o => (!status || o.status === status) && (!q || [o.id, o.title, o.service].join(' ').toLowerCase().includes(q.toLowerCase()))).slice().reverse().slice(offset, offset + limit);
      return { rows: rows.map(o => { const u = state.users.find(x => x.id === o.user_id); return { ...o, customer_email: u.email, customer_name: u.name }; }), rowCount: rows.length };
    }
    if (s.startsWith('UPDATE payment_webhook_events SET order_id=$2')) {
      const ev = state.webhookEvents.find(e => e.id === params[0]);
      if (ev) ev.order_id = params[1];
      return { rows: [], rowCount: ev ? 1 : 0 };
    }
    if (s.startsWith('UPDATE payment_webhook_events SET processed=TRUE')) {
      const ev = state.webhookEvents.find(e => e.id === params[0]);
      if (ev) ev.processed = true;
      return { rows: [], rowCount: ev ? 1 : 0 };
    }
    if (s.startsWith("UPDATE orders SET status='ready',paid_at=NOW()")) {
      const order = state.orders.find(o => o.id === params[0]);
      if (order) { order.status = 'ready'; order.paid_at = new Date().toISOString(); }
      return { rows: order ? [order] : [], rowCount: order ? 1 : 0 };
    }
    if (s.startsWith('INSERT INTO payments(order_id,amount,method,status,transfer_reference,verified_at)')) {
      const [orderId, amount, ref] = params;
      let p = state.payments.find(x => x.order_id === orderId);
      if (p) { p.amount = amount; p.status = 'verified'; p.method = 'vietqr_auto'; p.transfer_reference = ref; p.verified_at = new Date().toISOString(); }
      else state.payments.push({ order_id: orderId, amount, method: 'vietqr_auto', status: 'verified', transfer_reference: ref, verified_at: new Date().toISOString() });
      return { rows: [], rowCount: 1 };
    }
    if (s.startsWith('INSERT INTO payments(order_id,amount,method,status,transfer_reference)')) {
      const [orderId, amount] = params;
      let p = state.payments.find(x => x.order_id === orderId);
      if (p) { p.amount = amount; p.status = 'pending'; p.method = 'vietqr_transfer'; p.transfer_reference = orderId; }
      else state.payments.push({ order_id: orderId, amount, method: 'vietqr_transfer', status: 'pending', transfer_reference: orderId });
      return { rows: [], rowCount: 1 };
    }
    if (s.startsWith('INSERT INTO user_notifications')) {
      const [userId, orderId, title, body] = params;
      const n = { id: state.notifications.length + 1, user_id: userId, order_id: orderId, title, body, is_read: false, created_at: new Date().toISOString() };
      state.notifications.push(n);
      return { rows: [n], rowCount: 1 };
    }
    if (s.startsWith('INSERT INTO email_outbox')) {
      state.emailOutbox.push({ dedupe_key: params[0], payload: params[1] });
      return { rows: [], rowCount: 1 };
    }
    if (s.startsWith('INSERT INTO push_outbox')) {
      state.pushOutbox.push({ dedupe_key: params[0], payload: params[1] });
      return { rows: [], rowCount: 1 };
    }
    if (s.startsWith("UPDATE orders SET price=$1,quote_note=$2,quoted_at=NOW(),status='awaiting_payment'")) {
      const [price, note, id] = params;
      const order = state.orders.find(o => o.id === id);
      if (!order) return { rows: [], rowCount: 0 };
      order.price = price; order.quote_note = note; order.quoted_at = new Date().toISOString(); order.status = 'awaiting_payment';
      return { rows: [order], rowCount: 1 };
    }
    if (s === 'SELECT * FROM orders WHERE id=$1') {
      const order = state.orders.find(o => o.id === params[0]);
      return { rows: order ? [order] : [], rowCount: order ? 1 : 0 };
    }
    if (s.startsWith('SELECT m.id, m.order_id, m.user_id, m.sender_role')) {
      const rows = state.messages.filter(m => m.order_id === params[0]).map(m => {
        const u = state.users.find(x => x.id === m.user_id);
        return { ...m, sender_name: u.name };
      });
      return { rows, rowCount: rows.length };
    }
    if (s.startsWith('INSERT INTO order_messages')) {
      const [orderId, userId, role, body] = params;
      const msg = { id: state.messages.length + 1, order_id: orderId, user_id: userId, sender_role: role, body, created_at: new Date().toISOString() };
      state.messages.push(msg);
      return { rows: [msg], rowCount: 1 };
    }
    if (s.startsWith('INSERT INTO order_file_blobs')) {
      const [storageKey, orderId, data] = params;
      state.fileBlobs.set(storageKey, { storage_key: storageKey, order_id: orderId, data: Buffer.from(data) });
      return { rows: [], rowCount: 1 };
    }
    if (s.startsWith('SELECT octet_length(data)::bigint AS byte_size FROM order_file_blobs')) {
      const [storageKey, orderId] = params;
      const blob = state.fileBlobs.get(storageKey);
      if (!blob || blob.order_id !== orderId) return { rows: [], rowCount: 0 };
      return { rows: [{ byte_size: String(blob.data.length) }], rowCount: 1 };
    }
    if (s.startsWith('INSERT INTO order_files')) {
      const [orderId, uploadedBy, uploaderRole, kind, fileName, fileSize, mimeType, storageKey] = params;
      const file = { id: state.files.length + 1, order_id: orderId, uploaded_by: uploadedBy, uploader_role: uploaderRole, kind, file_name: fileName, file_size: fileSize, mime_type: mimeType, storage_key: storageKey, created_at: new Date().toISOString() };
      state.files.push(file);
      return { rows: [file], rowCount: 1 };
    }
    if (s.startsWith('SELECT f.file_name, f.mime_type, b.data FROM order_files')) {
      const [orderId, fileId] = params;
      const file = state.files.find(f => f.order_id === orderId && f.id === fileId);
      const blob = file ? state.fileBlobs.get(file.storage_key) : null;
      if (!file || !blob) return { rows: [], rowCount: 0 };
      return { rows: [{ file_name: file.file_name, mime_type: file.mime_type, data: blob.data }], rowCount: 1 };
    }
    if (s.startsWith('SELECT f.*, u.name AS uploader_name')) {
      const rows = state.files.filter(f => f.order_id === params[0]).map(f => {
        const u = state.users.find(x => x.id === f.uploaded_by);
        return { ...f, uploader_name: u.name, has_pg_blob: state.fileBlobs.has(f.storage_key) };
      });
      return { rows, rowCount: rows.length };
    }
    if (s.startsWith('SELECT id,order_id,title,body,is_read,created_at FROM user_notifications')) {
      const rows = state.notifications.filter(n => n.user_id === params[0]).slice().reverse();
      return { rows, rowCount: rows.length };
    }
    if (s.startsWith('SELECT COUNT(*)::int AS unread_count FROM user_notifications')) {
      const count = state.notifications.filter(n => n.user_id === params[0] && !n.is_read).length;
      return { rows: [{ unread_count: count }], rowCount: 1 };
    }
    if (s.startsWith('SELECT payload FROM orders WHERE status NOT IN')) {
      const rows = state.orders.filter(o => o.status !== 'cancelled' && o.status !== 'done').map(o => ({ payload: o.payload }));
      return { rows, rowCount: rows.length };
    }
    throw new Error('Unhandled mock SQL: ' + s);
  }

  const origConnect = app.pool.connect.bind(app.pool);
  const origQuery = app.pool.query.bind(app.pool);
  app.pool.query = query;
  app.pool.connect = async () => ({ query, release() {} });
  return {
    state,
    makeSessionCookie,
    restore() { app.pool.connect = origConnect; app.pool.query = origQuery; }
  };
}

test('required frontend and schema artifacts exist and key hooks match', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const schema = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8');
  assert.ok(!html.includes('>Đề thi<'), 'Menu must not contain Đề thi');
  assert.ok(html.includes('hết hạn sau 24 giờ'), 'Reset password expiry copy should say 24 giờ');
  assert.ok(html.includes('id="orderInputFiles"'), 'Booking form must include #orderInputFiles');
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS order_messages'));
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS order_files'));
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS user_notifications'));
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS payment_webhook_events'));
  assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS order_status_history'));
});

test('extractOrderCodeFromPayment parses F4T codes robustly', () => {
  assert.equal(app.extractOrderCodeFromPayment('CK F4Ta1b2c3d4 thanh toan'), 'F4TA1B2C3D4');
  assert.equal(app.extractOrderCodeFromPayment('MBVCB.12345.F4T00112233.FT'), 'F4T00112233');
  assert.equal(app.extractOrderCodeFromPayment('khong co ma don'), null);
});

test('admin order list is filtered and paginated on the server', async () => {
  const db = makeInMemoryDb();
  const cookieAdmin = db.makeSessionCookie(9, 'Google');
  try {
    const req = makeReq({ method: 'GET', url: '/api/admin/orders?status=quote&page=1&pageSize=5', headers: { cookie: cookieAdmin } });
    const res = makeRes();
    await app.api(req, res, new URL('http://localhost/api/admin/orders?status=quote&page=1&pageSize=5'));
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().total, 1);
    assert.equal(res.json().orders.length, 1);
    assert.equal(res.json().orders[0].status, 'quote');
  } finally {
    db.restore();
  }
});

test('order creation retries with the same idempotency key return the original order', async () => {
  const db = makeInMemoryDb();
  const cookie = db.makeSessionCookie(1, 'Email');
  const future = new Date(Date.now() + 5 * 86400000);
  while (future.getUTCDay() === 0) future.setUTCDate(future.getUTCDate() + 1);
  const due = new Date(future); due.setUTCDate(due.getUTCDate() + 1);
  while (due.getUTCDay() === 0) due.setUTCDate(due.getUTCDate() + 1);
  const ymd = d => d.toISOString().slice(0, 10);
  const body = { title: 'Bài trình bày mới', job: 'Thiết kế PowerPoint', pkg: 'Cơ bản', price: 50000, opts: [], desc: '', d1: ymd(future), h1: '09:00', d2: ymd(due), h2: '17:00', contact: 'customer-a@example.com', contactChannel: 'email' };
  const key = 'same-request-key-1234567890';
  try {
    const firstReq = makeReq({ method: 'POST', url: '/api/orders', headers: { cookie, 'idempotency-key': key }, body });
    const firstRes = makeRes();
    await app.api(firstReq, firstRes, new URL('http://localhost/api/orders'));
    assert.equal(firstRes.statusCode, 201);
    const firstId = firstRes.json().order.id;

    const retryReq = makeReq({ method: 'POST', url: '/api/orders', headers: { cookie, 'idempotency-key': key }, body });
    const retryRes = makeRes();
    await app.api(retryReq, retryRes, new URL('http://localhost/api/orders'));
    assert.equal(retryRes.statusCode, 200);
    assert.equal(retryRes.json().idempotentReplay, true);
    assert.equal(retryRes.json().order.id, firstId);
    assert.equal(db.state.orders.filter(o => o.id === firstId).length, 1);
    const changedReq = makeReq({ method: 'POST', url: '/api/orders', headers: { cookie, 'idempotency-key': key }, body: { ...body, title: 'Nội dung khác' } });
    await assert.rejects(() => app.api(changedReq, makeRes(), new URL('http://localhost/api/orders')), { status: 409 });
    const overlapReq = makeReq({ method: 'POST', url: '/api/orders', headers: { cookie, 'idempotency-key': 'different-request-key-12345' }, body });
    await assert.rejects(() => app.api(overlapReq, makeRes(), new URL('http://localhost/api/orders')), { status: 409 });
  } finally {
    db.restore();
  }
});

test('rateLimit distinguishes client IPs via X-Forwarded-For when TRUST_PROXY is true', () => {
  const req1 = makeReq({ headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' }, remoteAddress: '127.0.0.1' });
  const req2 = makeReq({ headers: { 'x-forwarded-for': '203.0.113.11, 10.0.0.1' }, remoteAddress: '127.0.0.1' });
  app.rateLimit(req1, 'test-bucket', 2);
  app.rateLimit(req1, 'test-bucket', 2);
  assert.throws(() => app.rateLimit(req1, 'test-bucket', 2), { status: 429 });
  assert.doesNotThrow(() => app.rateLimit(req2, 'test-bucket', 2));
});

test('payment webhook rejects invalid secret, approves valid full payment idempotently, and ignores underpayment', async () => {
  const db = makeInMemoryDb();
  try {
    // 1. Invalid Authorization -> 401
    {
      const req = makeReq({ method: 'POST', url: '/api/webhooks/payment', headers: { authorization: 'Apikey wrong-key' }, body: { id: 1, transferType: 'in', transferAmount: 100000, content: 'F4TA1B2C3D4' } });
      const res = makeRes();
      await assert.rejects(() => app.api(req, res, new URL('http://localhost/api/webhooks/payment')), { status: 401 });
    }

    // 2. Underpayment -> recorded, NOT approved to ready
    {
      const req = makeReq({ method: 'POST', url: '/api/webhooks/payment', headers: { authorization: 'Apikey test-sepay-secret-key' }, body: { id: 'tx-under-1', transferType: 'in', transferAmount: 50000, content: 'F4TA1B2C3D4' } });
      const res = makeRes();
      await app.api(req, res, new URL('http://localhost/api/webhooks/payment'));
      assert.equal(res.statusCode, 200);
      assert.equal(res.json().approved, false);
      assert.equal(db.state.orders[0].status, 'awaiting_payment');
    }

    // 3. Valid full payment -> status ready, payment verified, user notification created
    {
      const req = makeReq({ method: 'POST', url: '/api/webhooks/payment', headers: { authorization: 'Apikey test-sepay-secret-key' }, body: { id: 'tx-full-1', transferType: 'in', transferAmount: 100000, content: 'Thanh toan F4TA1B2C3D4' } });
      const res = makeRes();
      await app.api(req, res, new URL('http://localhost/api/webhooks/payment'));
      assert.equal(res.statusCode, 200);
      assert.equal(res.json().approved, true);
      assert.equal(db.state.orders[0].status, 'ready');
      assert.equal(db.state.payments[0].status, 'verified');
      assert.equal(db.state.payments[0].method, 'vietqr_auto');
      assert.equal(db.state.orderHistory.at(-1).from_status, 'awaiting_payment');
      assert.equal(db.state.orderHistory.at(-1).to_status, 'ready');
      assert.equal(db.state.notifications.length, 1);
      assert.equal(db.state.notifications[0].user_id, 1);
    }

    // 4. Duplicate external_id -> idempotent, no duplicate notification
    {
      const req = makeReq({ method: 'POST', url: '/api/webhooks/payment', headers: { authorization: 'Apikey test-sepay-secret-key' }, body: { id: 'tx-full-1', transferType: 'in', transferAmount: 100000, content: 'Thanh toan F4TA1B2C3D4' } });
      const res = makeRes();
      await app.api(req, res, new URL('http://localhost/api/webhooks/payment'));
      assert.equal(res.statusCode, 200);
      assert.equal(res.json().duplicate, true);
      assert.equal(db.state.notifications.length, 1);
    }
  } finally {
    db.restore();
  }
});

test('payment webhook rejects fractional amounts and records the full received amount', async () => {
  const db = makeInMemoryDb();
  try {
    const fractionalReq = makeReq({ method: 'POST', url: '/api/webhooks/payment', headers: { authorization: 'Apikey test-sepay-secret-key' }, body: { id: 'tx-fractional', transferType: 'in', transferAmount: 100000.5, content: 'F4TA1B2C3D4' } });
    const fractionalRes = makeRes();
    await app.api(fractionalReq, fractionalRes, new URL('http://localhost/api/webhooks/payment'));
    assert.equal(fractionalRes.json().results[0].reason, 'non_positive_amount');
    assert.equal(db.state.orders[0].status, 'awaiting_payment');

    const overpaidReq = makeReq({ method: 'POST', url: '/api/webhooks/payment', headers: { authorization: 'Apikey test-sepay-secret-key' }, body: { id: 'tx-overpaid', transferType: 'in', transferAmount: 125000, content: 'F4TA1B2C3D4' } });
    const overpaidRes = makeRes();
    await app.api(overpaidReq, overpaidRes, new URL('http://localhost/api/webhooks/payment'));
    assert.equal(overpaidRes.json().approved, true);
    assert.equal(db.state.payments[0].amount, 125000);
  } finally {
    db.restore();
  }
});

test('admin quote flow, order chat, and customer isolation', async () => {
  const db = makeInMemoryDb();
  const cookieA = db.makeSessionCookie(1, 'Email');
  const cookieB = db.makeSessionCookie(2, 'Email');
  const cookieAdmin = db.makeSessionCookie(9, 'Google');
  try {
    // Admin quotes order F4T00000002 (belongs to Customer B)
    {
      const req = makeReq({ method: 'POST', url: '/api/admin/orders/F4T00000002/quote', headers: { cookie: cookieAdmin }, body: { price: 350000, note: 'Bao gồm 2 lần sửa' } });
      const res = makeRes();
      await app.api(req, res, new URL('http://localhost/api/admin/orders/F4T00000002/quote'));
      assert.equal(res.statusCode, 200);
      const data = res.json();
      assert.equal(data.order.status, 'awaiting_payment');
      assert.equal(data.order.price, 350000);
      assert.equal(data.order.quoteNote, 'Bao gồm 2 lần sửa');
      assert.equal(db.state.notifications.length, 1);
      assert.equal(db.state.notifications[0].user_id, 2);
    }

    // Customer B posts message on own order -> 201
    {
      const req = makeReq({ method: 'POST', url: '/api/orders/F4T00000002/messages', headers: { cookie: cookieB }, body: { body: 'Em đã xem báo giá ạ' } });
      const res = makeRes();
      await app.api(req, res, new URL('http://localhost/api/orders/F4T00000002/messages'));
      assert.equal(res.statusCode, 201);
      assert.equal(res.json().message.sender_role, 'customer');
    }

    // Customer A tries to read Customer B's messages -> 403
    {
      const req = makeReq({ method: 'GET', url: '/api/orders/F4T00000002/messages', headers: { cookie: cookieA } });
      const res = makeRes();
      await assert.rejects(() => app.api(req, res, new URL('http://localhost/api/orders/F4T00000002/messages')), { status: 403 });
    }

    // Customer A tries to list Customer B's files -> 403
    {
      const req = makeReq({ method: 'GET', url: '/api/orders/F4T00000002/files', headers: { cookie: cookieA } });
      const res = makeRes();
      await assert.rejects(() => app.api(req, res, new URL('http://localhost/api/orders/F4T00000002/files')), { status: 403 });
    }
  } finally {
    db.restore();
  }
});

test('PostgreSQL binary file upload, confirm, list, download, and isolation', async () => {
  const db = makeInMemoryDb();
  const cookieA = db.makeSessionCookie(1, 'Email');
  const cookieB = db.makeSessionCookie(2, 'Email');
  const cookieAdmin = db.makeSessionCookie(9, 'Google');
  const sampleBytes = Buffer.from('PDF-binary-sample-\x00\x01\x02-F4T');
  try {
    // 1. Customer A presigns input file upload (PG fallback)
    let presign;
    {
      const req = makeReq({
        method: 'POST',
        url: '/api/orders/F4TA1B2C3D4/files/presign',
        headers: { cookie: cookieA },
        body: { kind: 'input', fileName: 'de-bai.pdf', fileSize: sampleBytes.length, mimeType: 'application/pdf' }
      });
      const res = makeRes();
      await app.api(req, res, new URL('http://localhost/api/orders/F4TA1B2C3D4/files/presign'));
      assert.equal(res.statusCode, 200);
      presign = res.json();
      assert.equal(presign.storageMode, 'pg');
      assert.ok(presign.uploadUrl.startsWith('/api/orders/F4TA1B2C3D4/files/upload?storageKey='));
    }

    // 2. Customer A PUTs raw binary to uploadUrl
    {
      const req = makeReq({
        method: 'PUT',
        url: presign.uploadUrl,
        headers: { cookie: cookieA, 'content-type': 'application/pdf' },
        body: sampleBytes
      });
      const res = makeRes();
      await app.api(req, res, new URL('http://localhost' + presign.uploadUrl));
      assert.equal(res.statusCode, 200);
      assert.equal(res.json().byteSize, sampleBytes.length);
    }

    // 3. Customer A confirms upload
    let fileId;
    {
      const req = makeReq({
        method: 'POST',
        url: '/api/orders/F4TA1B2C3D4/files/confirm',
        headers: { cookie: cookieA },
        body: { kind: 'input', storageKey: presign.storageKey, fileName: presign.fileName, fileSize: sampleBytes.length, mimeType: 'application/pdf' }
      });
      const res = makeRes();
      await app.api(req, res, new URL('http://localhost/api/orders/F4TA1B2C3D4/files/confirm'));
      assert.equal(res.statusCode, 201);
      fileId = res.json().file.id;
    }

    // 4. Admin lists files -> sees downloadUrl pointing to PG download endpoint
    let downloadPath;
    {
      const req = makeReq({ method: 'GET', url: '/api/orders/F4TA1B2C3D4/files', headers: { cookie: cookieAdmin } });
      const res = makeRes();
      await app.api(req, res, new URL('http://localhost/api/orders/F4TA1B2C3D4/files'));
      assert.equal(res.statusCode, 200);
      const files = res.json().files;
      assert.equal(files.length, 1);
      downloadPath = files[0].downloadUrl;
      assert.equal(downloadPath, `/api/orders/F4TA1B2C3D4/files/${fileId}/download`);
    }

    // 5. Admin downloads binary file -> exact bytes match
    {
      const req = makeReq({ method: 'GET', url: downloadPath, headers: { cookie: cookieAdmin } });
      const res = makeRes();
      await app.api(req, res, new URL('http://localhost' + downloadPath));
      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.buffer(), sampleBytes);
      assert.ok(String(res.headers['content-disposition'] || '').includes('attachment;'));
    }

    // 6. Customer B cannot download Customer A's file -> 403
    {
      const req = makeReq({ method: 'GET', url: downloadPath, headers: { cookie: cookieB } });
      const res = makeRes();
      await assert.rejects(() => app.api(req, res, new URL('http://localhost' + downloadPath)), { status: 403 });
    }
  } finally {
    db.restore();
  }
});
