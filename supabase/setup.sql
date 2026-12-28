-- School HRMS: fresh Supabase project bootstrap.
-- Run once in the SQL Editor. Do not run on a database already initialized by Prisma.
BEGIN;
CREATE SCHEMA IF NOT EXISTS hrms;
SET LOCAL search_path TO hrms;
CREATE TABLE IF NOT EXISTS hrms."Employee" ("id" TEXT PRIMARY KEY,"code" TEXT NOT NULL UNIQUE,"name" TEXT NOT NULL,"phone" TEXT NOT NULL DEFAULT '',"email" TEXT NOT NULL DEFAULT '',"address" TEXT NOT NULL DEFAULT '',"department" TEXT NOT NULL,"designation" TEXT NOT NULL,"joiningDate" TEXT NOT NULL,"leavingDate" TEXT,"salary" INTEGER NOT NULL,"bankAccount" TEXT NOT NULL DEFAULT '',"bankName" TEXT NOT NULL DEFAULT '',"ifsc" TEXT NOT NULL DEFAULT '',"upi" TEXT NOT NULL DEFAULT '',"photo" TEXT NOT NULL DEFAULT '',"notes" TEXT NOT NULL DEFAULT '',"active" BOOLEAN NOT NULL DEFAULT true,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CHECK ("salary">0));
CREATE TABLE IF NOT EXISTS hrms."SalaryRevision" ("id" TEXT PRIMARY KEY,"employeeId" TEXT NOT NULL REFERENCES hrms."Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"previous" INTEGER NOT NULL,"amount" INTEGER NOT NULL,"effectiveDate" TEXT NOT NULL,"reason" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE("employeeId","effectiveDate"),CHECK ("amount">0));
CREATE TABLE IF NOT EXISTS hrms."Attendance" ("id" TEXT PRIMARY KEY,"employeeId" TEXT NOT NULL REFERENCES hrms."Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"month" TEXT NOT NULL,"calculationDays" INTEGER NOT NULL,"present" DOUBLE PRECISION NOT NULL,"absent" DOUBLE PRECISION NOT NULL,"half" DOUBLE PRECISION NOT NULL,"paidLeave" DOUBLE PRECISION NOT NULL,"holidays" DOUBLE PRECISION NOT NULL,"weeklyOff" DOUBLE PRECISION NOT NULL,"unpaidLeave" DOUBLE PRECISION NOT NULL,"method" TEXT NOT NULL DEFAULT 'monthly',UNIQUE("employeeId","month"));
CREATE TABLE IF NOT EXISTS hrms."DailyAttendance" ("id" TEXT PRIMARY KEY,"employeeId" TEXT NOT NULL REFERENCES hrms."Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"date" TEXT NOT NULL,"status" TEXT NOT NULL,UNIQUE("employeeId","date"));
CREATE TABLE IF NOT EXISTS hrms."Advance" ("id" TEXT PRIMARY KEY,"employeeId" TEXT NOT NULL REFERENCES hrms."Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"amount" INTEGER NOT NULL,"date" TEXT NOT NULL,"deductionMonth" TEXT NOT NULL,"mode" TEXT NOT NULL,"reference" TEXT NOT NULL DEFAULT '',"notes" TEXT NOT NULL DEFAULT '',CHECK ("amount">0));
CREATE TABLE IF NOT EXISTS hrms."Payroll" ("id" TEXT PRIMARY KEY,"employeeId" TEXT NOT NULL REFERENCES hrms."Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"month" TEXT NOT NULL,"status" TEXT NOT NULL DEFAULT 'Draft',"salary" INTEGER NOT NULL,"calculationDays" INTEGER NOT NULL,"payableDays" DOUBLE PRECISION NOT NULL,"present" DOUBLE PRECISION NOT NULL,"absent" DOUBLE PRECISION NOT NULL,"half" DOUBLE PRECISION NOT NULL,"paidLeave" DOUBLE PRECISION NOT NULL,"earned" INTEGER NOT NULL,"bonus" INTEGER NOT NULL DEFAULT 0,"overtime" INTEGER NOT NULL DEFAULT 0,"allowance" INTEGER NOT NULL DEFAULT 0,"advanceDeduction" INTEGER NOT NULL DEFAULT 0,"otherDeduction" INTEGER NOT NULL DEFAULT 0,"net" INTEGER NOT NULL,"employeeName" TEXT NOT NULL,"employeeCode" TEXT NOT NULL,"department" TEXT NOT NULL,"designation" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE("employeeId","month"), CHECK ("net">=0));
CREATE TABLE IF NOT EXISTS hrms."Recovery" ("id" TEXT PRIMARY KEY,"advanceId" TEXT NOT NULL REFERENCES hrms."Advance"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"payrollId" TEXT NOT NULL REFERENCES hrms."Payroll"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"amount" INTEGER NOT NULL,UNIQUE("advanceId","payrollId"),CHECK ("amount">0));
CREATE TABLE IF NOT EXISTS hrms."Payment" ("id" TEXT PRIMARY KEY,"payrollId" TEXT NOT NULL REFERENCES hrms."Payroll"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"amount" INTEGER NOT NULL,"date" TEXT NOT NULL,"mode" TEXT NOT NULL,"reference" TEXT NOT NULL DEFAULT '',"notes" TEXT NOT NULL DEFAULT '',"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CHECK ("amount">0));
CREATE TABLE IF NOT EXISTS hrms."Settings" ("id" INTEGER PRIMARY KEY DEFAULT 1,"company" TEXT NOT NULL DEFAULT 'School HRMS',"address" TEXT NOT NULL DEFAULT '',"phone" TEXT NOT NULL DEFAULT '',"email" TEXT NOT NULL DEFAULT '',"signatory" TEXT NOT NULL DEFAULT '',"logo" TEXT NOT NULL DEFAULT '',"method" TEXT NOT NULL DEFAULT 'calendar',"customDays" INTEGER NOT NULL DEFAULT 26,"halfWeight" DOUBLE PRECISION NOT NULL DEFAULT 0.5,"weeklyOff" TEXT NOT NULL DEFAULT 'Sunday',"footer" TEXT NOT NULL DEFAULT 'Computer-generated salary statement');
CREATE TABLE IF NOT EXISTS hrms."Holiday" ("id" TEXT PRIMARY KEY,"date" TEXT NOT NULL UNIQUE,"name" TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS hrms."Audit" ("id" TEXT PRIMARY KEY,"action" TEXT NOT NULL,"details" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS "Advance_employeeId_deductionMonth_idx" ON hrms."Advance"("employeeId","deductionMonth");
CREATE INDEX IF NOT EXISTS "Payroll_month_idx" ON hrms."Payroll"("month");
CREATE INDEX IF NOT EXISTS "Payment_payrollId_idx" ON hrms."Payment"("payrollId");
CREATE INDEX IF NOT EXISTS "Recovery_payrollId_idx" ON hrms."Recovery"("payrollId");

-- Secure the HRMS schema, regardless of whether the database is Supabase or plain PostgreSQL.
-- The database owner can still use Prisma; anonymous API roles receive no access.
DO $hrms$
DECLARE
  schema_name text := 'hrms';
  table_name text;
  role_name text;
BEGIN
  IF schema_name IS NULL THEN
    RAISE EXCEPTION 'No database schema selected';
  END IF;

  FOREACH table_name IN ARRAY ARRAY['Employee','SalaryRevision','Attendance','DailyAttendance','Advance','Payroll','Recovery','Payment','Settings','Holiday','Audit']
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', schema_name, table_name);
    EXECUTE format('REVOKE ALL ON TABLE %I.%I FROM PUBLIC', schema_name, table_name);

    FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role']
    LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
        EXECUTE format('REVOKE ALL ON TABLE %I.%I FROM %I', schema_name, table_name, role_name);
      END IF;
    END LOOP;
  END LOOP;

  -- Do not revoke privileges at the public-schema level, which might contain unrelated tables.
  IF schema_name = 'hrms' THEN
    EXECUTE format('REVOKE ALL ON SCHEMA %I FROM PUBLIC', schema_name);
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role']
    LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
        EXECUTE format('REVOKE ALL ON SCHEMA %I FROM %I', schema_name, role_name);
      END IF;
    END LOOP;
  END IF;
END
$hrms$;

INSERT INTO hrms."Settings" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING;
COMMIT;
-- Afterwards baseline BOTH applied Prisma migrations; see SUPABASE.md.
