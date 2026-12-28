import {PrismaClient} from "@prisma/client";
const tables=["Employee","SalaryRevision","Attendance","DailyAttendance","Advance","Payroll","Recovery","Payment","Settings","Holiday","Audit"];
const db=new PrismaClient();
try {
  for(const k of ["DATABASE_URL","DIRECT_URL"]){
    const value=process.env[k];
    if(!value)throw new Error(k+" is missing");
    const url=new URL(value);
    if(url.searchParams.get("schema")!=="hrms")throw new Error(k+" must specify schema=hrms for this Supabase setup");
    if(url.searchParams.get("sslmode")!=="require")throw new Error(k+" must specify sslmode=require");
    if(k==="DATABASE_URL"&&url.port==="6543"&&url.searchParams.get("pgbouncer")!=="true")throw new Error("Transaction pooler requires pgbouncer=true");
    if(k==="DIRECT_URL"&&url.port==="6543")throw new Error("Migrations require the direct or session pooler connection, not transaction mode");
  }
  const result=await db.$queryRaw`SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='hrms'`;
  for(const name of tables){
    const row=result.find(r=>r.tablename===name);
    if(!row)throw new Error("Missing table: "+name);
    if(!row.rowsecurity)throw new Error("RLS is not enabled on "+name);
  }
  await db.employee.count();
  console.log("PASS: Supabase database connected; all "+tables.length+" business tables exist, RLS enabled, Prisma access works.");
} catch(error) {
  // Avoid exposing connection strings or server errors containing credentials.
  const safe=String(error.message).split("\n")[0];
  console.error(error.code?"Database check failed ("+error.code+"). Verify connection strings and migrations.":safe.includes("postgresql://")?"Database check failed.":safe);
  process.exitCode=1;
} finally {
  await db.$disconnect();
}
