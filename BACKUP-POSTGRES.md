# PostgreSQL backups for F4T Studio

The backup job creates a compressed PostgreSQL custom-format dump, checks that
pg_restore can read it, and only then renames it to a finished .dump file.
The database password is read from .env and passed to pg_dump through its
environment, not placed in the command line or backup file name.

## One-time setup

1. If backing up the local database, make sure the PostgreSQL Windows service is running. For Render backups, the local computer needs internet access and PostgreSQL client tools (pg_dump and pg_restore), but does not need to connect to the local database.
2. In a terminal, open the project folder:

       Set-Location "C:\Users\nghoa\Downloads\F4T Studio"

3. Run a backup once and confirm it succeeds:

       npm run backup:postgres

4. Install the daily Windows task:

       npm run backup:install

The task runs every day at 02:30 local time when your Windows account is signed
in. If the PC is asleep or off at that time, Task Scheduler will run it after
you sign in again. PostgreSQL must also be running. Start a manual run from
Task Scheduler or with npm run backup:postgres whenever you want an extra
backup.

## Where backups go

By default the job uses the current Windows Documents folder, then
F4T Studio Backups inside it. This respects a Documents folder redirected to
OneDrive. Set BACKUP_DIR in .env to use another folder. Successful backups
are named f4t_studio_YYYYMMDD_HHMMSS.dump; the job retains the newest 30 days
by default. You can change this with BACKUP_RETENTION_DAYS.

Check the .dump files and backup.log in that folder. The log records both
successes and failures. A failed run leaves no finished dump file and exits
with a non-zero code.

## Back up the production Render database

Render automatically provides point-in-time recovery (PITR) for paid Postgres
instances. In the Render Dashboard, open the production database and its
Recovery page to confirm a recovery window is available. Render's current
window is 3 days on Hobby workspaces and 7 days on Pro-or-higher workspaces.
PITR recovery creates a separate new database instance for validation; only
switch the website to it after checking the recovered data. Review billing
before starting a recovery instance.

For a second, portable copy, the existing Windows backup script can dump the
Render database to this computer's Documents backup folder without changing
the database URL used by the running app:

1. In Render, open the production Postgres database and copy its External
   Database URL from the Connect section. Do not put this URL in chat or a
   screenshot.
2. In the project's ignored .env file, set BACKUP_DATABASE_URL to that URL.
   This setting is read only by npm run backup:postgres and takes priority
   over DATABASE_URL for backup runs. The application continues using its
   normal DATABASE_URL or local PG* settings.
3. Run npm run backup:postgres. Check the log says it connected to the Render
   database host and ends with Backup verified and saved. The script requires
   local pg_dump and pg_restore tools; remote connection strings use TLS by
   default unless an sslmode parameter is included in the URL.
4. Keep the existing daily Windows task installed with npm run backup:install.
   It runs at 02:30 local time when the Windows account is signed in, the PC is
   awake, and the network is available. Check backup.log after the next run.
5. If Documents is redirected to OneDrive, confirm OneDrive is syncing the
   F4T Studio Backups folder and has enough space. Keep that folder private;
   dumps contain customer and order information. If OneDrive is not enabled,
   these copies stay only on this computer.

Render also lets you create an on-demand logical export from the database's
Recovery page. Render retains those exports for 7 days, so download them if
they are needed for longer retention. Automated local dumps provide the longer
30-day retention configured by this script.

## Restore safely

To verify a production backup, restore it locally into a new test database so
you do not overwrite live or local orders:

1. In pgAdmin, create an empty database such as f4t_studio_restore_test.
2. Right-click it and choose Restore….
3. Select the newest .dump file. Choose format Custom or tar if pgAdmin
   does not detect it automatically, then start Restore.
4. Confirm the expected tables and orders appear in the test database before
   relying on the backup. Then remove the test database if you no longer need
   it, but keep the dump.

For production incidents, prefer Render's Recovery page and PITR, which creates
a separate database instance for validation. Do not restore a dump directly
over the production database unless you have reviewed the target, stopped app
writes, and have a separate current backup.

## Remove the schedule

Run npm run backup:uninstall. It removes only the scheduled task; existing
backup files are kept.

## Important

The local copy is outside the project folder. If it is stored in OneDrive,
confirm sync has completed; otherwise it is only on this computer. These dumps
contain customer and order data; keep them private and do not share them publicly.
