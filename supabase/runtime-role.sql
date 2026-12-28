-- Optional recommended least-privilege runtime role.
-- Run after the HRMS tables have been created, in the Supabase SQL Editor.
-- This script creates a NOLOGIN role until you set a password separately.
BEGIN;
DO $role$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='hrms_app') THEN
    CREATE ROLE hrms_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$role$;
GRANT USAGE ON SCHEMA hrms TO hrms_app;
DO $permissions$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['Employee','SalaryRevision','Attendance','DailyAttendance','Advance','Payroll','Recovery','Payment','Settings','Holiday','Audit']
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE hrms.%I TO hrms_app',table_name);
    EXECUTE format('DROP POLICY IF EXISTS hrms_server_access ON hrms.%I',table_name);
    EXECUTE format('CREATE POLICY hrms_server_access ON hrms.%I FOR ALL TO hrms_app USING (true) WITH CHECK (true)',table_name);
  END LOOP;
END
$permissions$;
COMMIT;

-- Separately execute this in your private SQL Editor after choosing a unique strong password:
-- ALTER ROLE hrms_app LOGIN PASSWORD 'REPLACE_WITH_A_UNIQUE_STRONG_PASSWORD';
-- Do not save the password in any committed SQL file.
