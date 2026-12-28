import {readFile,writeFile} from "node:fs/promises";
const files=["20261227000000_init","20261228000000_private_access"];
const migrations=await Promise.all(files.map(name=>readFile(new URL("../prisma/migrations/"+name+"/migration.sql",import.meta.url),"utf8")));
const qualified=migrations.map(m=>m
  .replaceAll('CREATE TABLE "', 'CREATE TABLE IF NOT EXISTS hrms."')
  .replaceAll('REFERENCES "', 'REFERENCES hrms."')
  .replaceAll('ON "', 'ON hrms."')
  .replaceAll('CREATE INDEX "', 'CREATE INDEX IF NOT EXISTS "')
  .replaceAll('current_schema()', "'hrms'")
);
const sql=[
  "-- School HRMS: fresh Supabase project bootstrap.",
  "-- Run once in the SQL Editor. Do not run on a database already initialized by Prisma.",
  "BEGIN;",
  "CREATE SCHEMA IF NOT EXISTS hrms;",
  "SET LOCAL search_path TO hrms;",
  ...qualified,
  "INSERT INTO hrms.\"Settings\" (\"id\") VALUES (1) ON CONFLICT (\"id\") DO NOTHING;",
  "COMMIT;",
  "-- Afterwards baseline BOTH applied Prisma migrations; see SUPABASE.md.",
  ""
].join("\n");
await writeFile(new URL("../supabase/setup.sql",import.meta.url),sql,"utf8");
console.log("Generated supabase/setup.sql");
