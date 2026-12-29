# Deploy the School HRMS database on Supabase

This application uses Supabase PostgreSQL through server-side Prisma. The Next.js
website and API are deployed separately on Vercel. Supabase SSR helpers refresh existing session cookies. Payroll operations use the private Prisma connection. No employee login or public table access is enabled.

## 1. Create or select a dedicated Supabase project

Create a project in https://supabase.com/dashboard. Choose a strong database
password and retain it privately. Use a separate project for testing and production.
Do not paste passwords into chat, Git, source code or screenshots.

In the Supabase project's Connect dialog, copy the Shared pooler connection
strings. Use Transaction mode (6543) for the serverless app and Session mode
(5432) for migrations. Use the exact hostname displayed for your project.

Copy .env.example to .env (not .env.local, since Prisma CLI reads .env), replace
PROJECT_REF, POOLER_HOST and URL_ENCODED_PASSWORD, and keep both URLs server-only:

```env
DATABASE_URL="postgresql://postgres.PROJECT_REF:URL_ENCODED_PASSWORD@POOLER_HOST:6543/postgres?pgbouncer=true&connection_limit=1&sslmode=require&schema=hrms"
DIRECT_URL="postgresql://postgres.PROJECT_REF:URL_ENCODED_PASSWORD@POOLER_HOST:5432/postgres?sslmode=require&schema=hrms"
PRIVATE_DEPLOYMENT_CONFIRMED="false"
```

Percent-encode special characters in the password. Do not add NEXT_PUBLIC_ to
either variable. Both strings must point to the same Supabase project and schema.
The session connection uses IPv4-compatible pooling; do not use port 6543 for
migrations.

## 2. Initialize the database (choose ONE method)

### A. Recommended: Prisma migrations

From the project root, on a computer with npm registry access:

```powershell
npm install
npm run db:deploy
npm run db:check
```

Prisma creates the private hrms schema and the 11 business tables, then enables
row-level security on all of them and removes direct grants to Supabase API
roles. This also records migration history.

### B. SQL Editor: initialize without installing dependencies

1. Open the SQL Editor in the NEW Supabase project.
2. Open the file supabase/setup.sql in this repository, copy all contents, paste
   into a new SQL query and click Run.
3. Refresh Table Editor and select the hrms schema. The 11 tables should appear.
4. When npm registry access is available, configure .env as above, install
   dependencies and record the migrations that were already applied:

```powershell
npm install
npx prisma migrate resolve --applied 20261227000000_init
npx prisma migrate resolve --applied 20261228000000_private_access
npm run db:check
```

Do not execute setup.sql if you already ran Prisma migrations. Do not run
migrate deploy immediately after the manual SQL setup, without marking both
migrations as applied. Future schema migrations must use Prisma.

This SQL file can be regenerated from the Prisma migration files with
npm run db:sql.

## 3. Optional (recommended for production): restricted runtime role

The simple configuration above uses the project database owner on the server.
For a production deployment, reduce the privileges of the runtime connection:

1. Run supabase/runtime-role.sql in the SQL Editor, after initialization.
2. In a separate private SQL query, set a unique strong password and enable
   login for hrms_app (the commented example at the bottom of that file).
3. Change DATABASE_URL to use hrms_app.PROJECT_REF and that role's password.
   Keep the local DIRECT_URL using the database owner for migrations.
4. Run npm run db:check and test the application.
5. In Vercel use the hrms_app role for both DATABASE_URL (transaction) and
   DIRECT_URL (session), because deployment builds do not apply migrations.
   Keep owner credentials only on the migration workstation.

The role has CRUD rights to HRMS tables only, with explicit RLS policies for
that role. Apply equivalent grants and policies to future new business tables.
Never grant this role to anon, authenticated, service_role, or other frontend
roles. Keep hrms out of the Data API's exposed schemas. If this Supabase
project is exclusively for HRMS, the Data API can be disabled.

## 4. Test locally or deploy to Vercel

Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in
.env.local and in the matching Vercel environment before building. Use the
project URL and publishable key from Supabase. Never put a secret key or
database password in a NEXT_PUBLIC_ variable. No service role key is needed.

The project uses Next.js 15 middleware for session refresh. No login screen
is added. Use Vercel Deployment Protection on all domains. The confirmation
variable enables API requests after protection is verified and does not
authenticate visitors. Keep it disabled on unprotected deployments.

If the dashboard returns P1001, check the pooler host against Connect in
Supabase and the project's availability and network restrictions. Run
npm run db:check from a machine with outbound PostgreSQL access. A P1001
alone does not establish whether tables exist. For P2021 inspect the hrms
schema before running migrations. For P1000 verify the database credentials.
Redeploy after changing Vercel variables. The production dashboard must
return data from /api/hrms for an authorized visitor.


Run npm run dev and open http://127.0.0.1:3000, or push to a private GitHub
repository and import it into Vercel.

In Vercel Settings > Environment Variables add the two connection strings.
Set up **All Deployments protection** and check all production and preview
URLs are inaccessible to unauthorized visitors. ONLY THEN set
PRIVATE_DEPLOYMENT_CONFIRMED=true and deploy. The app has no built-in login and
the flag is only an operator confirmation; it is NOT authentication.

Keep real employee and payroll data out of demo environments. Use a separate
Supabase database for preview environments and do not expose public production
or preview URLs. Do not deploy the offline HTML preview as your real HRMS.

## 5. Troubleshooting

- P1001 / connection timeout: verify the exact hostname and pooler mode, network
  connectivity, database status and password.
- P1000 / authentication: verify the pooler username includes the project
  reference and that special password characters are encoded.
- Missing tables: ensure migrations were applied to schema hrms, not public.
- Prepared-statement errors: ensure pgbouncer=true is present on the 6543 URL.
- Permissions / row-security errors: use the database owner or configure and
  verify the optional hrms_app role as above.

The project is prepared for Supabase; a live Supabase project and credentials
must be supplied privately before end-to-end connection and deployment testing.
