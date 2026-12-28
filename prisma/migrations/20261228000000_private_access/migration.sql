-- Secure the HRMS schema, regardless of whether the database is Supabase or plain PostgreSQL.
-- The database owner can still use Prisma; anonymous API roles receive no access.
DO $hrms$
DECLARE
  schema_name text := current_schema();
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
