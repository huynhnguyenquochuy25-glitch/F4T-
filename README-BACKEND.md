# F4T Studio backend

## Order operations and release notes

The order lifecycle uses `quote → awaiting_payment → awaiting_review → ready → accepted → in_progress → done`. Fixed price orders start at `awaiting_payment`. A verified webhook can move `awaiting_payment` or `awaiting_review` to `ready`. Eligible orders can move to `cancelled`. Admins confirm manual payments only after checking the bank account.

New lifecycle changes are recorded in `order_status_history` in the same transaction. Existing orders have no historical entries unless they change after the update. Admins can view the history from each order card.

The browser sends an `Idempotency-Key` when creating an order. Repeating the same request with the same key returns the original order. Reusing the key with different content returns HTTP 409. Keys are scoped to the authenticated user.

`GET /api/admin/orders` accepts `status`, `q`, `due` (YYYY-MM-DD), `page` and `pageSize`. The response includes `total`, `pageCount` and `statusCounts`. Admins can inspect `/api/admin/diagnostics` and retry pending failed notifications through `POST /api/admin/notifications/retry`.

### Release procedure

1. Back up PostgreSQL and verify the backup using the existing backup guide.
2. Deploy the reviewed application revision to the intended Render service. Startup applies the additive schema, including `order_status_history` and `order_request_keys`. Ensure the database role can create tables and indexes.
3. Check `/api/health`, sign in with an authorized studio account, and inspect diagnostics. Verify an order, an overlapping booking rejection, and the order timeline using a designated test account.
4. Verify SePay/Casso delivery using the provider's supported test facility and check the order history. Configure `PAYMENT_WEBHOOK_SECRET` in the hosting dashboard. Keep credentials out of source control.
5. If the application needs rollback, restore the previous application revision. The new tables can remain in place. Review any orders created during the release before taking database recovery actions.

The public health endpoint checks database connectivity. Admin diagnostics report configuration and pending work. Provider delivery and browser notifications require their external services to be configured.

The app uses one Node.js server and PostgreSQL. `schema.sql` creates or adds the tables and columns on startup. Install PostgreSQL 16 or newer locally, or use a managed PostgreSQL provider.

## Setup

1. Install PostgreSQL and start the Windows service `postgresql-x64-18`.
2. Copy `.env.example` to `.env`. Set `PGPASSWORD` to the local PostgreSQL `postgres` password; the `PGHOST`, `PGPORT`, `PGUSER`, and `PGDATABASE` defaults target the local server. Alternatively set `DATABASE_URL`. Never share these values.
3. Set a private random `SESSION_SECRET`, add the Google Web Client ID to `GOOGLE_CLIENT_ID`, and list approved studio Google emails in `ADMIN_EMAILS`.
4. For account verification, recovery, and order emails, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, and `SMTP_PASS` in `.env`. Set `APP_BASE_URL` to the exact address customers use (local example `http://127.0.0.1:5500`). Gmail example: `smtp.gmail.com`, port `587`, secure `false`; use a Google App Password, never your normal Google password. `ADMIN_EMAILS` receives new-order notices; the customer's account email receives verification, completion, and reset links.
5. Run `npm install` once, then `npm run setup:postgres` to create `f4t_studio`. Run `npm run migrate:sqlite` to copy existing users and orders, then `npm start` in this folder. Keep the terminal open and visit `http://127.0.0.1:3002`.

On startup, the backend applies `schema.sql` safely and idempotently. The current PostgreSQL tables include `users`, `email_verification_tokens`, `sessions`, `orders` (bookings), and `payments`. The QR transfer payment is recorded as pending/reported/verified; bank receipt still requires manual admin verification.

## Email/password account verification

Email/password registration creates an inactive account and queues a verification email. The link contains a cryptographically random, single-use token; its hash is stored in the verification-token table, the mail queue temporarily retains the message until delivery, and the queued payload is cleared after successful delivery. The link expires after 24 hours. Until verified, email/password sign-in and existing email-authenticated sessions are rejected, so the account cannot place orders. The login panel lets the customer request another link; resend responses do not reveal whether an address has an account. Verified Google sign-in remains available and marks that email as verified. Existing email/password accounts must verify their address the next time they sign in; their saved profile and orders are retained. SMTP must be configured and its outbox must deliver the message for the flow to complete.

## Move existing local SQLite data

Stop the old server. After PostgreSQL is installed and running, and `.env` contains the correct local `PGPASSWORD` (or `DATABASE_URL`), run `npm run setup:postgres`, then `npm run migrate:sqlite`. The script copies users and orders from `data/f4t.sqlite`, creates matching payment records, and deliberately does not migrate login sessions; users sign in again. It does not delete or modify the original SQLite file.

## Google sign-in and admin

Create a Web OAuth client in Google Cloud. Add the exact local origins used by the browser (for example `http://127.0.0.1:3002`, `http://127.0.0.1:5500`, and `http://localhost:3002`) as Authorized JavaScript origins. In External/Testing mode, add each studio account to Test users. Put the Web Client ID in `.env`. Admin access is disabled when `ADMIN_EMAILS` is empty. Listed studio members must use verified Google sign-in; admin APIs check this allowlist on every request.

## Order and payment flow

The server calculates each fixed package price from `pricing-data.js`; the browser's submitted price is checked against that value and never used as the source of truth. The `rush` option adds 30% on the server. “Việc khác” remains a quote request with no fixed price. Keep the price table in `pricing-data.js` as the single source of truth for both browser display and backend calculation.

The server validates the actual calendar dates, exact hourly times (08:00–20:00), excludes Sundays, requires a future start and a later due time, and enforces the same date-range limits as the booking form. It rejects any new order whose start-to-due interval overlaps an active order, including active orders created before this feature. A PostgreSQL transaction lock serializes booking checks, and a unique partial index provides an additional guard against duplicate start hours. A reservation is released when the customer cancels an eligible order or an admin marks it complete.

Customers submit orders, see the Vietcombank QR, and report that they transferred. Customers can cancel orders while they are still awaiting a quote or payment; they cannot self-cancel after reporting payment or after studio work begins. Admins can review the order, manually verify payment, accept it, start work, and mark it complete. When SMTP is configured, new orders email the studio addresses in `ADMIN_EMAILS`, and marking an order complete emails the customer's account address. Password reset links are one-use and expire after 24 hours. Order, completion, and reset emails are durably queued in PostgreSQL and retried after delivery errors. Admin order lists refresh in the open website; no bank webhook, Zalo/Telegram reminder, or Google Calendar integration is configured.

For public deployment, use HTTPS, a private production `SESSION_SECRET`, a managed PostgreSQL database with TLS, backups, and reviewed deployment settings. Never commit `.env` or share `DATABASE_URL`.

## Reliable email and admin browser push

Order-created, order-completed, and password-reset emails are written to PostgreSQL's email_outbox in the same transaction as the corresponding order or reset request. The worker retries SMTP errors with an increasing delay (up to 6 hours) and keeps the message queued until it succeeds. The admin page shows how many email messages are waiting and the last failure time. This is at-least-once delivery: if SMTP accepts a message but the process stops before marking it sent, it can be delivered again.

Web Push order alerts are saved in push_outbox. VAPID keys are generated once and stored in the ignored .env file. Do not regenerate them after admins subscribe, or existing browser subscriptions will stop working. An admin must open Quản trị đơn hàng on each browser/device and select Bật thông báo đẩy, then allow notifications. Push works on localhost for development and requires HTTPS on public domains. Browser/OS notification settings can still suppress alerts. Email remains the fallback when no browser subscription exists.

Set WEB_ORIGINS to the exact frontend origin(s), comma-separated, when frontend and API use different origins. Keep the VAPID private key and all .env values out of screenshots and source control.
