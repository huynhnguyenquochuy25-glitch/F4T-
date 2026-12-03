# Deploy F4T Studio on Render

This project is configured as one Node web service serving both the frontend and
API, plus a separate managed PostgreSQL database. Keeping both on the same
origin means sessions, Google sign-in, API calls, and the service worker all use
the public HTTPS domain.

## Before creating cloud resources

- The included Render plans are paid: the web service is 0.5c-512mb and the
  database is 0.1c-256mb. Current published prices are about US$7/month and
  US$6/month respectively, before storage or usage charges. Check Render's
  current pricing before deploying, and ask the person responsible for payment
  to approve the monthly cost.
- Do not switch these to Free for real customer data. Render's free web service
  sleeps when idle and cannot send outbound SMTP on port 587; free Postgres
  expires after 30 days and has no managed backups.
- The deployment creates a new, empty production database. It does not copy
  the current local database automatically.

## Prepare the repository

1. Keep .env, data/, database dumps, and node_modules/ out of Git. The
   project's .gitignore already excludes .env, data/, and node_modules/.
2. Put the project in a private GitHub repository. The repository root must
   contain render.yaml, package.json, package-lock.json, server.js, schema.sql,
   and the frontend files.
3. Do not upload screenshots or files containing database passwords, SMTP
   App Passwords, session secrets, or VAPID private keys. Rotate credentials
   that have appeared in screenshots before entering them into Render.

## Create the Render services

1. In Render, choose New → Blueprint and connect the private repository.
2. Review the resources and monthly plan prices before confirming creation.
   The Blueprint creates the web service and PostgreSQL database in Singapore.
3. Render asks for the variables marked sync: false. Enter their values in
   the Render form or Dashboard only:
   - GOOGLE_CLIENT_ID: the same Web Client ID used by the frontend.
   - ADMIN_EMAILS: comma-separated studio Google accounts.
   - BANK_ID, BANK_ACCOUNT_NO, BANK_ACCOUNT_NAME: the receiving account used
     for VietQR.
   - SMTP_HOST=smtp.gmail.com, SMTP_USER, SMTP_PASS: use the admin Gmail and a
     newly generated Google App Password.
   - VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT: use the push keys for
     this deployment. Keep the private key secret.
4. Render generates SESSION_SECRET and supplies DATABASE_URL from the managed
   database. Do not copy the local PostgreSQL password into Render.
5. Wait for the first deploy and check that the /api/health health check
   succeeds. Render provides RENDER_EXTERNAL_URL; the backend uses it for
   password-reset links unless you set APP_BASE_URL to a custom HTTPS domain.

## Connect Google sign-in and the custom domain

1. Copy the deployed HTTPS hostname from Render.
2. In Google Cloud, add that origin (scheme and hostname, no path) to
   Authorized JavaScript origins for the Web OAuth client.
3. If using a custom domain, add it to Render, wait for HTTPS to become active,
   then set APP_BASE_URL in Render to that exact HTTPS origin. Add the same
   origin to Google Authorized JavaScript origins.
4. Publish the Google OAuth app for public access and finish its branding,
   support, and privacy-policy settings. Confirm a customer account and a
   studio admin account can each sign in on the deployed domain.
5. Since the origin changes from localhost, an admin must sign in on the
   deployed site and enable browser push again on each device.

## Move the existing local database

Do this before sharing the public URL with customers:

1. Make a fresh verified local backup with npm run backup:postgres. Keep the
   local database and backup unchanged until the production copy is checked.
2. Once the Render database exists, use its external connection details in
   pgAdmin on your computer and restore the newest custom-format .dump file.
   Select Clean before restore and No owner / No privileges. This replaces
   objects in the target database, so confirm that the target is the new Render
   database and not your local database.
3. Keep the web service unavailable to customers while restoring. Afterward,
   start/redeploy the web service, wait for /api/health, and sign in to verify
   customer profiles, orders, payments, and admin access.
4. If you do not need old data, skip the restore; the app creates its schema
   automatically on startup.

Render's internal database URL is used by the app; the external URL is only
needed for pgAdmin on your computer. Never paste either URL into chat or commit
it to Git.

## Production backup

Paid Render Postgres includes point-in-time recovery (PITR); check the
database's Recovery page after deployment. For a second scheduled logical
dump, set BACKUP_DATABASE_URL in the ignored local .env to the Render database's
External Database URL, then run npm run backup:postgres. The Windows task can
then back up Render without changing the connection used by the app. Confirm
the backup folder is syncing to private OneDrive or another separate storage
location. Follow BACKUP-POSTGRES.md to verify a dump by restoring it to an empty
local test database. PITR recovery creates a temporary additional database, so
review billing before testing it in Render.

## What the Blueprint configures

- npm ci for lockfile-based installation and npm start to launch.
- Node.js 24.22.1 via .node-version.
- HOST=0.0.0.0, platform-provided PORT, and /api/health.
- Production HTTPS/session and required environment checks.
- A Render Postgres connection passed through DATABASE_URL.
