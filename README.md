# School HRMS – Vercel-ready payroll management

A private, single-company admin workspace for school employee records, attendance,
salary revisions, employee advances, payroll and salary payments.

## Prerequisites
- Node.js 22 (or a supported LTS release)
- PostgreSQL (Supabase or another managed PostgreSQL provider)
- A private Vercel project for deployment

## Supabase database setup

Follow [SUPABASE.md](SUPABASE.md) for the private schema, pooled connection strings, SQL Editor setup option, and database readiness check. Use a new dedicated Supabase project. Never expose the HRMS schema through the Data API.

## Local setup on Windows
1. Copy .env.example to .env and replace DATABASE_URL and DIRECT_URL with the
   connection strings from your PostgreSQL provider. Use the pooled connection for
   runtime traffic and a direct/session connection for migrations; follow your
   provider's connection instructions. Do not commit .env.
2. Run npm install.
3. Run npm run db:deploy to create the tables.
4. Run npm run dev; visit http://127.0.0.1:3000.
5. For future local launches, double-click start.bat.

No SQLite or browser localStorage is used for business records. Monetary amounts
are persisted as integer paise. All edits and financial transactions go through
server-side APIs.

## Vercel deployment
1. Create a private Git repository and push this project (excluding .env).
2. Import the repository into Vercel. Framework: Next.js; root: repository root.
3. Add DATABASE_URL and DIRECT_URL as encrypted, server-side environment variables. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for session refresh.
   Use a separate preview database or disable previews with production DB access.
4. On your local machine run npm run db:deploy with the intended production
   database connection strings. Do this before the initial deployment and any
   future schema update, after taking a database backup.
5. Configure HRMS_ADMIN_PIN (12 random digits) and HRMS_SESSION_KEY (32 random bytes as 64 lowercase hex characters) privately in .env.local for local use and as sensitive production variables in Vercel. Never commit them.
6. Deploy and test the PIN screen. Require HTTP 401 on signed-out calls to /api/hrms and /api/export before choosing Standard Protection for the production domain. Keep older deployments protected.
7. Signed sessions last eight hours. Lock clears the browser cookie. Rotate either secret and redeploy to invalidate all sessions. Failed PIN attempts are throttled per server instance.

## Workflows
- Employees: add, edit, archive, reactivate and review history.
- Salary: record chronological dated revisions; finalized records retain snapshots.
- Attendance: enter monthly totals or daily attendance; never combine both methods.
  For a mid-month salary revision, use daily attendance for accurate proration.
- Payroll: save a draft, review it, finalize (which records recoveries), then pay.
  Choose the divisor in Company Settings. Custom working-day mode excludes
  weekly offs from paid-day totals. Fixed 30 uses a capped 30 payable-day divisor.
  For partial recovery enter a maximum recovery amount.
- Payment: record full/partial settlements. Paid payrolls cannot be reopened.
- Exports: Excel, PDF, CSV; salary slips and payment receipts; browser print.
- Backup: downloadable JSON snapshot. Use PostgreSQL managed backups for recovery
  and PITR; protect backups with access controls. Restore a validated JSON backup to an empty database using `npm run db:restore -- path-to-backup.json --confirm-empty-database`. CSV import supports simple rows
  with no embedded commas, up to 250 employees.
- Reports: payroll, attendance, payments, advances, revisions, pending and
  department totals. Monthly or annual periods.
- No statutory PF/ESI/TDS rates are hard-coded. Enter any validated deductions as
  other deductions. This is not a statutory compliance system.

## Tests
Run npm test. Includes payroll examples, leap-year, half-days, revision and advance
logic. Run npm run build for production validation.

## Operational limitations
Database connection and Vercel project are not provisioned automatically. In-app destructive restore, XLSX import, image upload and individual user accounts are not included.
Use provider backups and restore procedures rather than uploading an unverified
database snapshot. Verify employer payroll rules with your payroll administrator.



